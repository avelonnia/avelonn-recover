import { NextResponse } from 'next/server';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { getAppUrl } from '@/lib/app-url';
import { createStripeCheckoutForUser } from '@/lib/stripe-checkout';
import {
  getWorkspaceRoutingState,
  parsePendingPlan,
  PENDING_PLAN_COOKIE,
} from '@/lib/auth/post-auth-redirect';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const rawPlan = url.searchParams.get('plan') || 'pro';
  const rawInterval = url.searchParams.get('interval') === 'year' ? 'year' : 'month';
  const parsed = parsePendingPlan(
    rawInterval === 'year' ? `${rawPlan}:year` : rawPlan
  );
  const planSlug = parsed?.plan ?? 'pro';
  const interval = parsed?.interval ?? 'month';
  const appUrl = getAppUrl(request);

  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(
      new URL(`/inscription?plan=${planSlug}${interval === 'year' ? '&interval=year' : ''}`, appUrl)
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(
      new URL(`/inscription?plan=${planSlug}${interval === 'year' ? '&interval=year' : ''}`, appUrl)
    );
  }

  const state = await getWorkspaceRoutingState(supabase, user);
  if (state.hasActiveSubscription) {
    const dest = state.onboardingCompleted ? '/dashboard' : '/onboarding';
    const res = NextResponse.redirect(new URL(dest, appUrl));
    res.cookies.delete(PENDING_PLAN_COOKIE);
    return res;
  }

  const result = await createStripeCheckoutForUser({
    request,
    supabase,
    user,
    rawPlan: planSlug,
    rawInterval: interval,
  });

  if (!result.ok) {
    const errRes = NextResponse.redirect(new URL('/tarifs?error=checkout_unavailable', appUrl));
    errRes.cookies.delete(PENDING_PLAN_COOKIE);
    return errRes;
  }

  const res = NextResponse.redirect(result.url, 303);
  res.cookies.delete(PENDING_PLAN_COOKIE);
  res.cookies.delete('avelonn_demo');
  res.cookies.delete('avelonn_demo_email');
  res.cookies.delete('avelonn_demo_company');
  return res;
}
