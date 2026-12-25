import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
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

  const workspace = await fetchUserWorkspace(supabase, user.id);
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const { id, ...fields } = parsed.data;
  const { data, error } = await supabase
    .from('reminder_rules')
    .update(fields)
    .eq('id', id)
    .eq('workspace_id', workspace.id)
    .select('*')
    .single();

  if (error || !data) {
    return NextResponse.json({ error: 'UPDATE_FAILED' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, rule: data });
}
