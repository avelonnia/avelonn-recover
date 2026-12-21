import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';

const updatePlaybookSchema = z.object({
  id: z.string().uuid(),
  is_enabled: z.boolean().optional(),
  automation_mode: z.enum(['MANUAL', 'COPILOT', 'AUTO']).optional(),
  daily_send_cap: z.number().int().min(1).max(500).optional(),
  max_attempts: z.number().int().min(1).max(12).optional(),
  escalate_to_manual_task: z.boolean().optional(),
  require_unsubscribe_footer: z.boolean().optional(),
});

export async function PATCH(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = updatePlaybookSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, { status: 400 });
  }

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('id')
    .eq('owner_id', user.id)
    .single();
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const { id, ...fields } = parsed.data;
  const { data, error } = await supabase
    .from('playbooks')
    .update(fields)
    .eq('id', id)
    .eq('workspace_id', workspace.id)
    .select('*')
    .single();

  if (error || !data) {
    return NextResponse.json({ error: 'UPDATE_FAILED' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, playbook: data });
}
