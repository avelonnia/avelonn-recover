import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { getServerEnv } from '@/lib/env';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { todayInTimezoneISO } from '@/lib/billing/dates';
import { renderReminderEmail } from '@/lib/recover/templates';
import { sendWorkspaceEmail } from '@/lib/recover/email-sender';
import type { DocType } from '@/lib/recover/default-templates';
import { fetchUserWorkspace } from '@/lib/supabase/workspace-resolver';

const testEmailSchema = z.object({
  ruleId: z.string().uuid(),
  locale: z.enum(['fr', 'en']).default('fr'),
  receivableId: z.string().uuid().optional(),
  recipientEmail: z.string().trim().email().optional(),
  emailConnectionId: z.string().uuid().nullable().optional(),
});

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const rl = await checkRateLimit('test-email', user.id, 15, '10 m');
  if (!rl.allowed) return NextResponse.json({ error: 'RATE_LIMITED' }, { status: 429 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = testEmailSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, { status: 400 });
  }

  const workspace = await fetchUserWorkspace(supabase, user.id);
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const { data: rule } = await supabase
    .from('reminder_rules')
    .select('*')
    .eq('id', parsed.data.ruleId)
    .eq('workspace_id', workspace.id)
    .single();
  if (!rule) return NextResponse.json({ error: 'RULE_NOT_FOUND' }, { status: 404 });

  let contactFirstName: string | null = 'Camille';
  let contactCompanyName = 'Studio Lumière';
  let docNumber = 'FA-2026-0042';
  let balanceDueCents = 148000;
  let currency = workspace.reporting_currency || 'EUR';
  const todayISO = todayInTimezoneISO(workspace.reminder_timezone);
  let dueDateISO = todayISO;
  let contextNote: string | null = 'Point de cadrage validé lors de notre échange.';

  if (parsed.data.receivableId) {
    const { data: rec } = await supabase
      .from('receivables')
      .select('*, contacts(*)')
      .eq('id', parsed.data.receivableId)
      .eq('workspace_id', workspace.id)
      .maybeSingle();
    if (rec) {
      const contact = Array.isArray(rec.contacts) ? rec.contacts[0] : rec.contacts;
      contactFirstName = contact?.first_name ?? null;
      contactCompanyName = contact?.display_name ?? contactCompanyName;
      docNumber = rec.doc_number;
      balanceDueCents = Math.max(100, rec.balance_due_cents);
      currency = rec.currency;
      dueDateISO = rec.due_date;
      contextNote = rec.context_note;
    }
  }

  const env = getServerEnv();
  const locale = parsed.data.locale;
  const rendered = renderReminderEmail({
    locale,
    docType: rule.doc_type as DocType,
    formatMode: rule.format_mode,
    subjectTemplate: locale === 'fr' ? rule.subject_fr : rule.subject_en,
    bodyTemplate: locale === 'fr' ? rule.body_fr : rule.body_en,
    fallbackGreetingFr: rule.fallback_greeting_fr,
    fallbackGreetingEn: rule.fallback_greeting_en,
    includePaymentInstructions: rule.include_payment_instructions,
    includeLateNotice: rule.include_late_notice,
    includeUnsubscribeLink: rule.include_unsubscribe_link,
    contactFirstName,
    contactCompanyName,
    docNumber,
    balanceDueCents,
    currency,
    dueDateISO,
    todayISO,
    contextNote,
    bankAccountHolder: workspace.bank_account_holder,
    bankIban: workspace.bank_iban,
    bankBic: workspace.bank_bic,
    paymentInstructions: workspace.payment_instructions,
    lateNoticeFr: workspace.legal_late_notice_fr,
    lateNoticeEn: workspace.legal_late_notice_en,
    signatureText: workspace.signature_text,
    unsubscribeUrl: rule.include_unsubscribe_link ? `${env.NEXT_PUBLIC_APP_URL.replace(/\/+$/, '')}/unsubscribe?t=demo-preview` : null,
  });

  if (!rendered.ok) {
    return NextResponse.json({ error: rendered.reason }, { status: 400 });
  }

  const admin = createSupabaseAdmin();
  let resolvedConnId = parsed.data.emailConnectionId ?? rule.email_connection_id ?? null;
  if (!resolvedConnId && rule.playbook_id) {
    const { data: pb } = await admin
      .from('playbooks')
      .select('email_connection_id')
      .eq('id', rule.playbook_id)
      .maybeSingle();
    resolvedConnId = pb?.email_connection_id ?? null;
  }

  const targetEmail = parsed.data.recipientEmail ?? user.email ?? workspace.reply_to_email;
  const sendRes = await sendWorkspaceEmail({
    workspaceId: workspace.id,
    admin,
    emailConnectionId: resolvedConnId,
    senderLabel: rule.sender_name_override || workspace.sender_name || workspace.company_name,
    replyTo: rule.reply_to_override || workspace.reply_to_email,
    to: [targetEmail],
    subject: `[TEST] ${rendered.subject}`,
    text: rendered.text,
    html: rendered.html,
  });

  await admin.from('reminder_logs').insert({
    workspace_id: workspace.id,
    receivable_id: null,
    rule_id: rule.id,
    email_connection_id: sendRes.ok ? sendRes.emailConnectionId : resolvedConnId,
    delivery_method: sendRes.ok ? sendRes.channelUsed : 'PLATFORM',
    cycle_key: `TEST_${rule.cycle_key}_${Date.now()}`,
    trigger_type: 'TEST',
    recipient_email: targetEmail,
    subject_rendered: `[TEST] ${rendered.subject}`,
    body_rendered: rendered.text,
    resend_message_id: sendRes.ok ? sendRes.id : null,
    status: sendRes.ok ? 'SENT' : 'FAILED',
    error_message: sendRes.ok ? null : `RESEND_${sendRes.status}`,
    sent_at: sendRes.ok ? new Date().toISOString() : null,
  });

  if (!sendRes.ok) {
    return NextResponse.json({ error: `RESEND_${sendRes.status}` }, { status: 502 });
  }

  return NextResponse.json({ ok: true, sentTo: targetEmail });
}
