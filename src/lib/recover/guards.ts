import { z } from 'zod';
import type { DocType, PlaybookType } from './default-templates';

const MARKETING_PLAYBOOKS: PlaybookType[] = ['OUTBOUND_LEAD', 'CALL_FOLLOWUP', 'CLIENT_REACTIVATION'];

export interface GuardContext {
  workspaceRemindersEnabled: boolean;
  playbookEnabled: boolean;
  playbookType: PlaybookType;
  effectiveMode: 'MANUAL' | 'COPILOT' | 'AUTO';
  contactRemindersEnabled: boolean;
  contactEmail: string;
  contactEmailBounced: boolean;
  contactUnsubscribedMarketing: boolean;
  contactVipManualOnly: boolean;
  docType: DocType;
  status: string;
  balanceDueCents: number;
  remindersPaused: boolean;
  snoozedUntilISO: string | null;
  todayISO: string;
  alreadyLoggedCycleKey: boolean;
  sentTodayInPlaybook: number;
  dailySendCap: number;
  attemptsAlreadySent: number;
  maxAttempts: number;
  isManualSendAction: boolean;
}

export function evaluateSendGuards(ctx: GuardContext): { ok: true } | { ok: false; reason: string } {
  if (!ctx.workspaceRemindersEnabled && !ctx.isManualSendAction) return { ok: false, reason: 'WORKSPACE_PAUSED' };
  if (!ctx.playbookEnabled && !ctx.isManualSendAction) return { ok: false, reason: 'PLAYBOOK_DISABLED' };
  if (!ctx.contactRemindersEnabled) return { ok: false, reason: 'CONTACT_PAUSED' };
  if (ctx.contactEmailBounced) return { ok: false, reason: 'EMAIL_BOUNCED' };
  if (!z.string().email().safeParse(ctx.contactEmail).success) return { ok: false, reason: 'INVALID_EMAIL' };
  if (MARKETING_PLAYBOOKS.includes(ctx.playbookType) && ctx.contactUnsubscribedMarketing) {
    return { ok: false, reason: 'UNSUBSCRIBED_MARKETING' };
  }
  if (!ctx.isManualSendAction && ctx.effectiveMode === 'AUTO' && ctx.contactVipManualOnly) {
    return { ok: false, reason: 'VIP_MANUAL_ONLY' };
  }
  if (!['PENDING', 'OVERDUE'].includes(ctx.status)) return { ok: false, reason: `STATUS_${ctx.status}` };
  if (ctx.docType === 'INVOICE' && ctx.balanceDueCents <= 0) return { ok: false, reason: 'ZERO_BALANCE' };
  if (ctx.remindersPaused) return { ok: false, reason: 'RECEIVABLE_PAUSED' };
  if (ctx.snoozedUntilISO && ctx.snoozedUntilISO > ctx.todayISO) return { ok: false, reason: 'SNOOZED' };
  if (!ctx.isManualSendAction && ctx.alreadyLoggedCycleKey) return { ok: false, reason: 'DUPLICATE_CYCLE' };
  if (!ctx.isManualSendAction && ctx.attemptsAlreadySent >= ctx.maxAttempts) return { ok: false, reason: 'MAX_ATTEMPTS_REACHED' };
  if (!ctx.isManualSendAction && ctx.sentTodayInPlaybook >= ctx.dailySendCap) return { ok: false, reason: 'DAILY_CAP_REACHED' };
  return { ok: true };
}
