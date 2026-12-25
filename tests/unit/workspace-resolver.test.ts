import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { pickCanonicalWorkspace } from '@/lib/supabase/workspace-resolver';
import type { WorkspaceRow } from '@/lib/types';

function makeWorkspace(overrides: Partial<WorkspaceRow> = {}): WorkspaceRow {
  return {
    id: overrides.id ?? 'ws-1',
    owner_id: overrides.owner_id ?? 'user-1',
    company_name: overrides.company_name ?? 'Mon Entreprise',
    sender_name: overrides.sender_name ?? null,
    country_code: overrides.country_code ?? 'FR',
    default_locale: overrides.default_locale ?? 'fr',
    reporting_currency: overrides.reporting_currency ?? 'EUR',
    reply_to_email: overrides.reply_to_email ?? 'contact@entreprise.fr',
    bcc_owner_email: null,
    signature_text: null,
    payment_instructions: null,
    legal_late_notice_fr: null,
    legal_late_notice_en: null,
    reminder_timezone: 'Europe/Paris',
    reminder_send_hour: 9,
    reminder_weekdays_only: true,
    reminders_global_enabled: true,
    plan_tier: overrides.plan_tier ?? 'TRIAL',
    stripe_customer_id: overrides.stripe_customer_id ?? null,
    stripe_subscription_id: overrides.stripe_subscription_id ?? null,
    stripe_price_id: overrides.stripe_price_id ?? null,
    stripe_subscription_status: overrides.stripe_subscription_status ?? null,
    onboarding_completed: overrides.onboarding_completed ?? false,
    created_at: overrides.created_at ?? '2026-12-20T10:00:00Z',
    updated_at: overrides.updated_at ?? '2026-12-20T10:00:00Z',
  };
}

describe('pickCanonicalWorkspace', () => {
  it('returns null for empty list and single element for length 1', () => {
    expect(pickCanonicalWorkspace([])).toBeNull();
    const only = makeWorkspace({ id: 'ws-only' });
    expect(pickCanonicalWorkspace([only])).toBe(only);
  });

  it('prefers workspace with real data over empty duplicate even if newer', () => {
    const emptyOld = makeWorkspace({ id: 'ws-empty', created_at: '2026-12-01T00:00:00Z' });
    const withData = makeWorkspace({ id: 'ws-data', created_at: '2026-12-10T00:00:00Z' });
    expect(
      pickCanonicalWorkspace([emptyOld, withData], { 'ws-empty': 0, 'ws-data': 3 })?.id
    ).toBe('ws-data');
  });

  it('prefers active paid subscription over empty TRIAL duplicate (owner or paying client)', () => {
    const trialDup = makeWorkspace({
      id: 'ws-trial',
      plan_tier: 'TRIAL',
      stripe_subscription_status: null,
      created_at: '2026-12-01T00:00:00Z',
    });
    const proActive = makeWorkspace({
      id: 'ws-pro',
      plan_tier: 'PRO',
      stripe_subscription_status: 'active',
      company_name: 'Avelonn',
      onboarding_completed: true,
      created_at: '2026-12-22T00:00:00Z',
    });
    expect(pickCanonicalWorkspace([trialDup, proActive])?.id).toBe('ws-pro');

    const soloActive = makeWorkspace({
      id: 'ws-solo',
      plan_tier: 'SOLO',
      stripe_subscription_status: 'active',
      stripe_subscription_id: 'sub_123',
      stripe_customer_id: 'cus_123',
      created_at: '2026-12-23T00:00:00Z',
    });
    expect(pickCanonicalWorkspace([trialDup, soloActive])?.id).toBe('ws-solo');
  });

  it('breaks ties by oldest created_at', () => {
    const newer = makeWorkspace({ id: 'ws-new', created_at: '2026-12-22T00:00:00Z' });
    const older = makeWorkspace({ id: 'ws-old', created_at: '2026-12-10T00:00:00Z' });
    expect(pickCanonicalWorkspace([newer, older])?.id).toBe('ws-old');
  });
});
