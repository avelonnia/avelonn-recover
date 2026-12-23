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
  if (!workspace) return NextResponse.json({ connection: null });

  const { data: connection } = await supabase
    .from('calendar_connections')
    .select('id, provider, account_email, status, sync_busy, create_events, last_synced_at')
    .eq('workspace_id', workspace.id)
    .eq('provider', 'google')
    .maybeSingle();

  return NextResponse.json({ connection });
}

const patchSchema = z.object({
  sync_busy: z.boolean().optional(),
  create_events: z.boolean().optional(),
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
    return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });
  }

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('id')
    .eq('owner_id', user.id)
    .single();
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const { data: updated, error } = await supabase
    .from('calendar_connections')
    .update(parsed.data)
    .eq('workspace_id', workspace.id)
    .eq('provider', 'google')
    .select('id, provider, account_email, status, sync_busy, create_events, last_synced_at')
    .single();

  if (error) {
    return NextResponse.json({ error: 'UPDATE_FAILED' }, { status: 500 });
  }

  return NextResponse.json({ connection: updated });
}

export async function DELETE() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('id')
    .eq('owner_id', user.id)
    .single();
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  await supabase
    .from('calendar_connections')
    .delete()
    .eq('workspace_id', workspace.id)
    .eq('provider', 'google');

  return NextResponse.json({ ok: true });
}
