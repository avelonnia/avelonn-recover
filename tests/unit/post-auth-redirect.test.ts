import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import {
  AUTH_ORIGIN_COOKIE,
  PENDING_PLAN_COOKIE,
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
  it('exposes the expected auth cookies', () => {
    expect(PENDING_PLAN_COOKIE).toBe('avelonn_pending_plan');
    expect(AUTH_ORIGIN_COOKIE).toBe('avelonn_auth_origin');
  });

  it('routes active + onboarded users to /dashboard regardless of pendingPlan', () => {
    expect(
      computePostAuthDestination({
        hasActiveSubscription: true,
        onboardingCompleted: true,
        pendingPlan: 'pro',
      })
    ).toBe('/dashboard');
    expect(
      computePostAuthDestination({
        hasActiveSubscription: true,
        onboardingCompleted: true,
        pendingPlan: 'standard:year',
      })
    ).toBe('/dashboard');
    expect(
      computePostAuthDestination({
        hasActiveSubscription: true,
        onboardingCompleted: true,
        pendingPlan: null,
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

  it('routes unsubscribed users with valid pendingPlan from /inscription to /checkout/start', () => {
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

  it('never routes login flow (pendingPlan cleared to null) to /checkout/start', () => {
    const scenarios = [
      { hasActiveSubscription: true, onboardingCompleted: true, pendingPlan: null },
      { hasActiveSubscription: true, onboardingCompleted: false, pendingPlan: null },
      { hasActiveSubscription: false, onboardingCompleted: true, pendingPlan: null },
      { hasActiveSubscription: false, onboardingCompleted: false, pendingPlan: null },
    ];
    for (const s of scenarios) {
      expect(computePostAuthDestination(s)).not.toContain('/checkout/start');
    }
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
