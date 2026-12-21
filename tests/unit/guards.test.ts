import { describe, expect, it } from 'vitest';
import { evaluateSendGuards, type GuardContext } from '@/lib/recover/guards';

const baseCtx: GuardContext = {
  workspaceRemindersEnabled: true,
  playbookEnabled: true,
  playbookType: 'INVOICE_RECOVERY',
  effectiveMode: 'AUTO',
  contactRemindersEnabled: true,
  contactEmail: 'client@example.com',
  contactEmailBounced: false,
  contactUnsubscribedMarketing: false,
  contactVipManualOnly: false,
  docType: 'INVOICE',
  status: 'OVERDUE',
  balanceDueCents: 120000,
  remindersPaused: false,
  snoozedUntilISO: null,
  todayISO: '2026-12-21',
  alreadyLoggedCycleKey: false,
  sentTodayInPlaybook: 2,
  dailySendCap: 30,
  attemptsAlreadySent: 1,
  maxAttempts: 5,
  isManualSendAction: false,
};

describe('guards.ts', () => {
  it('allows valid automated invoice reminder', () => {
    expect(evaluateSendGuards(baseCtx)).toEqual({ ok: true });
  });

  it('blocks bounced emails, zero balance, snoozed, VIP auto, and daily cap', () => {
    expect(evaluateSendGuards({ ...baseCtx, contactEmailBounced: true })).toEqual({
      ok: false,
      reason: 'EMAIL_BOUNCED',
    });
    expect(evaluateSendGuards({ ...baseCtx, balanceDueCents: 0 })).toEqual({
      ok: false,
      reason: 'ZERO_BALANCE',
    });
    expect(evaluateSendGuards({ ...baseCtx, snoozedUntilISO: '2026-12-25' })).toEqual({
      ok: false,
      reason: 'SNOOZED',
    });
    expect(evaluateSendGuards({ ...baseCtx, contactVipManualOnly: true })).toEqual({
      ok: false,
      reason: 'VIP_MANUAL_ONLY',
    });
    expect(evaluateSendGuards({ ...baseCtx, sentTodayInPlaybook: 30 })).toEqual({
      ok: false,
      reason: 'DAILY_CAP_REACHED',
    });
  });

  it('blocks marketing playbooks when contact unsubscribed but allows invoice recovery', () => {
    expect(
      evaluateSendGuards({
        ...baseCtx,
        playbookType: 'OUTBOUND_LEAD',
        docType: 'LEAD',
        contactUnsubscribedMarketing: true,
      })
    ).toEqual({ ok: false, reason: 'UNSUBSCRIBED_MARKETING' });

    expect(
      evaluateSendGuards({
        ...baseCtx,
        playbookType: 'INVOICE_RECOVERY',
        contactUnsubscribedMarketing: true,
      })
    ).toEqual({ ok: true });
  });
});
