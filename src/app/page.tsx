import { LandingPage } from '@/components/marketing/LandingPage';
import { isAnnualStripeConfigured } from '@/lib/stripe';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { getWorkspaceRoutingState } from '@/lib/auth/post-auth-redirect';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  let authStatus: 'guest' | 'authenticated_no_sub' | 'authenticated_active' = 'guest';

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const routing = await getWorkspaceRoutingState(supabase, user);
        authStatus = routing.hasActiveSubscription ? 'authenticated_active' : 'authenticated_no_sub';
      }
    } catch {
      authStatus = 'guest';
    }
  }

  return (
    <LandingPage
      annualEnabled={isAnnualStripeConfigured()}
      authStatus={authStatus}
    />
  );
}
