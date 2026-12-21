import { NextResponse } from 'next/server';
import { getServerEnv } from '@/lib/env';
import { getAppUrl } from '@/lib/app-url';
import { PLAN_LIMITS, isTrialExpired, type PlanTier } from '@/lib/plans';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { diffDaysISO, isWeekdayISO, todayInTimezoneISO } from '@/lib/billing/dates';
import { isFrenchPublicHolidayISO, isWithinPauseRangeISO } from '@/lib/billing/holidays';
import { evaluateSendGuards } from '@/lib/recover/guards';
import { renderReminderEmail } from '@/lib/recover/templates';
import { sendWorkspaceEmail } from '@/lib/recover/email-sender';
import { processTrialOnboardingEmails } from '@/lib/recover/trial-onboarding-emails';
import { signUnsubscribeToken, timingSafeEqualStr } from '@/lib/security/tokens';
import type { PlaybookType } from '@/lib/recover/default-templates';

export const maxDuration = 60;

export async function GET(request: Request) {
  const env = getServerEnv();
  const authHeader = request.headers.get('authorization') ?? '';
  if (!timingSafeEqualStr(authHeader, `Bearer ${env.CRON_SECRET}`)) {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  }

  const admin = createSupabaseAdmin();
  const appUrl = getAppUrl();
  const summary = {
    overdueMarked: 0,
    draftsCreated: 0,
    emailsSent: 0,
    skipped: 0,
    escalated: 0,
    failed: 0,
    onboardingEmails: 0,
  };

  const { data: workspaces } = await admin
    .from('workspaces')
    .select('*')
    .eq('reminders_global_enabled', true);

  for (const ws of workspaces ?? []) {
    try {
      summary.onboardingEmails += await processTrialOnboardingEmails(admin, ws);
    } catch {
      // Non-blocking onboarding reminder
    }

    const todayISO = todayInTimezoneISO(ws.reminder_timezone);
    if (ws.reminder_weekdays_only && !isWeekdayISO(todayISO)) continue;
    if (ws.exclude_french_holidays && isFrenchPublicHolidayISO(todayISO)) continue;
    if (isWithinPauseRangeISO(todayISO, ws.holiday_pause_start, ws.holiday_pause_end)) continue;

    // 1. Basculer les factures échues en OVERDUE
    const { data: newlyOverdue } = await admin
      .from('receivables')
      .update({ status: 'OVERDUE' })
      .eq('workspace_id', ws.id)
      .eq('doc_type', 'INVOICE')
      .eq('status', 'PENDING')
      .lt('due_date', todayISO)
      .select('id');
    summary.overdueMarked += newlyOverdue?.length ?? 0;

    const planTier = (ws.plan_tier as PlanTier) ?? 'TRIAL';
    if (
      isTrialExpired({
        plan_tier: planTier,
        stripe_subscription_status: ws.stripe_subscription_status,
        trial_ends_at: ws.trial_ends_at,
        trial_started_at: ws.trial_started_at,
      })
    ) {
      continue;
    }

    const planLimits = PLAN_LIMITS[planTier] ?? PLAN_LIMITS.TRIAL;

    let totalSentAllTimeInWorkspace = 0;
    if (planLimits.maxSentEmails !== null) {
      const { count } = await admin
        .from('reminder_logs')
        .select('id', { count: 'exact', head: true })
        .eq('workspace_id', ws.id)
        .in('trigger_type', ['AUTO', 'MANUAL'])
        .in('status', ['SENT', 'DELIVERED', 'OPENED']);
      totalSentAllTimeInWorkspace = count ?? 0;
      if (totalSentAllTimeInWorkspace >= planLimits.maxSentEmails) {
        continue;
      }
    }

    // 2. Charger playbooks, règles et compteurs du jour
    const { data: playbooks } = await admin
      .from('playbooks')
      .select('*')
      .eq('workspace_id', ws.id)
      .eq('is_enabled', true);
    if (!playbooks?.length) continue;

    const { data: rules } = await admin
      .from('reminder_rules')
      .select('*')
      .eq('workspace_id', ws.id)
      .eq('is_active', true)
      .order('offset_days', { ascending: true });
    if (!rules?.length) continue;

    const { data: todayLogs } = await admin
      .from('reminder_logs')
      .select('receivable_id, rule_id, trigger_type, status')
      .eq('workspace_id', ws.id)
      .gte('sent_at', `${todayISO}T00:00:00Z`);

    const ruleToPlaybook = new Map<string, string>(
      rules.filter((r) => Boolean(r.playbook_id)).map((r) => [r.id, r.playbook_id])
    );
    const sentCountByPlaybook = new Map<string, number>();
    let totalSentTodayInWorkspace = 0;
    for (const log of todayLogs ?? []) {
      if (log.trigger_type === 'AUTO' && log.rule_id && ['SENT', 'DELIVERED', 'OPENED'].includes(log.status)) {
        totalSentTodayInWorkspace += 1;
        const pbId = ruleToPlaybook.get(log.rule_id);
        if (pbId) sentCountByPlaybook.set(pbId, (sentCountByPlaybook.get(pbId) ?? 0) + 1);
      }
    }

    const { data: receivables } = await admin
      .from('receivables')
      .select('*, contacts!inner(*)')
      .eq('workspace_id', ws.id)
      .in('status', ['PENDING', 'OVERDUE'])
      .eq('reminders_paused', false);

    for (const rec of receivables ?? []) {
      if (totalSentTodayInWorkspace >= planLimits.dailySendCapTotal) break;
      if (planLimits.maxSentEmails !== null && totalSentAllTimeInWorkspace >= planLimits.maxSentEmails) break;

      const contact = Array.isArray(rec.contacts) ? rec.contacts[0] : rec.contacts;
      const playbook = playbooks.find((p) => p.id === rec.playbook_id);
      if (!playbook || !contact) continue;

      const { data: recLogs } = await admin
        .from('reminder_logs')
        .select('cycle_key, trigger_type, status')
        .eq('receivable_id', rec.id);

      const usedCycles = new Set((recLogs ?? []).map((l) => l.cycle_key));
      const attemptsSent = (recLogs ?? []).filter(
        (l) => l.trigger_type !== 'TEST' && ['SENT', 'DELIVERED', 'OPENED'].includes(l.status)
      ).length;

      if (attemptsSent >= playbook.max_attempts) {
        if (playbook.escalate_to_manual_task) {
          await admin
            .from('receivables')
            .update({ status: 'STOPPED_MAX_ATTEMPTS', next_action_type: 'CALL', next_action_at: todayISO })
            .eq('id', rec.id);
          summary.escalated += 1;
        }
        continue;
      }

      const ageDays = diffDaysISO(todayISO, rec.due_date);
      const eligibleRules = rules
        .filter((r) => r.playbook_id === playbook.id && ageDays >= r.offset_days)
        .sort((a, b) => b.offset_days - a.offset_days);

      const targetRule = eligibleRules[0];
      if (!targetRule || usedCycles.has(targetRule.cycle_key)) continue;

      let effectiveMode = (rec.automation_mode_override ??
        (contact.is_vip_manual_only ? 'MANUAL' : playbook.automation_mode)) as 'MANUAL' | 'COPILOT' | 'AUTO';
      if (effectiveMode === 'AUTO' && !planLimits.autoModeEnabled) {
        effectiveMode = 'COPILOT';
      }

      const guard = evaluateSendGuards({
        workspaceRemindersEnabled: ws.reminders_global_enabled,
        playbookEnabled: playbook.is_enabled,
        playbookType: playbook.playbook_type as PlaybookType,
        effectiveMode,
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
        alreadyLoggedCycleKey: usedCycles.has(targetRule.cycle_key),
        sentTodayInPlaybook: sentCountByPlaybook.get(playbook.id) ?? 0,
        dailySendCap: playbook.daily_send_cap,
        attemptsAlreadySent: attemptsSent,
        maxAttempts: playbook.max_attempts,
        isManualSendAction: false,
      });

      if (!guard.ok) {
        if (guard.reason !== 'VIP_MANUAL_ONLY') {
          await admin.from('reminder_logs').insert({
            workspace_id: ws.id,
            receivable_id: rec.id,
            rule_id: targetRule.id,
            cycle_key: targetRule.cycle_key,
            trigger_type: 'AUTO',
            recipient_email: contact.email_primary,
            subject_rendered: targetRule.name,
            status: 'SKIPPED',
            skip_reason: guard.reason,
          });
          summary.skipped += 1;
          continue;
        }
      }

      const locale = (contact.locale === 'en' ? 'en' : 'fr') as 'fr' | 'en';
      const unsubNeeded = Boolean(playbook.require_unsubscribe_footer || targetRule.include_unsubscribe_link);
      const unsubUrl = unsubNeeded
        ? `${appUrl}/unsubscribe?t=${encodeURIComponent(signUnsubscribeToken(contact.id, env.UNSUBSCRIBE_SECRET))}`
        : null;

      const rendered = renderReminderEmail({
        locale,
        docType: rec.doc_type,
        formatMode: targetRule.format_mode,
        subjectTemplate: locale === 'fr' ? targetRule.subject_fr : targetRule.subject_en,
        bodyTemplate: locale === 'fr' ? targetRule.body_fr : targetRule.body_en,
        fallbackGreetingFr: targetRule.fallback_greeting_fr,
        fallbackGreetingEn: targetRule.fallback_greeting_en,
        includePaymentInstructions: targetRule.include_payment_instructions,
        includeLateNotice: targetRule.include_late_notice,
        includeUnsubscribeLink: unsubNeeded,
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
        bankAccountHolder: ws.bank_account_holder,
        bankIban: ws.bank_iban,
        bankBic: ws.bank_bic,
        paymentInstructions: ws.payment_instructions,
        lateNoticeFr: ws.legal_late_notice_fr,
        lateNoticeEn: ws.legal_late_notice_en,
        signatureText: ws.signature_text,
        unsubscribeUrl: unsubUrl,
      });

      if (!rendered.ok) {
        await admin.from('reminder_logs').insert({
          workspace_id: ws.id,
          receivable_id: rec.id,
          rule_id: targetRule.id,
          cycle_key: targetRule.cycle_key,
          trigger_type: 'AUTO',
          recipient_email: contact.email_primary,
          subject_rendered: targetRule.name,
          status: 'SKIPPED',
          skip_reason: rendered.reason,
        });
        summary.skipped += 1;
        continue;
      }

      if (effectiveMode !== 'AUTO' || contact.is_vip_manual_only) {
        const { error: draftErr } = await admin.from('reminder_logs').insert({
          workspace_id: ws.id,
          receivable_id: rec.id,
          rule_id: targetRule.id,
          cycle_key: targetRule.cycle_key,
          trigger_type: 'AUTO',
          recipient_email: contact.email_primary,
          cc_emails: [...(contact.email_cc ?? []), ...(targetRule.cc_emails ?? [])],
          bcc_emails: [...(ws.bcc_owner_email ? [ws.bcc_owner_email] : []), ...(targetRule.bcc_emails ?? [])],
          subject_rendered: rendered.subject,
          body_rendered: rendered.text,
          scheduled_for: todayISO,
          status: 'DRAFT_REVIEW',
        });
        if (!draftErr) summary.draftsCreated += 1;
        continue;
      }

      const ccList = [...new Set([...(contact.email_cc ?? []), ...(targetRule.cc_emails ?? [])])];
      const bccList = [...new Set([...(ws.bcc_owner_email ? [ws.bcc_owner_email] : []), ...(targetRule.bcc_emails ?? [])])];
      const senderLabel = (targetRule.sender_name_override || ws.sender_name || ws.company_name).replace(/[<>\r\n]/g, '');

      const resolvedConnectionId = targetRule.email_connection_id ?? playbook.email_connection_id ?? null;
      const sendRes = await sendWorkspaceEmail({
        workspaceId: ws.id,
        admin,
        emailConnectionId: resolvedConnectionId,
        senderLabel,
        replyTo: targetRule.reply_to_override || ws.reply_to_email,
        to: [contact.email_primary],
        cc: ccList,
        bcc: bccList,
        subject: rendered.subject,
        text: rendered.text,
        html: rendered.html,
        idempotencyKey: `${rec.id}:${targetRule.cycle_key}`,
        unsubscribeUrl: unsubUrl,
      });

      if (!sendRes.ok) {
        await admin.from('reminder_logs').insert({
          workspace_id: ws.id,
          receivable_id: rec.id,
          rule_id: targetRule.id,
          email_connection_id: resolvedConnectionId,
          cycle_key: targetRule.cycle_key,
          trigger_type: 'AUTO',
          recipient_email: contact.email_primary,
          subject_rendered: rendered.subject,
          body_rendered: rendered.text,
          status: 'FAILED',
          error_message: `SEND_${sendRes.status}`,
        });
        summary.failed += 1;
        continue;
      }

      await admin.from('reminder_logs').insert({
        workspace_id: ws.id,
        receivable_id: rec.id,
        rule_id: targetRule.id,
        email_connection_id: sendRes.emailConnectionId,
        delivery_method: sendRes.channelUsed,
        cycle_key: targetRule.cycle_key,
        trigger_type: 'AUTO',
        recipient_email: contact.email_primary,
        cc_emails: ccList,
        bcc_emails: bccList,
        subject_rendered: rendered.subject,
        body_rendered: rendered.text,
        resend_message_id: sendRes.id,
        status: 'SENT',
        sent_at: new Date().toISOString(),
      });

      await admin
        .from('receivables')
        .update({ last_contacted_at: new Date().toISOString() })
        .eq('id', rec.id);

      sentCountByPlaybook.set(playbook.id, (sentCountByPlaybook.get(playbook.id) ?? 0) + 1);
      totalSentTodayInWorkspace += 1;
      totalSentAllTimeInWorkspace += 1;
      summary.emailsSent += 1;
    }
  }

  return NextResponse.json({ ok: true, summary });
}
