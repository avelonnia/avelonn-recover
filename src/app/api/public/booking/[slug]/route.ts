import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabase/admin';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { createGoogleCalendarEvent, fetchGoogleCalendarBusySlots } from '@/lib/calendar/google';

function getClientIp(request: Request): string {
  const fwd = request.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0]?.trim() || 'unknown';
  return request.headers.get('x-real-ip') || 'unknown';
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const cleanSlug = slug.trim().toLowerCase();
  if (!/^[a-z0-9-]{3,50}$/.test(cleanSlug)) {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: 'SERVICE_UNAVAILABLE', message: 'Agenda momentanément indisponible.' },
      { status: 503 }
    );
  }

  const admin = createSupabaseAdmin();
  const { data: settings } = await admin
    .from('booking_settings')
    .select('id, workspace_id, enabled, mode, slug, external_url, timezone, weekly_hours, default_duration_min, min_notice_hours, buffer_min, max_per_day, blocked_dates, confirmation_message')
    .eq('slug', cleanSlug)
    .maybeSingle();

  if (!settings || !settings.enabled) {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  }

  const { data: ws } = await admin
    .from('workspaces')
    .select('company_name')
    .eq('id', settings.workspace_id)
    .maybeSingle();

  if (settings.mode === 'external' && settings.external_url) {
    return NextResponse.json({
      mode: 'external',
      externalUrl: settings.external_url,
      companyName: ws?.company_name ?? 'Entreprise',
    });
  }

  const now = new Date();
  const horizonEnd = new Date(now.getTime() + 14 * 86_400_000);
  const minNoticeAt = new Date(now.getTime() + (settings.min_notice_hours ?? 24) * 3_600_000);

  // Return ONLY aggregated busy time windows (no guest names, emails, or private info)
  const [{ data: busyBookings }, { data: busyCalls }, googleBusy] = await Promise.all([
    admin
      .from('bookings')
      .select('starts_at, ends_at')
      .eq('workspace_id', settings.workspace_id)
      .eq('status', 'confirmed')
      .gte('ends_at', now.toISOString())
      .lte('starts_at', horizonEnd.toISOString()),
    admin
      .from('scheduled_calls')
      .select('starts_at, ends_at')
      .eq('workspace_id', settings.workspace_id)
      .eq('status', 'scheduled')
      .gte('ends_at', now.toISOString())
      .lte('starts_at', horizonEnd.toISOString()),
    fetchGoogleCalendarBusySlots(
      settings.workspace_id,
      now.toISOString(),
      horizonEnd.toISOString()
    ),
  ]);

  const busyIntervals = [
    ...[...(busyBookings ?? []), ...(busyCalls ?? [])].map((b) => ({
      start: new Date(b.starts_at).getTime(),
      end: new Date(b.ends_at).getTime(),
    })),
    ...googleBusy,
  ];

  const durationMs = (settings.default_duration_min ?? 30) * 60_000;
  const bufferMs = (settings.buffer_min ?? 10) * 60_000;
  const blocked = new Set<string>(settings.blocked_dates ?? []);
  const weekly = (settings.weekly_hours ?? {}) as Record<
    string,
    Array<{ start: string; end: string }>
  >;

  const slots: Array<{ starts_at: string; ends_at: string }> = [];

  for (let d = 0; d < 14; d++) {
    const dayDate = new Date(now.getTime() + d * 86_400_000);
    const isoDay = dayDate.toISOString().slice(0, 10);
    if (blocked.has(isoDay)) continue;

    const weekday = String(dayDate.getUTCDay() === 0 ? 7 : dayDate.getUTCDay());
    const windows = weekly[weekday] ?? [];

    for (const win of windows) {
      const [sh, sm] = win.start.split(':').map(Number);
      const [eh, em] = win.end.split(':').map(Number);
      if (!Number.isFinite(sh) || !Number.isFinite(eh)) continue;

      let cursor = Date.UTC(
        dayDate.getUTCFullYear(),
        dayDate.getUTCMonth(),
        dayDate.getUTCDate(),
        sh,
        sm || 0,
        0
      );
      const winEnd = Date.UTC(
        dayDate.getUTCFullYear(),
        dayDate.getUTCMonth(),
        dayDate.getUTCDate(),
        eh,
        em || 0,
        0
      );

      while (cursor + durationMs <= winEnd) {
        const slotEnd = cursor + durationMs;
        if (cursor >= minNoticeAt.getTime()) {
          const overlaps = busyIntervals.some(
            (b) => cursor < b.end + bufferMs && slotEnd + bufferMs > b.start
          );
          if (!overlaps) {
            slots.push({
              starts_at: new Date(cursor).toISOString(),
              ends_at: new Date(slotEnd).toISOString(),
            });
          }
        }
        cursor += durationMs + bufferMs;
      }
    }
  }

  return NextResponse.json({
    mode: 'native',
    companyName: ws?.company_name ?? 'Entreprise',
    timezone: settings.timezone,
    durationMin: settings.default_duration_min,
    slots: slots.slice(0, 60),
  });
}

const createBookingSchema = z.object({
  guest_name: z.string().trim().min(2).max(120),
  guest_email: z.string().trim().email(),
  guest_phone: z.string().trim().max(40).nullable().optional(),
  reason: z.string().trim().max(500).nullable().optional(),
  starts_at: z.string().datetime(),
  website: z.string().max(0).optional(), // honeypot
});

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const ip = getClientIp(request);
  const rl = await checkRateLimit('public-booking', ip, 10, '10 m');
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'RATE_LIMITED', message: 'Trop de demandes. Réessayez dans quelques minutes.' },
      { status: 429 }
    );
  }

  const { slug } = await context.params;
  const cleanSlug = slug.trim().toLowerCase();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }
  const parsed = createBookingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'VALIDATION_ERROR', message: 'Vérifiez votre nom, email et créneau.' },
      { status: 400 }
    );
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: 'SERVICE_UNAVAILABLE', message: 'Agenda momentanément indisponible.' },
      { status: 503 }
    );
  }

  const admin = createSupabaseAdmin();
  const { data: settings } = await admin
    .from('booking_settings')
    .select('*')
    .eq('slug', cleanSlug)
    .eq('enabled', true)
    .maybeSingle();

  if (!settings || settings.mode !== 'native') {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  }

  const starts = new Date(parsed.data.starts_at);
  const ends = new Date(starts.getTime() + (settings.default_duration_min ?? 30) * 60_000);
  const cancelToken = crypto.randomBytes(24).toString('hex');
  const cancelTokenHash = crypto.createHash('sha256').update(cancelToken).digest('hex');
  const icsUid = `${crypto.randomUUID()}@avelonn.com`;

  const { data: created, error } = await admin
    .from('bookings')
    .insert({
      workspace_id: settings.workspace_id,
      booking_settings_id: settings.id,
      guest_name: parsed.data.guest_name,
      guest_email: parsed.data.guest_email.toLowerCase(),
      guest_phone: parsed.data.guest_phone ?? null,
      reason: parsed.data.reason ?? null,
      starts_at: starts.toISOString(),
      ends_at: ends.toISOString(),
      status: 'confirmed',
      cancel_token_hash: cancelTokenHash,
      ics_uid: icsUid,
    })
    .select('id, starts_at, ends_at, guest_name')
    .single();

  if (error) {
    return NextResponse.json(
      { error: 'SLOT_UNAVAILABLE', message: 'Ce créneau vient d’être réservé. Choisissez-en un autre.' },
      { status: 409 }
    );
  }

  const calendarEventId = await createGoogleCalendarEvent(settings.workspace_id, {
    summary: `Rendez-vous — ${parsed.data.guest_name}`,
    description: [
      parsed.data.reason ? `Motif : ${parsed.data.reason}` : null,
      `Email : ${parsed.data.guest_email}`,
      parsed.data.guest_phone ? `Téléphone : ${parsed.data.guest_phone}` : null,
    ]
      .filter(Boolean)
      .join('\n'),
    startsAt: starts.toISOString(),
    endsAt: ends.toISOString(),
    attendeeEmail: parsed.data.guest_email.toLowerCase(),
    attendeeName: parsed.data.guest_name,
    timeZone: settings.timezone || 'Europe/Paris',
  });

  if (calendarEventId) {
    await admin
      .from('bookings')
      .update({ calendar_event_id: calendarEventId })
      .eq('id', created.id);
  }

  await admin.from('notifications').insert({
    workspace_id: settings.workspace_id,
    type: 'booking_created',
    title: `Nouveau rendez-vous : ${parsed.data.guest_name}`,
    body: parsed.data.reason || `${parsed.data.guest_email}`,
    href: '/agenda',
    dedupe_key: `booking:${created.id}`,
  });

  return NextResponse.json({
    ok: true,
    booking: created,
    confirmationMessage:
      settings.confirmation_message || 'Votre rendez-vous est confirmé.',
  });
}
