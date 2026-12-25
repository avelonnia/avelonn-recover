import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { getBestDbClient } from '@/lib/supabase/admin';
import { getServerEnv } from '@/lib/env';
import { getAppUrl } from '@/lib/app-url';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { todayInTimezoneISO } from '@/lib/billing/dates';
import { evaluateSendGuards } from '@/lib/recover/guards';
import { renderReminderEmail } from '@/lib/recover/templates';
import { signUnsubscribeToken } from '@/lib/security/tokens';
import { sendWorkspaceEmail } from '@/lib/recover/email-sender';
import { getEffectivePlanLimits, isTrialExpired, type PlanTier } from '@/config/plans';
import type { PlaybookType } from '@/lib/recover/default-templates';
import { fetchUserWorkspace } from '@/lib/supabase/workspace-resolver';

const approveItemSchema = z.object({
  logId: z.string().uuid(),
  emailConnectionId: z.string().uuid().nullable().optional(),
  subjectOverride: z.string().trim().min(1).max(240).optional(),
  bodyOverride: z.string().trim().min(1).max(8000).optional(),
});

const requestSchema = z.union([
  z.object({
    action: z.literal('DISCARD'),
    logId: z.string().uuid(),
  }),
  z.object({
    action: z.literal('MARK_EXTERNAL_SENT'),
    logId: z.string().uuid(),
    subjectOverride: z.string().trim().min(1).max(240).optional(),
    bodyOverride: z.string().trim().min(1).max(8000).optional(),
  }),
  z.object({
    items: z.array(approveItemSchema).min(1).max(50),
  }),
]);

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

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, { status: 400 });
  }

  const workspace = await fetchUserWorkspace(supabase, user.id, { userEmail: user.email });
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });
  const db = getBestDbClient(supabase);

  if ('action' in parsed.data && parsed.data.action === 'DISCARD') {
    await db
      .from('reminder_logs')
      .update({ status: 'CANCELLED', skip_reason: 'IGNORED_BY_USER' })
      .eq('id', parsed.data.logId)
      .eq('workspace_id', workspace.id)
      .eq('status', 'DRAFT_REVIEW');
    return NextResponse.json({ ok: true, discarded: true });
  }

  if ('action' in parsed.data && parsed.data.action === 'MARK_EXTERNAL_SENT') {
    const { data: draftLog } = await db
      .from('reminder_logs')
      .select('id, receivable_id, subject_rendered, body_rendered')
      .eq('id', parsed.data.logId)
      .eq('workspace_id', workspace.id)
      .eq('status', 'DRAFT_REVIEW')
      .maybeSingle();

    if (!draftLog) {
      return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    }

    const nowIso = new Date().toISOString();
    const updRes = await db
      .from('reminder_logs')
      .update({
        status: 'SENT',
        trigger_type: 'EXTERNAL_MANUAL',
        delivery_method: 'EXTERNAL_MANUAL',
        subject_rendered: parsed.data.subjectOverride ?? draftLog.subject_rendered,
        body_rendered: parsed.data.bodyOverride ?? draftLog.body_rendered,
        approved_at: nowIso,
        approved_by: user.id,
        sent_at: nowIso,
      })
      .eq('id', draftLog.id)
      .eq('workspace_id', workspace.id);

    if (updRes.error) {
      await db
        .from('reminder_logs')
        .update({
          status: 'SENT',
          trigger_type: 'MANUAL',
          subject_rendered: parsed.data.subjectOverride ?? draftLog.subject_rendered,
          body_rendered: parsed.data.bodyOverride ?? draftLog.body_rendered,
          approved_at: nowIso,
          approved_by: user.id,
          sent_at: nowIso,
        })
        .eq('id', draftLog.id)
        .eq('workspace_id', workspace.id);
    }

    if (draftLog.receivable_id) {
      await db
        .from('receivables')
        .update({ last_contacted_at: nowIso })
        .eq('id', draftLog.receivable_id)
        .eq('workspace_id', workspace.id);
    }

    return NextResponse.json({ ok: true, markedExternal: true, sentAt: nowIso });
  }

  const planTier = (workspace.plan_tier as PlanTier) ?? 'TRIAL';
  if (
    isTrialExpired(
      {
        plan_tier: planTier,
        stripe_subscription_status: workspace.stripe_subscription_status,
        trial_ends_at: workspace.trial_ends_at,
        trial_started_at: workspace.trial_started_at,
      },
      Date.now(),
      user.email
    )
  ) {
    return NextResponse.json(
      { error: 'TRIAL_EXPIRED', message: 'Votre essai gratuit est terminé. Choisissez Standard ou Pro pour envoyer de nouvelles relances.' },
      { status: 402 }
    );
  }

  const rl = await checkRateLimit('approve-send', user.id, 60, '10 m');
  if (!rl.allowed) return NextResponse.json({ error: 'RATE_LIMITED' }, { status: 429 });

  const env = getServerEnv();
  const appUrl = getAppUrl(request);
  const todayISO = todayInTimezoneISO(workspace.reminder_timezone);

  const limits = getEffectivePlanLimits(planTier, user.email);
  if (limits.maxSentEmails !== null) {
    const { count } = await db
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

  const results: Array<{ logId: string; status: 'SENT' | 'SKIPPED' | 'FAILED'; reason?: string }> = [];
  const items = 'items' in parsed.data ? parsed.data.items : [];

  for (const entry of items) {
    const { data: logRow } = await db
      .from('reminder_logs')
      .select('*, receivables(*, contacts(*)), reminder_rules(*)')
      .eq('id', entry.logId)
      .eq('workspace_id', workspace.id)
      .eq('status', 'DRAFT_REVIEW')
      .maybeSingle();

    if (!logRow || !logRow.receivables) {
      results.push({ logId: entry.logId, status: 'SKIPPED', reason: 'NOT_FOUND_OR_NOT_DRAFT' });
      continue;
    }

    const rec = Array.isArray(logRow.receivables) ? logRow.receivables[0] : logRow.receivables;
    const contact = rec.contacts ? (Array.isArray(rec.contacts) ? rec.contacts[0] : rec.contacts) : null;
    const rule = logRow.reminder_rules ? (Array.isArray(logRow.reminder_rules) ? logRow.reminder_rules[0] : logRow.reminder_rules) : null;

    if (!contact) {
      results.push({ logId: entry.logId, status: 'SKIPPED', reason: 'CONTACT_MISSING' });
      continue;
    }

    const { data: playbook } = await db
      .from('playbooks')
      .select('*')
      .eq('id', rec.playbook_id)
      .maybeSingle();

    const guard = evaluateSendGuards({
      workspaceRemindersEnabled: workspace.reminders_global_enabled,
      playbookEnabled: playbook?.is_enabled ?? true,
      playbookType: (playbook?.playbook_type ?? 'INVOICE_RECOVERY') as PlaybookType,
      effectiveMode: 'COPILOT',
      contactRemindersEnabled: contact.reminders_enabled,
      contactEmail: contact.email_primary,
      contactEmailBounced: contact.email_bounced,
      contactUnsubscribedMarketing: contact.unsubscribed_marketing,
      contactVipManualOnly: contact.is_vip_manual_only,
      docType: rec.doc_type,
      status: rec.status,
      balanceDueCents: rec.balance_due_cents,
      remindersPaused: rec.reminders_paused,
      snoozedUntilISO: rec.snoozed_until,
      todayISO,
      alreadyLoggedCycleKey: false,
      sentTodayInPlaybook: 0,
      dailySendCap: playbook?.daily_send_cap ?? 50,
      attemptsAlreadySent: 0,
      maxAttempts: playbook?.max_attempts ?? 5,
      isManualSendAction: true,
    });

    if (!guard.ok) {
      await db
        .from('reminder_logs')
        .update({ status: 'SKIPPED', skip_reason: guard.reason })
        .eq('id', logRow.id)
        .eq('workspace_id', workspace.id);
      results.push({ logId: entry.logId, status: 'SKIPPED', reason: guard.reason });
      continue;
    }

    const locale = (contact.locale === 'en' ? 'en' : 'fr') as 'fr' | 'en';
    const unsubNeeded = Boolean(playbook?.require_unsubscribe_footer || rule?.include_unsubscribe_link);
    const unsubUrl = unsubNeeded
      ? `${appUrl}/unsubscribe?t=${encodeURIComponent(signUnsubscribeToken(contact.id, env.UNSUBSCRIBE_SECRET))}`
      : null;

    const subject = entry.subjectOverride ?? logRow.subject_rendered;
    const bodyText = entry.bodyOverride ?? logRow.body_rendered ?? '';

    const rendered = renderReminderEmail({
      locale,
      docType: rec.doc_type,
      formatMode: rule?.format_mode ?? 'PLAIN',
      subjectTemplate: subject,
      bodyTemplate: bodyText,
      fallbackGreetingFr: rule?.fallback_greeting_fr ?? 'Bonjour,',
      fallbackGreetingEn: rule?.fallback_greeting_en ?? 'Hello,',
      includePaymentInstructions: false,
      includeLateNotice: false,
      includeUnsubscribeLink: Boolean(unsubNeeded && entry.bodyOverride),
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
      unsubscribeUrl: unsubUrl,
    });

    if (!rendered.ok) {
      results.push({ logId: entry.logId, status: 'SKIPPED', reason: rendered.reason });
      continue;
    }

    const senderLabel = rule?.sender_name_override || workspace.sender_name || workspace.company_name;
    const replyTo = rule?.reply_to_override || workspace.reply_to_email;
    const ccList = [...new Set([...(logRow.cc_emails ?? []), ...(contact.email_cc ?? [])])];
    const bccList = [...new Set([...(logRow.bcc_emails ?? [])])];

    const resolvedConnId =
      entry.emailConnectionId ?? rule?.email_connection_id ?? playbook?.email_connection_id ?? null;

    const sendRes = await sendWorkspaceEmail({
      workspaceId: workspace.id,
      admin: db,
      emailConnectionId: resolvedConnId,
      senderLabel,
      replyTo,
      to: [contact.email_primary],
      cc: ccList,
      bcc: bccList,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      idempotencyKey: `approve:${logRow.id}`,
      unsubscribeUrl: unsubUrl,
    });

    const nowIso = new Date().toISOString();
    if (!sendRes.ok) {
      await db
        .from('reminder_logs')
        .update({ status: 'FAILED', error_message: `RESEND_${sendRes.status}` })
        .eq('id', logRow.id)
        .eq('workspace_id', workspace.id);
      results.push({ logId: entry.logId, status: 'FAILED', reason: `RESEND_${sendRes.status}` });
      continue;
    }

    const okUpd = await db
      .from('reminder_logs')
      .update({
        subject_rendered: rendered.subject,
        body_rendered: rendered.text,
        email_connection_id: sendRes.emailConnectionId,
        delivery_method: sendRes.channelUsed,
        resend_message_id: sendRes.id,
        status: 'SENT',
        approved_at: nowIso,
        approved_by: user.id,
        sent_at: nowIso,
      })
      .eq('id', logRow.id)
      .eq('workspace_id', workspace.id);

    if (okUpd.error) {
      await db
        .from('reminder_logs')
        .update({
          subject_rendered: rendered.subject,
          body_rendered: rendered.text,
          resend_message_id: sendRes.id,
          status: 'SENT',
          approved_at: nowIso,
          approved_by: user.id,
          sent_at: nowIso,
        })
        .eq('id', logRow.id)
        .eq('workspace_id', workspace.id);
    }

    await db
      .from('receivables')
      .update({ last_contacted_at: nowIso })
      .eq('id', rec.id)
      .eq('workspace_id', workspace.id);

    results.push({ logId: entry.logId, status: 'SENT' });
  }

  return NextResponse.json({ ok: true, results });
}
