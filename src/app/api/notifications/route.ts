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
  if (!workspace) return NextResponse.json({ notifications: [], unreadCount: 0 });

  const { data: rows } = await supabase
    .from('notifications')
    .select('*')
    .eq('workspace_id', workspace.id)
    .order('created_at', { ascending: false })
    .limit(30);

  const notifications = rows ?? [];
  const unreadCount = notifications.filter((n) => !n.read_at).length;
  return NextResponse.json({ notifications, unreadCount });
}

const patchSchema = z.object({
  id: z.string().uuid().optional(),
  markAll: z.boolean().optional(),
});

export async function PATCH(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('id')
    .eq('owner_id', user.id)
    .single();
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const nowIso = new Date().toISOString();
  if (parsed.data.markAll) {
    await supabase
      .from('notifications')
      .update({ read_at: nowIso })
      .eq('workspace_id', workspace.id)
      .is('read_at', null);
  } else if (parsed.data.id) {
    await supabase
      .from('notifications')
      .update({ read_at: nowIso })
      .eq('workspace_id', workspace.id)
      .eq('id', parsed.data.id);
  }

  return NextResponse.json({ ok: true });
}
