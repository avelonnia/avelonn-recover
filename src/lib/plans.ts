export type PlanTier = 'TRIAL' | 'SOLO' | 'PRO';
export type BillingInterval = 'month' | 'year';

export interface PlanDefinition {
  tier: PlanTier;
  name: string;
  monthlyHtEur: number;
  annualMonthlyHtEur: number;
  annualTotalHtEur: number;
  visionExtractionsPerMonth: number;
  dailySendCapTotal: number;
  playbooksMax: number;
  autoModeEnabled: boolean;
  webhookEnabled: boolean;
  prioritySupport: boolean;
}

export const PLAN_LIMITS: Record<PlanTier, PlanDefinition> = {
  TRIAL: {
    tier: 'TRIAL',
    name: 'Essai gratuit',
    monthlyHtEur: 0,
    annualMonthlyHtEur: 0,
    annualTotalHtEur: 0,
    visionExtractionsPerMonth: 15,
    dailySendCapTotal: 15,
    playbooksMax: 5,
    autoModeEnabled: false,
    webhookEnabled: false,
    prioritySupport: false,
  },
  SOLO: {
    tier: 'SOLO',
    name: 'Solo',
    monthlyHtEur: 29,
    annualMonthlyHtEur: 23,
    annualTotalHtEur: 276,
    visionExtractionsPerMonth: 100,
    dailySendCapTotal: 150,
    playbooksMax: 5,
    autoModeEnabled: true,
    webhookEnabled: false,
    prioritySupport: false,
  },
  PRO: {
    tier: 'PRO',
    name: 'Pro',
    monthlyHtEur: 79,
    annualMonthlyHtEur: 63,
    annualTotalHtEur: 756,
    visionExtractionsPerMonth: 1000,
    dailySendCapTotal: 500,
    playbooksMax: 5,
    autoModeEnabled: true,
    webhookEnabled: true,
    prioritySupport: true,
  },
};

export const TRIAL_DURATION_DAYS = 14;

export function getPlanLimits(tier: PlanTier): PlanDefinition {
  return PLAN_LIMITS[tier] ?? PLAN_LIMITS.TRIAL;
}

export function getStripeStatusBadge(
  planTier: PlanTier,
  stripeStatus: string | null | undefined,
  trialEndsAt?: string | null
): { label: string; tone: 'info' | 'paid' | 'warn' | 'overdue' } {
  if (stripeStatus === 'active') {
    return { label: 'Actif', tone: 'paid' };
  }
  if (stripeStatus === 'past_due' || stripeStatus === 'unpaid') {
    return { label: 'Paiement à régulariser', tone: 'overdue' };
  }
  if (stripeStatus === 'canceled') {
    return { label: 'Annulé', tone: 'warn' };
  }
  if (planTier === 'TRIAL' || stripeStatus === 'trialing' || !stripeStatus) {
    let daysLeft = TRIAL_DURATION_DAYS;
    if (trialEndsAt) {
      const diffMs = new Date(trialEndsAt).getTime() - Date.now();
      daysLeft = Math.max(0, Math.ceil(diffMs / 86_400_000));
    }
    return {
      label: `En période d’essai — ${daysLeft}\u00A0${daysLeft > 1 ? 'jours restants' : 'jour restant'}`,
      tone: 'info',
    };
  }
  return { label: 'Actif', tone: 'paid' };
}
