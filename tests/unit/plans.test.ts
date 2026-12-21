import { describe, expect, it } from 'vitest';
import { getPlanLimits, getStripeStatusBadge, PLAN_LIMITS } from '@/lib/plans';

describe('plans.ts', () => {
  it('defines aligned quotas without contradictions', () => {
    expect(PLAN_LIMITS.TRIAL.visionExtractionsPerMonth).toBe(15);
    expect(PLAN_LIMITS.SOLO.monthlyHtEur).toBe(29);
    expect(PLAN_LIMITS.SOLO.webhookEnabled).toBe(false);
    expect(PLAN_LIMITS.PRO.monthlyHtEur).toBe(79);
    expect(PLAN_LIMITS.PRO.dailySendCapTotal).toBe(500);
    expect(PLAN_LIMITS.PRO.webhookEnabled).toBe(true);
    expect(getPlanLimits('PRO').dailySendCapTotal).toBe(500);
  });

  it('translates Stripe subscription statuses into French badges', () => {
    expect(getStripeStatusBadge('PRO', 'active').label).toBe('Actif');
    expect(getStripeStatusBadge('SOLO', 'past_due').label).toBe('Paiement à régulariser');
    expect(getStripeStatusBadge('SOLO', 'canceled').label).toBe('Annulé');
    const futureTrial = new Date(Date.now() + 5 * 86_400_000).toISOString();
    expect(getStripeStatusBadge('TRIAL', 'trialing', futureTrial).label).toContain('En période d’essai');
  });
});
