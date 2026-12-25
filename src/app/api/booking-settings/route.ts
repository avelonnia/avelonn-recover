import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { getBestDbClient } from '@/lib/supabase/admin';
import { fetchUserWorkspace } from '@/lib/supabase/workspace-resolver';

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const workspace = await fetchUserWorkspace(supabase, user.id, { userEmail: user.email });
  if (!workspace) return NextResponse.json({ settings: null, bookings: [] });

  const db = getBestDbClient(supabase);
  try {
    const [{ data: settings }, { data: bookings }] = await Promise.all([
      db
        .from('booking_settings')
        .select('*')
        .eq('workspace_id', workspace.id)
        .maybeSingle(),
      db
        .from('bookings')
        .select('id, workspace_id, guest_name, guest_email, guest_phone, reason, starts_at, ends_at, status, created_at')
        .eq('workspace_id', workspace.id)
        .order('starts_at', { ascending: true })
        .limit(100),
    ]);

    return NextResponse.json({
      settings,
      bookings: bookings ?? [],
    });
  } catch {
    return NextResponse.json({ settings: null, bookings: [] });
  }
}

const patchSchema = z.object({
  enabled: z.boolean().optional(),
  mode: z.enum(['native', 'external']).optional(),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]{3,50}$/, 'Slug invalide (lettres, chiffres, tirets uniquement)')
    .nullable()
    .optional(),
  external_url: z.string().trim().url().nullable().optional(),
  timezone: z.string().trim().min(3).max(80).optional(),
  default_duration_min: z.number().int().min(15).max(120).optional(),
  min_notice_hours: z.number().int().min(0).max(168).optional(),
  buffer_min: z.number().int().min(0).max(60).optional(),
  max_per_day: z.number().int().min(1).max(30).optional(),
  confirmation_message: z.string().max(1000).nullable().optional(),
});

export async function PATCH(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'VALIDATION_ERROR', message: 'Vérifiez le format du slug ou de l’URL.' },
      { status: 400 }
    );
  }

  const workspace = await fetchUserWorkspace(supabase, user.id, { userEmail: user.email });
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const db = getBestDbClient(supabase);
  const { data: existing } = await db
    .from('booking_settings')
    .select('id')
    .eq('workspace_id', workspace.id)
    .limit(1)
    .maybeSingle();

  const payload = {
    ...parsed.data,
    updated_at: new Date().toISOString(),
  };

  const { data: updated, error } = existing?.id
    ? await db
        .from('booking_settings')
        .update(payload)
        .eq('id', existing.id)
        .eq('workspace_id', workspace.id)
        .select('*')
        .maybeSingle()
    : await db
        .from('booking_settings')
        .insert({
          workspace_id: workspace.id,
          ...payload,
        })
        .select('*')
        .maybeSingle();

  if (error || !updated) {
    const msg = error?.message?.includes('duplicate')
      ? 'Ce lien personnalisé est déjà utilisé par un autre espace.'
      : 'Impossible d’enregistrer les paramètres de rendez-vous.';
    return NextResponse.json({ error: 'SAVE_FAILED', message: msg }, { status: 409 });
  }

  return NextResponse.json({ settings: updated });
}
