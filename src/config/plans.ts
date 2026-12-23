import { OWNER_UNLIMITED_LIMITS, isOwnerAdminEmail } from '@/lib/auth/owner';

export type PlanTier = 'TRIAL' | 'SOLO' | 'PRO';
export type BillingInterval = 'month' | 'year';

export const TAX_DISPLAY_MODE: 'HT' | 'TTC' = 'HT';
export const AVELONN_VAT_EXEMPT_293B = false;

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
  maxActiveDocsMonthly: number | null;
  maxContacts: number | null;
  dailySendCapTotal: number;
  maxInboxes: number;
  maxUsers: number;
  playbooksMax: number;
  autoModeEnabled: boolean;
  webhookEnabled: boolean;
  prioritySupport: boolean;
  aiChatEnabled: boolean;
  aiChatMonthlyLimit: number;
  meetingNotesAiEnabled: boolean;
  maxMeetingNotesMonthly: number;
  maxBookingTypes: number;
  customDomainIncluded: boolean;
  multiEntityReady: boolean;
  onboardingEmailDays?: readonly [number, number, number];
}

export const PLAN_LIMITS: Record<PlanTier, PlanDefinition> = {
  TRIAL: {
    tier: 'TRIAL',
    name: 'Essai',
    durationMode: 'calendar_days',
    durationDays: 7,
    monthlyHtEur: 0,
    annualMonthlyHtEur: 0,
    annualTotalHtEur: 0,
    maxExtractions: 8,
    visionExtractionsPerMonth: 8,
    maxSentEmails: 25,
    maxActiveDocs: 10,
    maxActiveDocsMonthly: 10,
    maxContacts: 25,
    dailySendCapTotal: 10,
    maxInboxes: 1,
    maxUsers: 1,
    playbooksMax: 5,
    autoModeEnabled: false,
    webhookEnabled: false,
    prioritySupport: false,
    aiChatEnabled: false,
    aiChatMonthlyLimit: 0,
    meetingNotesAiEnabled: false,
    maxMeetingNotesMonthly: 0,
    maxBookingTypes: 1,
    customDomainIncluded: false,
    multiEntityReady: false,
    onboardingEmailDays: [1, 5, 7],
  },
  SOLO: {
    tier: 'SOLO',
    name: 'Standard',
    monthlyHtEur: 39,
    annualMonthlyHtEur: 32.5,
    annualTotalHtEur: 390,
    maxExtractions: 15,
    visionExtractionsPerMonth: 15,
    maxSentEmails: null,
    maxActiveDocs: null,
    maxActiveDocsMonthly: 50,
    maxContacts: 150,
    dailySendCapTotal: 100,
    maxInboxes: 1,
    maxUsers: 1,
    playbooksMax: 5,
    autoModeEnabled: true,
    webhookEnabled: false,
    prioritySupport: false,
    aiChatEnabled: true,
    aiChatMonthlyLimit: 20,
    meetingNotesAiEnabled: false,
    maxMeetingNotesMonthly: 0,
    maxBookingTypes: 1,
    customDomainIncluded: false,
    multiEntityReady: false,
  },
  PRO: {
    tier: 'PRO',
    name: 'Pro',
    monthlyHtEur: 93,
    annualMonthlyHtEur: 77.5,
    annualTotalHtEur: 930,
    maxExtractions: 150,
    visionExtractionsPerMonth: 150,
    maxSentEmails: null,
    maxActiveDocs: null,
    maxActiveDocsMonthly: null,
    maxContacts: null,
    dailySendCapTotal: 500,
    maxInboxes: 3,
    maxUsers: 3,
    playbooksMax: 5,
    autoModeEnabled: true,
    webhookEnabled: true,
    prioritySupport: true,
    aiChatEnabled: true,
    aiChatMonthlyLimit: 300,
    meetingNotesAiEnabled: true,
    maxMeetingNotesMonthly: 50,
    maxBookingTypes: 10,
    customDomainIncluded: true,
    multiEntityReady: true,
  },
};

export const TRIAL_DURATION_DAYS = PLAN_LIMITS.TRIAL.durationDays ?? 7;

export function normalizePlanTier(raw?: string | null): PlanTier {
  const upper = (raw ?? '').trim().toUpperCase();
  if (upper === 'PRO') return 'PRO';
  if (upper === 'SOLO' || upper === 'STANDARD') return 'SOLO';
  return 'TRIAL';
}

export function getPlanDisplayName(tier?: PlanTier | string | null): string {
  const normalized = normalizePlanTier(tier);
  return PLAN_LIMITS[normalized].name;
}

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
