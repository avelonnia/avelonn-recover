import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';

const updatePlaybookSchema = z.object({
  id: z.string().uuid(),
  is_enabled: z.boolean().optional(),
  automation_mode: z.enum(['MANUAL', 'COPILOT', 'AUTO']).optional(),
  daily_send_cap: z.number().int().min(1).max(500).optional(),
  max_attempts: z.number().int().min(1).max(12).optional(),
  cadence_days: z.array(z.number().int().min(-60).max(365)).min(1).max(12).optional(),
  escalate_to_manual_task: z.boolean().optional(),
  require_unsubscribe_footer: z.boolean().optional(),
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

  const { id, cadence_days, ...fields } = parsed.data;
  const updatePayload = cadence_days
    ? { ...fields, cadence_days: [...cadence_days].sort((a, b) => a - b) }
    : fields;

  const { data, error } = await supabase
    .from('playbooks')
    .update(updatePayload)
    .eq('id', id)
    .eq('workspace_id', workspace.id)
    .select('*')
    .single();

  if (error || !data) {
    return NextResponse.json({ error: 'UPDATE_FAILED' }, { status: 500 });
  }

  // Sync cadence offsets onto active reminder_rules for this playbook in sort_order
  if (cadence_days) {
    const sorted = [...cadence_days].sort((a, b) => a - b);
    const { data: rules } = await supabase
      .from('reminder_rules')
      .select('id, sort_order')
      .eq('workspace_id', workspace.id)
      .eq('playbook_id', id)
      .order('sort_order', { ascending: true });

    for (let idx = 0; idx < (rules ?? []).length; idx += 1) {
      if (idx < sorted.length) {
        await supabase
          .from('reminder_rules')
          .update({ offset_days: sorted[idx] })
          .eq('id', rules![idx].id);
      }
    }
  }

  return NextResponse.json({ ok: true, playbook: data });
}
