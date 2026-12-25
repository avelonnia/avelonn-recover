import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { getServerEnv } from '@/lib/env';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { addDaysISO, todayInTimezoneISO } from '@/lib/billing/dates';
import { evaluateSendGuards } from '@/lib/recover/guards';
import { renderReminderEmail } from '@/lib/recover/templates';
import { signUnsubscribeToken } from '@/lib/security/tokens';
import { sendWorkspaceEmail } from '@/lib/recover/email-sender';
import { getPlanLimits, isTrialExpired, type PlanTier } from '@/lib/plans';
import type { PlaybookType } from '@/lib/recover/default-templates';
import { fetchUserWorkspace } from '@/lib/supabase/workspace-resolver';

const actionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('RESOLVE'),
    newStatus: z.enum(['PAID', 'WON', 'REPLIED', 'CONVERTED', 'LOST', 'ARCHIVED', 'DISPUTED']),
  }),
  z.object({
    action: z.literal('RESTORE_STATUS'),
    previousStatus: z.enum(['PENDING', 'OVERDUE', 'SNOOZED', 'REPLIED', 'STOPPED_MAX_ATTEMPTS']),
  }),
  z.object({
    action: z.literal('SNOOZE'),
    days: z.number().int().min(1).max(60).default(7),
  }),
  z.object({
    action: z.literal('TOGGLE_PAUSE'),
    paused: z.boolean(),
  }),
  z.object({
    action: z.literal('PREPARE_FIRST_DRAFT'),
    ruleId: z.string().uuid().optional(),
  }),
  z.object({
    action: z.literal('CALL_DONE'),
    note: z.string().trim().max(400).optional(),
  }),
  z.object({
    action: z.literal('MANUAL_SEND'),
    ruleId: z.string().uuid().optional(),
    emailConnectionId: z.string().uuid().nullable().optional(),
    subjectOverride: z.string().trim().min(1).max(240).optional(),
    bodyOverride: z.string().trim().min(1).max(8000).optional(),
  }),
  z.object({
    action: z.literal('MARK_EXTERNAL_SENT'),
    ruleId: z.string().uuid().optional(),
    subjectOverride: z.string().trim().min(1).max(240).optional(),
    bodyOverride: z.string().trim().min(1).max(8000).optional(),
  }),
]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'INVALID_ID' }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, { status: 400 });
  }

  const workspace = await fetchUserWorkspace(supabase, user.id);
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  if (parsed.data.action === 'RESOLVE') {
    const { data, error } = await supabase.rpc('resolve_receivable', {
      p_receivable_id: id,
      p_new_status: parsed.data.newStatus,
    });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true, receivable: data });
  }

  if (parsed.data.action === 'RESTORE_STATUS') {
    const { data, error } = await supabase
      .from('receivables')
      .update({
        status: parsed.data.previousStatus,
        reminders_paused: false,
        snoozed_until: null,
      })
      .eq('id', id)
      .eq('workspace_id', workspace.id)
      .select('*')
      .single();
    if (error) return NextResponse.json({ error: 'UPDATE_FAILED' }, { status: 500 });
    return NextResponse.json({ ok: true, receivable: data });
  }

  if (parsed.data.action === 'SNOOZE') {
    const todayISO = todayInTimezoneISO(workspace.reminder_timezone);
    const snoozedUntil = addDaysISO(todayISO, parsed.data.days);
    const { data, error } = await supabase
      .from('receivables')
      .update({ snoozed_until: snoozedUntil, status: 'SNOOZED' })
      .eq('id', id)
      .eq('workspace_id', workspace.id)
      .select('*')
      .single();
    if (error) return NextResponse.json({ error: 'UPDATE_FAILED' }, { status: 500 });
    return NextResponse.json({ ok: true, receivable: data });
  }

  if (parsed.data.action === 'TOGGLE_PAUSE') {
    const { data, error } = await supabase
      .from('receivables')
      .update({ reminders_paused: parsed.data.paused })
      .eq('id', id)
      .eq('workspace_id', workspace.id)
      .select('*')
      .single();
    if (error) return NextResponse.json({ error: 'UPDATE_FAILED' }, { status: 500 });
    return NextResponse.json({ ok: true, receivable: data });
  }

  if (parsed.data.action === 'CALL_DONE') {
    const { data: rec } = await supabase
      .from('receivables')
      .select('id, doc_type, due_date')
      .eq('id', id)
      .eq('workspace_id', workspace.id)
      .single();
    if (!rec) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    const todayISO = todayInTimezoneISO(workspace.reminder_timezone);
    const nextStatus = rec.doc_type === 'INVOICE' && rec.due_date < todayISO ? 'OVERDUE' : 'PENDING';
    const { data, error } = await supabase
      .from('receivables')
      .update({
        status: nextStatus,
        last_contacted_at: new Date().toISOString(),
        next_action_type: 'EMAIL',
        context_note: parsed.data.note ?? undefined,
      })
      .eq('id', id)
      .eq('workspace_id', workspace.id)
      .select('*')
      .single();
    if (error) return NextResponse.json({ error: 'UPDATE_FAILED' }, { status: 500 });
    return NextResponse.json({ ok: true, receivable: data });
  }

  if (parsed.data.action === 'PREPARE_FIRST_DRAFT') {
    const { data: rec } = await supabase
      .from('receivables')
      .select('*, contacts(*)')
      .eq('id', id)
      .eq('workspace_id', workspace.id)
      .single();
    if (!rec || !rec.contacts) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    const contact = Array.isArray(rec.contacts) ? rec.contacts[0] : rec.contacts;
    const { data: rule } = await supabase
      .from('reminder_rules')
      .select('*')
      .eq('workspace_id', workspace.id)
      .eq('doc_type', rec.doc_type)
      .eq('is_active', true)
      .order('offset_days', { ascending: true })
      .limit(1)
      .maybeSingle();

    const locale = contact.locale === 'en' ? 'en' : 'fr';
    const todayISO = todayInTimezoneISO(workspace.reminder_timezone);
    const rendered = renderReminderEmail({
      locale,
      docType: rec.doc_type,
      formatMode: rule?.format_mode ?? 'PLAIN',
      subjectTemplate: locale === 'fr' ? (rule?.subject_fr ?? 'Suivi {{numero_doc}}') : (rule?.subject_en ?? 'Follow-up {{numero_doc}}'),
      bodyTemplate: locale === 'fr' ? (rule?.body_fr ?? '{{salutation}}\n\nPouvez-vous confirmer la suite pour {{numero_doc}} ({{montant_du}}) ?\n\n{{signature}}') : (rule?.body_en ?? '{{salutation}}\n\nFollowing up on {{numero_doc}} ({{montant_du}}).\n\n{{signature}}'),
      fallbackGreetingFr: rule?.fallback_greeting_fr ?? 'Bonjour,',
      fallbackGreetingEn: rule?.fallback_greeting_en ?? 'Hello,',
      includePaymentInstructions: Boolean(rule?.include_payment_instructions),
      includeLateNotice: Boolean(rule?.include_late_notice),
      includeUnsubscribeLink: false,
      contactFirstName: contact.first_name,
      contactPreferredName: contact.preferred_name,
      relationTone: contact.relation_tone,
      relationshipContext: contact.relationship_context,
      contactCompanyName: contact.display_name,
      docNumber: rec.doc_number,
      balanceDueCents: rec.balance_due_cents,
      currency: rec.currency,
      dueDateISO: rec.due_date,
      todayISO,
      contextNote: rec.context_note,
      bankAccountHolder: workspace.bank_account_holder,
      bankIban: workspace.bank_iban,
      bankBic: workspace.bank_bic,
      paymentInstructions: workspace.payment_instructions,
      lateNoticeFr: workspace.legal_late_notice_fr,
      lateNoticeEn: workspace.legal_late_notice_en,
      signatureText: workspace.signature_text,
      unsubscribeUrl: null,
    });
    if (!rendered.ok) return NextResponse.json({ error: rendered.reason }, { status: 400 });

    const admin = createSupabaseAdmin();
    const { data: draftLog, error: logErr } = await admin
      .from('reminder_logs')
      .insert({
        workspace_id: workspace.id,
        receivable_id: rec.id,
        rule_id: rule?.id ?? null,
        cycle_key: rule?.cycle_key ?? `PREP_${Date.now()}`,
        trigger_type: 'MANUAL',
        recipient_email: contact.email_primary,
        cc_emails: contact.email_cc ?? [],
        bcc_emails: workspace.bcc_owner_email ? [workspace.bcc_owner_email] : [],
        subject_rendered: rendered.subject,
        body_rendered: rendered.text,
        scheduled_for: todayISO,
        status: 'DRAFT_REVIEW',
      })
      .select('*')
      .single();

    if (logErr || !draftLog) return NextResponse.json({ error: 'DRAFT_CREATE_FAILED' }, { status: 500 });
    return NextResponse.json({ ok: true, draftLog });
  }

  if (parsed.data.action === 'MARK_EXTERNAL_SENT') {
    const { data: rec } = await supabase
      .from('receivables')
      .select('id, doc_number, contacts(*)')
      .eq('id', id)
      .eq('workspace_id', workspace.id)
      .single();
    if (!rec || !rec.contacts) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    const contact = Array.isArray(rec.contacts) ? rec.contacts[0] : rec.contacts;
    const nowIso = new Date().toISOString();
    const admin = createSupabaseAdmin();

    const { error: insertErr } = await admin.from('reminder_logs').insert({
      workspace_id: workspace.id,
      receivable_id: rec.id,
      rule_id: parsed.data.ruleId ?? null,
      delivery_method: 'EXTERNAL_MANUAL',
      cycle_key: `EXTERNAL_${Date.now()}`,
      trigger_type: 'EXTERNAL_MANUAL',
      recipient_email: contact.email_primary,
      cc_emails: contact.email_cc ?? [],
      bcc_emails: [],
      subject_rendered: parsed.data.subjectOverride?.trim() || `Relance externe — ${rec.doc_number}`,
      body_rendered: parsed.data.bodyOverride?.trim() || null,
      status: 'SENT',
      approved_at: nowIso,
      approved_by: user.id,
      sent_at: nowIso,
    });

    if (insertErr) {
      return NextResponse.json({ error: 'MARK_EXTERNAL_FAILED' }, { status: 500 });
    }

    await admin
      .from('receivables')
      .update({ last_contacted_at: nowIso })
      .eq('id', rec.id);

    return NextResponse.json({ ok: true, markedExternal: true, sentAt: nowIso });
  }

  // MANUAL_SEND
  const planTier = (workspace.plan_tier as PlanTier) ?? 'TRIAL';
  if (
    isTrialExpired({
      plan_tier: planTier,
      stripe_subscription_status: workspace.stripe_subscription_status,
      trial_ends_at: workspace.trial_ends_at,
      trial_started_at: workspace.trial_started_at,
    })
  ) {
    return NextResponse.json(
      { error: 'TRIAL_EXPIRED', message: 'Votre essai gratuit est terminé. Choisissez Standard ou Pro pour envoyer de nouvelles relances.' },
      { status: 402 }
    );
  }

  const rl = await checkRateLimit('manual-send', user.id, 30, '10 m');
  if (!rl.allowed) return NextResponse.json({ error: 'RATE_LIMITED' }, { status: 429 });

  const admin = createSupabaseAdmin();
  const limits = getPlanLimits(planTier);
  if (limits.maxSentEmails !== null) {
    const { count } = await admin
      .from('reminder_logs')
      .select('id', { count: 'exact', head: true })
      .eq('workspace_id', workspace.id)
      .in('trigger_type', ['AUTO', 'MANUAL'])
      .in('status', ['SENT', 'DELIVERED', 'OPENED']);
    if ((count ?? 0) >= limits.maxSentEmails) {
      return NextResponse.json(
        { error: 'EMAIL_QUOTA_REACHED', message: `Plafond de ${limits.maxSentEmails} emails atteints pendant l’essai gratuit.` },
        { status: 402 }
      );
    }
  }

  const { data: rec } = await supabase
    .from('receivables')
    .select('*, contacts(*)')
    .eq('id', id)
    .eq('workspace_id', workspace.id)
    .single();
  if (!rec || !rec.contacts) {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  }

  const contact = Array.isArray(rec.contacts) ? rec.contacts[0] : rec.contacts;
  const { data: playbook } = await supabase
    .from('playbooks')
    .select('*')
    .eq('id', rec.playbook_id)
    .maybeSingle();

  const { data: rule } = parsed.data.ruleId
    ? await supabase.from('reminder_rules').select('*').eq('id', parsed.data.ruleId).eq('workspace_id', workspace.id).maybeSingle()
    : await supabase
        .from('reminder_rules')
        .select('*')
        .eq('workspace_id', workspace.id)
        .eq('doc_type', rec.doc_type)
        .eq('is_active', true)
        .order('offset_days', { ascending: true })
        .limit(1)
        .maybeSingle();

  const todayISO = todayInTimezoneISO(workspace.reminder_timezone);
  const guard = evaluateSendGuards({
    workspaceRemindersEnabled: workspace.reminders_global_enabled,
    playbookEnabled: playbook?.is_enabled ?? true,
    playbookType: (playbook?.playbook_type ?? 'INVOICE_RECOVERY') as PlaybookType,
    effectiveMode: 'MANUAL',
    contactRemindersEnabled: contact.reminders_enabled,
    contactEmail: contact.email_primary,
    contactEmailBounced: contact.email_bounced,
    contactUnsubscribedMarketing: contact.unsubscribed_marketing,
    contactVipManualOnly: contact.is_vip_manual_only,
    docType: rec.doc_type,
    status: rec.status === 'SNOOZED' ? 'PENDING' : rec.status,
    balanceDueCents: rec.balance_due_cents,
    remindersPaused: false,
    snoozedUntilISO: null,
    todayISO,
    alreadyLoggedCycleKey: false,
    sentTodayInPlaybook: 0,
    dailySendCap: playbook?.daily_send_cap ?? 50,
    attemptsAlreadySent: 0,
    maxAttempts: playbook?.max_attempts ?? 5,
    isManualSendAction: true,
  });

  if (!guard.ok) {
    return NextResponse.json({ error: guard.reason }, { status: 400 });
  }

  const env = getServerEnv();
  const locale = (contact.locale === 'en' ? 'en' : 'fr') as 'fr' | 'en';
  const unsubNeeded = Boolean(playbook?.require_unsubscribe_footer || rule?.include_unsubscribe_link);
  const unsubUrl = unsubNeeded
    ? `${env.NEXT_PUBLIC_APP_URL.replace(/\/+$/, '')}/unsubscribe?t=${encodeURIComponent(signUnsubscribeToken(contact.id, env.UNSUBSCRIBE_SECRET))}`
    : null;

  const subjectTpl = parsed.data.subjectOverride ?? (rule ? (locale === 'fr' ? rule.subject_fr : rule.subject_en) : `Suivi ${rec.doc_number}`);
  const bodyTpl = parsed.data.bodyOverride ?? (rule ? (locale === 'fr' ? rule.body_fr : rule.body_en) : `{{salutation}}\n\nPetit suivi concernant ${rec.doc_number}.\n\n{{signature}}`);

  const rendered = renderReminderEmail({
    locale,
    docType: rec.doc_type,
    formatMode: rule?.format_mode ?? 'PLAIN',
    subjectTemplate: subjectTpl,
    bodyTemplate: bodyTpl,
    fallbackGreetingFr: rule?.fallback_greeting_fr ?? 'Bonjour,',
    fallbackGreetingEn: rule?.fallback_greeting_en ?? 'Hello,',
    includePaymentInstructions: Boolean(rule?.include_payment_instructions),
    includeLateNotice: Boolean(rule?.include_late_notice),
    includeUnsubscribeLink: unsubNeeded,
    contactFirstName: contact.first_name,
    contactCompanyName: contact.display_name,
    docNumber: rec.doc_number,
    balanceDueCents: rec.balance_due_cents,
    currency: rec.currency,
    dueDateISO: rec.due_date,
    todayISO,
    contextNote: rec.context_note,
    bankAccountHolder: workspace.bank_account_holder,
    bankIban: workspace.bank_iban,
    bankBic: workspace.bank_bic,
    paymentInstructions: workspace.payment_instructions,
    lateNoticeFr: workspace.legal_late_notice_fr,
    lateNoticeEn: workspace.legal_late_notice_en,
    signatureText: workspace.signature_text,
    unsubscribeUrl: unsubUrl,
  });

  if (!rendered.ok) {
    return NextResponse.json({ error: rendered.reason }, { status: 400 });
  }

  const ccList = [...new Set([...(contact.email_cc ?? []), ...(rule?.cc_emails ?? [])])];
  const bccList = [...new Set([...(workspace.bcc_owner_email ? [workspace.bcc_owner_email] : []), ...(rule?.bcc_emails ?? [])])];
  const cycleKey = `MANUAL_${Date.now()}`;

  const resolvedConnId =
    parsed.data.emailConnectionId ?? rule?.email_connection_id ?? playbook?.email_connection_id ?? null;

  const sendRes = await sendWorkspaceEmail({
    workspaceId: workspace.id,
    admin,
    emailConnectionId: resolvedConnId,
    senderLabel: rule?.sender_name_override || workspace.sender_name || workspace.company_name,
    replyTo: rule?.reply_to_override || workspace.reply_to_email,
    to: [contact.email_primary],
    cc: ccList,
    bcc: bccList,
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
    idempotencyKey: `manual:${rec.id}:${cycleKey}`,
    unsubscribeUrl: unsubUrl,
  });

  const nowIso = new Date().toISOString();

  if (!sendRes.ok) {
    await admin.from('reminder_logs').insert({
      workspace_id: workspace.id,
      receivable_id: rec.id,
      rule_id: rule?.id ?? null,
      email_connection_id: resolvedConnId,
      cycle_key: cycleKey,
      trigger_type: 'MANUAL',
      recipient_email: contact.email_primary,
      subject_rendered: rendered.subject,
      body_rendered: rendered.text,
      status: 'FAILED',
      error_message: `RESEND_${sendRes.status}`,
    });
    return NextResponse.json({ error: `RESEND_${sendRes.status}` }, { status: 502 });
  }

  await admin.from('reminder_logs').insert({
    workspace_id: workspace.id,
    receivable_id: rec.id,
    rule_id: rule?.id ?? null,
    email_connection_id: sendRes.emailConnectionId,
    delivery_method: sendRes.channelUsed,
    cycle_key: cycleKey,
    trigger_type: 'MANUAL',
    recipient_email: contact.email_primary,
    cc_emails: ccList,
    bcc_emails: bccList,
    subject_rendered: rendered.subject,
    body_rendered: rendered.text,
    resend_message_id: sendRes.id,
    status: 'SENT',
    approved_at: nowIso,
    approved_by: user.id,
    sent_at: nowIso,
  });

  await admin
    .from('receivables')
    .update({ last_contacted_at: nowIso })
    .eq('id', rec.id);

  return NextResponse.json({ ok: true, resendId: sendRes.id });
}
