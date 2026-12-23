import { describe, expect, it } from 'vitest';
import {
  getPlanDisplayName,
  getPlanLimits,
  getStripeStatusBadge,
  getTrialDaysRemaining,
  isTrialExpired,
  normalizePlanTier,
  PLAN_LIMITS,
  TRIAL_DURATION_DAYS,
} from '@/lib/plans';

describe('plans.ts', () => {
  it('defines unified 7-day trial limits and Standard/Pro quotas without contradictions', () => {
    expect(TRIAL_DURATION_DAYS).toBe(7);
    expect(PLAN_LIMITS.TRIAL.durationMode).toBe('calendar_days');
    expect(PLAN_LIMITS.TRIAL.durationDays).toBe(7);
    expect(PLAN_LIMITS.TRIAL.maxExtractions).toBe(8);
    expect(PLAN_LIMITS.TRIAL.maxSentEmails).toBe(25);
    expect(PLAN_LIMITS.TRIAL.maxActiveDocs).toBe(10);
    expect(PLAN_LIMITS.TRIAL.playbooksMax).toBe(5);

    expect(PLAN_LIMITS.SOLO.name).toBe('Standard');
    expect(PLAN_LIMITS.SOLO.monthlyHtEur).toBe(39);
    expect(PLAN_LIMITS.SOLO.annualTotalHtEur).toBe(390);
    expect(PLAN_LIMITS.SOLO.dailySendCapTotal).toBe(100);
    expect(PLAN_LIMITS.SOLO.maxExtractions).toBe(15);
    expect(PLAN_LIMITS.SOLO.maxActiveDocsMonthly).toBe(50);
    expect(PLAN_LIMITS.SOLO.maxContacts).toBe(150);
    expect(PLAN_LIMITS.SOLO.meetingNotesAiEnabled).toBe(false);
    expect(PLAN_LIMITS.SOLO.webhookEnabled).toBe(false);

    expect(PLAN_LIMITS.PRO.monthlyHtEur).toBe(93);
    expect(PLAN_LIMITS.PRO.annualTotalHtEur).toBe(930);
    expect(PLAN_LIMITS.PRO.dailySendCapTotal).toBe(500);
    expect(PLAN_LIMITS.PRO.maxExtractions).toBe(150);
    expect(PLAN_LIMITS.PRO.meetingNotesAiEnabled).toBe(true);
    expect(PLAN_LIMITS.PRO.maxMeetingNotesMonthly).toBe(50);
    expect(PLAN_LIMITS.PRO.maxInboxes).toBe(3);
    expect(PLAN_LIMITS.PRO.maxUsers).toBe(3);
    expect(PLAN_LIMITS.PRO.webhookEnabled).toBe(true);
    expect(getPlanLimits('PRO').dailySendCapTotal).toBe(500);

    expect(normalizePlanTier('standard')).toBe('SOLO');
    expect(normalizePlanTier('solo')).toBe('SOLO');
    expect(normalizePlanTier('pro')).toBe('PRO');
    expect(getPlanDisplayName('SOLO')).toBe('Standard');
    expect(getPlanDisplayName('standard')).toBe('Standard');
  });

  it('detects active vs expired trials accurately', () => {
    const now = Date.now();
    const activeEnd = new Date(now + 4 * 86_400_000).toISOString();
    const expiredEnd = new Date(now - 3600_000).toISOString();

    expect(isTrialExpired({ plan_tier: 'TRIAL', trial_ends_at: activeEnd }, now)).toBe(false);
    expect(getTrialDaysRemaining(activeEnd, null, now)).toBe(4);
    expect(isTrialExpired({ plan_tier: 'TRIAL', trial_ends_at: expiredEnd }, now)).toBe(true);
    expect(isTrialExpired({ plan_tier: 'SOLO', trial_ends_at: expiredEnd }, now)).toBe(false);
  });

  it('translates Stripe subscription statuses into French badges including expired trial and demo', () => {
    expect(getStripeStatusBadge('PRO', 'active').label).toBe('Actif');
    expect(getStripeStatusBadge('SOLO', 'past_due').label).toBe('Paiement à régulariser');
    expect(getStripeStatusBadge('SOLO', 'canceled').label).toBe('Annulé');
    expect(getStripeStatusBadge('TRIAL', 'trialing', null, null, true).label).toBe('DÉMO (données fictives)');

    const futureTrial = new Date(Date.now() + 5 * 86_400_000).toISOString();
    expect(getStripeStatusBadge('TRIAL', 'trialing', futureTrial).label).toContain('En période d’essai');

    const pastTrial = new Date(Date.now() - 86_400_000).toISOString();
    expect(getStripeStatusBadge('TRIAL', 'trialing', pastTrial).label).toBe('Essai terminé');
  });

  it('enforces aiChatEnabled and monthly limits from PLAN_LIMITS', () => {
    expect(PLAN_LIMITS.TRIAL.aiChatEnabled).toBe(false);
    expect(PLAN_LIMITS.TRIAL.aiChatMonthlyLimit).toBe(0);
    expect(PLAN_LIMITS.SOLO.aiChatEnabled).toBe(true);
    expect(PLAN_LIMITS.SOLO.aiChatMonthlyLimit).toBe(20);
    expect(PLAN_LIMITS.PRO.aiChatEnabled).toBe(true);
    expect(PLAN_LIMITS.PRO.aiChatMonthlyLimit).toBe(300);
  });

  it('normalizes STANDARD/standard/PRO and preserves futuristic violet default across demo and theme vars', async () => {
    const { buildDemoDataset } = await import('@/lib/demo-data');
    const { buildWorkspaceThemeVars } = await import('@/lib/branding/workspace-theme');

    expect(normalizePlanTier('standard')).toBe('SOLO');
    expect(normalizePlanTier('STANDARD')).toBe('SOLO');
    expect(normalizePlanTier('PRO')).toBe('PRO');
    expect(buildDemoDataset().workspace.brand_primary_color).toBe('#635BFF');
    expect(buildWorkspaceThemeVars()['--brand-accent']).toBe('#635BFF');
  });
});
