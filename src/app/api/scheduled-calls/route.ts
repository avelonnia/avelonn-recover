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
    .select('id')
    .eq('owner_id', user.id)
    .maybeSingle();
  if (!workspace) return NextResponse.json({ calls: [] });

  const { data: calls } = await supabase
    .from('scheduled_calls')
    .select('*')
    .eq('workspace_id', workspace.id)
    .order('starts_at', { ascending: true })
    .limit(100);

  return NextResponse.json({ calls: calls ?? [] });
}

const createCallSchema = z.object({
  subject: z.string().trim().min(2).max(200),
  phone: z.string().trim().max(40).nullable().optional(),
  starts_at: z.string().datetime(),
  duration_min: z.number().int().min(5).max(240).default(30),
  contact_id: z.string().uuid().nullable().optional(),
  receivable_id: z.string().uuid().nullable().optional(),
  note_id: z.string().uuid().nullable().optional(),
});

export async function POST(request: Request) {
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
  const parsed = createCallSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });
  }

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('id')
    .eq('owner_id', user.id)
    .single();
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const starts = new Date(parsed.data.starts_at);
  const ends = new Date(starts.getTime() + parsed.data.duration_min * 60_000);

  const { data: overlap } = await supabase
    .from('scheduled_calls')
    .select('id')
    .eq('workspace_id', workspace.id)
    .eq('status', 'scheduled')
    .lt('starts_at', ends.toISOString())
    .gt('ends_at', starts.toISOString())
    .limit(1);

  const { data: created, error } = await supabase
    .from('scheduled_calls')
    .insert({
      workspace_id: workspace.id,
      subject: parsed.data.subject,
      phone: parsed.data.phone ?? null,
      starts_at: starts.toISOString(),
      ends_at: ends.toISOString(),
      duration_min: parsed.data.duration_min,
      contact_id: parsed.data.contact_id ?? null,
      receivable_id: parsed.data.receivable_id ?? null,
      note_id: parsed.data.note_id ?? null,
    })
    .select('*')
    .single();

  if (error) {
    console.error('[scheduled-calls] insert failed', error.message);
    return NextResponse.json({ error: 'CREATE_FAILED' }, { status: 500 });
  }

  return NextResponse.json({
    call: created,
    overlapWarning: (overlap?.length ?? 0) > 0,
  });
}

const patchCallSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(['scheduled', 'completed', 'no_answer', 'cancelled']).optional(),
  outcome: z.string().max(1000).nullable().optional(),
  starts_at: z.string().datetime().optional(),
  duration_min: z.number().int().min(5).max(240).optional(),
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
  const parsed = patchCallSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('id')
    .eq('owner_id', user.id)
    .single();
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const patch: Record<string, unknown> = {};
  if (parsed.data.status) patch.status = parsed.data.status;
  if (parsed.data.outcome !== undefined) patch.outcome = parsed.data.outcome;
  if (parsed.data.starts_at) {
    const starts = new Date(parsed.data.starts_at);
    const dur = parsed.data.duration_min ?? 30;
    patch.starts_at = starts.toISOString();
    patch.ends_at = new Date(starts.getTime() + dur * 60_000).toISOString();
    if (parsed.data.duration_min) patch.duration_min = parsed.data.duration_min;
  }

  const { data: updated, error } = await supabase
    .from('scheduled_calls')
    .update(patch)
    .eq('id', parsed.data.id)
    .eq('workspace_id', workspace.id)
    .select('*')
    .single();

  if (error) return NextResponse.json({ error: 'UPDATE_FAILED' }, { status: 500 });
  return NextResponse.json({ call: updated });
}
