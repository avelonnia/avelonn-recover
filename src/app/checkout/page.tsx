import { cookies } from 'next/headers';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { isAnnualStripeConfigured } from '@/lib/stripe';
import { CheckoutClient } from '@/components/billing/CheckoutClient';

export const dynamic = 'force-dynamic';

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; interval?: string; canceled?: string; auto?: string }>;
}) {
  const params = await searchParams;
  const rawPlan = (params.plan ?? 'SOLO').toUpperCase();
  const initialPlan: 'SOLO' | 'PRO' = rawPlan === 'PRO' ? 'PRO' : 'SOLO';
  const annualEnabled = isAnnualStripeConfigured();
  const initialInterval: 'month' | 'year' =
    annualEnabled && params.interval === 'year' ? 'year' : 'month';
  const canceled = params.canceled === '1';
  const autoStart = params.auto === '1';

  const cookieStore = await cookies();
  const isDemo = cookieStore.get('avelonn_demo')?.value === '1';
  const demoEmail = cookieStore.get('avelonn_demo_email')?.value ?? null;

  let isLoggedIn = false;
  let userEmail: string | null = demoEmail;

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        isLoggedIn = true;
        userEmail = user.email ?? null;
      }
    } catch {
      isLoggedIn = false;
    }
  }

  return (
    <CheckoutClient
      initialPlan={initialPlan}
      initialInterval={initialInterval}
      annualEnabled={annualEnabled}
      isLoggedIn={isLoggedIn}
      isDemo={isDemo}
      userEmail={userEmail}
      canceled={canceled}
      autoStart={autoStart}
    />
  );
}
