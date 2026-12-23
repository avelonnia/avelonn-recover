import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import {
  computePostAuthDestination,
  parsePendingPlan,
} from '@/lib/auth/post-auth-redirect';

describe('parsePendingPlan', () => {
  it('parses standard, solo, and pro with optional interval', () => {
    expect(parsePendingPlan('standard')).toEqual({ plan: 'standard', interval: 'month' });
    expect(parsePendingPlan('solo')).toEqual({ plan: 'standard', interval: 'month' });
    expect(parsePendingPlan('pro')).toEqual({ plan: 'pro', interval: 'month' });
    expect(parsePendingPlan('pro:year')).toEqual({ plan: 'pro', interval: 'year' });
    expect(parsePendingPlan('standard%3Ayear')).toEqual({ plan: 'standard', interval: 'year' });
    expect(parsePendingPlan('PRO:MONTH')).toEqual({ plan: 'pro', interval: 'month' });
  });

  it('returns null for invalid or empty inputs', () => {
    expect(parsePendingPlan(null)).toBeNull();
    expect(parsePendingPlan(undefined)).toBeNull();
    expect(parsePendingPlan('')).toBeNull();
    expect(parsePendingPlan('enterprise')).toBeNull();
    expect(parsePendingPlan('trial')).toBeNull();
  });
});

describe('computePostAuthDestination', () => {
  it('routes active + onboarded users to /dashboard regardless of pendingPlan', () => {
    expect(
      computePostAuthDestination({
        hasActiveSubscription: true,
        onboardingCompleted: true,
        pendingPlan: 'pro',
      })
    ).toBe('/dashboard');
  });

  it('routes active + not-onboarded users to /onboarding regardless of pendingPlan', () => {
    expect(
      computePostAuthDestination({
        hasActiveSubscription: true,
        onboardingCompleted: false,
        pendingPlan: 'standard',
      })
    ).toBe('/onboarding');
  });

  it('routes unsubscribed users with valid pendingPlan to /checkout/start', () => {
    expect(
      computePostAuthDestination({
        hasActiveSubscription: false,
        onboardingCompleted: false,
        pendingPlan: 'standard',
      })
    ).toBe('/checkout/start?plan=standard');

    expect(
      computePostAuthDestination({
        hasActiveSubscription: false,
        onboardingCompleted: true,
        pendingPlan: 'pro:year',
      })
    ).toBe('/checkout/start?plan=pro&interval=year');
  });

  it('routes unsubscribed users without valid pendingPlan to /tarifs?notice=subscription_required', () => {
    expect(
      computePostAuthDestination({
        hasActiveSubscription: false,
        onboardingCompleted: false,
        pendingPlan: null,
      })
    ).toBe('/tarifs?notice=subscription_required');

    expect(
      computePostAuthDestination({
        hasActiveSubscription: false,
        onboardingCompleted: false,
        pendingPlan: 'invalid',
      })
    ).toBe('/tarifs?notice=subscription_required');
  });

  it('never returns the landing page /', () => {
    const cases = [
      { hasActiveSubscription: true, onboardingCompleted: true, pendingPlan: null },
      { hasActiveSubscription: true, onboardingCompleted: false, pendingPlan: null },
      { hasActiveSubscription: false, onboardingCompleted: false, pendingPlan: 'pro' },
      { hasActiveSubscription: false, onboardingCompleted: false, pendingPlan: null },
    ];
    for (const c of cases) {
      expect(computePostAuthDestination(c)).not.toBe('/');
    }
  });
});
