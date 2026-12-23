import type { PlanDefinition } from '@/config/plans';

const DEFAULT_OWNER_EMAIL = 'avelonnia.bf@gmail.com';

export function getOwnerAdminEmail(): string {
  return (process.env.OWNER_ADMIN_EMAIL || DEFAULT_OWNER_EMAIL).trim().toLowerCase();
}

export function isOwnerAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === getOwnerAdminEmail();
}

export const OWNER_UNLIMITED_LIMITS: PlanDefinition = {
  tier: 'PRO',
  name: 'Pro · Accès Fondateur',
  monthlyHtEur: 0,
  annualMonthlyHtEur: 0,
  annualTotalHtEur: 0,
  maxExtractions: 999_999,
  visionExtractionsPerMonth: 999_999,
  maxSentEmails: null,
  maxActiveDocs: null,
  maxActiveDocsMonthly: null,
  maxContacts: null,
  dailySendCapTotal: 999_999,
  maxInboxes: 99,
  maxUsers: 99,
  playbooksMax: 5,
  autoModeEnabled: true,
  webhookEnabled: true,
  prioritySupport: true,
  aiChatEnabled: true,
  aiChatMonthlyLimit: 999_999,
  meetingNotesAiEnabled: true,
  maxMeetingNotesMonthly: 999_999,
  maxBookingTypes: 99,
  customDomainIncluded: true,
  multiEntityReady: true,
};
