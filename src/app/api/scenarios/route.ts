import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { getBestDbClient } from '@/lib/supabase/admin';
import { fetchUserWorkspace } from '@/lib/supabase/workspace-resolver';

const updateRuleSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(120).optional(),
  offset_days: z.number().int().min(-60).max(365).optional(),
  tone: z.enum(['FRIENDLY', 'NEUTRAL', 'FIRM', 'FINAL']).optional(),
  format_mode: z.enum(['PLAIN', 'STYLED']).optional(),
  sender_name_override: z.string().trim().max(120).nullable().optional(),
  reply_to_override: z.string().trim().email().nullable().optional(),
  cc_emails: z.array(z.string().trim().email()).max(10).optional(),
  bcc_emails: z.array(z.string().trim().email()).max(10).optional(),
  include_payment_instructions: z.boolean().optional(),
  include_late_notice: z.boolean().optional(),
  include_unsubscribe_link: z.boolean().optional(),
  email_connection_id: z.string().uuid().nullable().optional(),
  fallback_greeting_fr: z.string().trim().min(1).max(120).optional(),
  fallback_greeting_en: z.string().trim().min(1).max(120).optional(),
  subject_fr: z.string().trim().min(1).max(240).optional(),
  body_fr: z.string().trim().min(1).max(8000).optional(),
  subject_en: z.string().trim().min(1).max(240).optional(),
  body_en: z.string().trim().min(1).max(8000).optional(),
  is_active: z.boolean().optional(),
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

  const parsed = updateRuleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, { status: 400 });
  }

  const workspace = await fetchUserWorkspace(supabase, user.id, { userEmail: user.email });
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const db = getBestDbClient(supabase);
  const { id, ...fields } = parsed.data;

  const primaryRes = await db
    .from('reminder_rules')
    .update(fields)
    .eq('id', id)
    .eq('workspace_id', workspace.id)
    .select('*')
    .maybeSingle();

  if (!primaryRes.error && primaryRes.data) {
    return NextResponse.json({ ok: true, rule: primaryRes.data });
  }

  // Fallback for remote schemas without optional email_connection_id column
  const fallbackFields: Record<string, unknown> = { ...fields };
  delete fallbackFields.email_connection_id;

  const retryRes = await db
    .from('reminder_rules')
    .update(fallbackFields)
    .eq('id', id)
    .eq('workspace_id', workspace.id)
    .select('*')
    .maybeSingle();

  if (!retryRes.error && retryRes.data) {
    return NextResponse.json({ ok: true, rule: retryRes.data });
  }

  // Minimal v1 fallback
  const coreFields: Record<string, unknown> = {};
  for (const key of [
    'name',
    'offset_days',
    'tone',
    'format_mode',
    'include_payment_instructions',
    'include_late_notice',
    'include_unsubscribe_link',
    'subject_fr',
    'body_fr',
    'subject_en',
    'body_en',
    'is_active',
  ] as const) {
    if (fields[key] !== undefined) coreFields[key] = fields[key];
  }

  const coreRetry = await db
    .from('reminder_rules')
    .update(coreFields)
    .eq('id', id)
    .eq('workspace_id', workspace.id)
    .select('*')
    .maybeSingle();

  if (coreRetry.error || !coreRetry.data) {
    console.error('[api/scenarios] update failed:', primaryRes.error?.message, coreRetry.error?.message);
    return NextResponse.json({ error: 'UPDATE_FAILED' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, rule: coreRetry.data });
}
