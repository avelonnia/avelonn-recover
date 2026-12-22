import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('id, company_name')
    .eq('owner_id', user.id)
    .maybeSingle();
  if (!workspace) return NextResponse.json({ settings: null, bookings: [] });

  const [{ data: settings }, { data: bookings }] = await Promise.all([
    supabase
      .from('booking_settings')
      .select('*')
      .eq('workspace_id', workspace.id)
      .maybeSingle(),
    supabase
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

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('id')
    .eq('owner_id', user.id)
    .single();
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const { data: updated, error } = await supabase
    .from('booking_settings')
    .upsert(
      {
        workspace_id: workspace.id,
        ...parsed.data,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'workspace_id' }
    )
    .select('*')
    .single();

  if (error) {
    const msg = error.message.includes('duplicate')
      ? 'Ce lien personnalisé est déjà utilisé par un autre espace.'
      : 'Impossible d’enregistrer les paramètres de rendez-vous.';
    return NextResponse.json({ error: 'SAVE_FAILED', message: msg }, { status: 409 });
  }

  return NextResponse.json({ settings: updated });
}
