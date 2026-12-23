import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { isAnnualStripeConfigured } from '@/lib/stripe';
import { PricingClient } from '@/components/marketing/PricingClient';

export const dynamic = 'force-dynamic';

export default async function PricingPage() {
  const annualEnabled = isAnnualStripeConfigured();
  let hasUsedTrial = false;
  let isLoggedIn = false;

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        isLoggedIn = true;
        const { data: ws } = await supabase
          .from('workspaces')
          .select('trial_used_at')
          .eq('owner_id', user.id)
          .maybeSingle();
        hasUsedTrial = Boolean(ws?.trial_used_at);
      }
    } catch {
      hasUsedTrial = false;
    }
  }

  return (
    <PricingClient
      annualEnabled={annualEnabled}
      hasUsedTrial={hasUsedTrial}
      isLoggedIn={isLoggedIn}
    />
  );
}
