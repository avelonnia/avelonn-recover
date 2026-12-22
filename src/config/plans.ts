export type PlanTier = 'TRIAL' | 'SOLO' | 'PRO';
export type BillingInterval = 'month' | 'year';

export interface PlanDefinition {
  tier: PlanTier;
  name: string;
  durationMode?: 'calendar_days';
  durationDays?: number;
  monthlyHtEur: number;
  annualMonthlyHtEur: number;
  annualTotalHtEur: number;
  maxExtractions: number;
  visionExtractionsPerMonth: number;
  maxSentEmails: number | null;
  maxActiveDocs: number | null;
  dailySendCapTotal: number;
  playbooksMax: number;
  autoModeEnabled: boolean;
  webhookEnabled: boolean;
  prioritySupport: boolean;
  aiChatEnabled: boolean;
  aiChatMonthlyLimit: number;
  customDomainIncluded: boolean;
  multiEntityReady: boolean;
  onboardingEmailDays?: readonly [number, number, number];
}

export const PLAN_LIMITS: Record<PlanTier, PlanDefinition> = {
  TRIAL: {
    tier: 'TRIAL',
    name: 'Essai gratuit',
    durationMode: 'calendar_days',
    durationDays: 7,
    monthlyHtEur: 0,
    annualMonthlyHtEur: 0,
    annualTotalHtEur: 0,
    maxExtractions: 8,
    visionExtractionsPerMonth: 8,
    maxSentEmails: 25,
    maxActiveDocs: 10,
    dailySendCapTotal: 15,
    playbooksMax: 5,
    autoModeEnabled: false,
    webhookEnabled: false,
    prioritySupport: false,
    aiChatEnabled: false,
    aiChatMonthlyLimit: 0,
    customDomainIncluded: false,
    multiEntityReady: false,
    onboardingEmailDays: [1, 5, 7],
  },
  SOLO: {
    tier: 'SOLO',
    name: 'Solo',
    monthlyHtEur: 29,
    annualMonthlyHtEur: 23,
    annualTotalHtEur: 276,
    maxExtractions: 100,
    visionExtractionsPerMonth: 100,
    maxSentEmails: null,
    maxActiveDocs: null,
    dailySendCapTotal: 150,
    playbooksMax: 5,
    autoModeEnabled: true,
    webhookEnabled: false,
    prioritySupport: false,
    aiChatEnabled: true,
    aiChatMonthlyLimit: 100,
    customDomainIncluded: true,
    multiEntityReady: false,
  },
  PRO: {
    tier: 'PRO',
    name: 'Pro',
    monthlyHtEur: 79,
    annualMonthlyHtEur: 63,
    annualTotalHtEur: 756,
    maxExtractions: 1000,
    visionExtractionsPerMonth: 1000,
    maxSentEmails: null,
    maxActiveDocs: null,
    dailySendCapTotal: 500,
    playbooksMax: 5,
    autoModeEnabled: true,
    webhookEnabled: true,
    prioritySupport: true,
    aiChatEnabled: true,
    aiChatMonthlyLimit: 500,
    customDomainIncluded: true,
    multiEntityReady: true,
  },
};

import { OWNER_UNLIMITED_LIMITS, isOwnerAdminEmail } from '@/lib/auth/owner';

export const TRIAL_DURATION_DAYS = PLAN_LIMITS.TRIAL.durationDays ?? 7;

export function getPlanLimits(tier: PlanTier): PlanDefinition {
  return PLAN_LIMITS[tier] ?? PLAN_LIMITS.TRIAL;
}

export function getEffectivePlanLimits(tier: PlanTier, userEmail?: string | null): PlanDefinition {
  if (isOwnerAdminEmail(userEmail)) {
    return OWNER_UNLIMITED_LIMITS;
  }
  return getPlanLimits(tier);
}

export function getTrialEndTimestampMs(
  trialEndsAt?: string | null,
  trialStartedAt?: string | null
): number | null {
  if (trialEndsAt) {
    const ms = new Date(trialEndsAt).getTime();
    if (Number.isFinite(ms)) return ms;
  }
  if (trialStartedAt) {
    const startMs = new Date(trialStartedAt).getTime();
    if (Number.isFinite(startMs)) {
      return startMs + TRIAL_DURATION_DAYS * 86_400_000;
    }
  }
  return null;
}

export function getTrialDaysRemaining(
  trialEndsAt?: string | null,
  trialStartedAt?: string | null,
  nowMs = Date.now()
): number {
  const endMs = getTrialEndTimestampMs(trialEndsAt, trialStartedAt);
  if (endMs === null) return TRIAL_DURATION_DAYS;
  return Math.max(0, Math.ceil((endMs - nowMs) / 86_400_000));
}

export function isTrialExpired(
  workspace: {
    plan_tier: PlanTier;
    stripe_subscription_status?: string | null;
    trial_ends_at?: string | null;
    trial_started_at?: string | null;
  },
  nowMs = Date.now(),
  userEmail?: string | null
): boolean {
  if (isOwnerAdminEmail(userEmail)) return false;
  if (workspace.plan_tier !== 'TRIAL') return false;
  if (workspace.stripe_subscription_status === 'active') return false;
  const endMs = getTrialEndTimestampMs(workspace.trial_ends_at, workspace.trial_started_at);
  if (endMs === null) return false;
  return nowMs >= endMs;
}

export function formatTrialEndDateFR(
  trialEndsAt?: string | null,
  trialStartedAt?: string | null
): string {
  const endMs = getTrialEndTimestampMs(trialEndsAt, trialStartedAt);
  if (endMs === null) {
    const fallback = Date.now() + TRIAL_DURATION_DAYS * 86_400_000;
    return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }).format(
      new Date(fallback)
    );
  }
  return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }).format(
    new Date(endMs)
  );
}

export function getStripeStatusBadge(
  planTier: PlanTier,
  stripeStatus: string | null | undefined,
  trialEndsAt?: string | null,
  trialStartedAt?: string | null,
  isDemoMode = false
): { label: string; tone: 'info' | 'paid' | 'warn' | 'overdue' } {
  if (isDemoMode) {
    return { label: 'DÉMO (données fictives)', tone: 'warn' };
  }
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
    if (
      isTrialExpired({
        plan_tier: planTier,
        stripe_subscription_status: stripeStatus,
        trial_ends_at: trialEndsAt,
        trial_started_at: trialStartedAt,
      })
    ) {
      return { label: 'Essai terminé', tone: 'warn' };
    }
    const daysLeft = getTrialDaysRemaining(trialEndsAt, trialStartedAt);
    return {
      label: `En période d’essai — ${daysLeft}\u00A0${daysLeft > 1 ? 'jours restants' : 'jour restant'}`,
      tone: 'info',
    };
  }
  return { label: 'Actif', tone: 'paid' };
}
