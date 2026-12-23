import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { isAnnualStripeConfigured } from '@/lib/stripe';
import { getWorkspaceRoutingState } from '@/lib/auth/post-auth-redirect';
import { PricingClient, type PricingAuthState, type PricingNotice } from '@/components/marketing/PricingClient';

export const dynamic = 'force-dynamic';

export default async function TarifsPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; checkout?: string; error?: string }>;
}) {
  const params = await searchParams;
  const annualEnabled = isAnnualStripeConfigured();

  let authState: PricingAuthState = 'guest';
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const state = await getWorkspaceRoutingState(supabase, user);
        authState = state.hasActiveSubscription
          ? 'authenticated_active'
          : 'authenticated_no_sub';
      }
    } catch {
      authState = 'guest';
    }
  }

  let notice: PricingNotice = null;
  if (params.notice === 'subscription_required') {
    notice = 'subscription_required';
  } else if (params.checkout === 'canceled') {
    notice = 'checkout_canceled';
  } else if (params.error === 'checkout_unavailable') {
    notice = 'checkout_unavailable';
  }

  return (
    <PricingClient
      annualEnabled={annualEnabled}
      authState={authState}
      notice={notice}
    />
  );
}
