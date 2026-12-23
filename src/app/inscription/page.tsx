import { redirect } from 'next/navigation';
import { InscriptionClient } from '@/components/auth/InscriptionClient';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { resolveSupabasePublicKey, resolveSupabasePublicUrl } from '@/lib/supabase/env';
import {
  getWorkspaceRoutingState,
  parsePendingPlan,
} from '@/lib/auth/post-auth-redirect';

export const dynamic = 'force-dynamic';

export default async function InscriptionPage({
  searchParams,
}: {
  searchParams: Promise<{
    plan?: string;
    interval?: string;
    email?: string;
    error?: string;
    auth_error?: string;
  }>;
}) {
  const params = await searchParams;
  const rawPlan = params.plan || '';
  const rawInterval = params.interval === 'year' ? 'year' : 'month';
  const parsed = parsePendingPlan(
    rawPlan ? (rawInterval === 'year' ? `${rawPlan}:year` : rawPlan) : null
  );
  const selectedPlan: 'standard' | 'pro' = parsed?.plan ?? 'pro';
  const interval: 'month' | 'year' = parsed?.interval ?? rawInterval;
  let currentUnpaidEmail: string | null = null;

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const state = await getWorkspaceRoutingState(supabase, user);
        if (state.hasActiveSubscription) {
          redirect(state.onboardingCompleted ? '/dashboard' : '/onboarding');
        }
        currentUnpaidEmail = user.email ?? null;
      }
    } catch (err) {
      if (
        err &&
        typeof err === 'object' &&
        'digest' in err &&
        String((err as { digest?: string }).digest).startsWith('NEXT_REDIRECT')
      ) {
        throw err;
      }
    }
  }

  const initialEmail = params.email || '';
  const hasOAuthError = params.error === 'oauth_failed' || params.auth_error === 'oauth';
  const initialAuthError = hasOAuthError
    ? 'La connexion avec Google a échoué ou a été annulée. Réessayez ou utilisez votre email.'
    : null;

  const supabaseUrl = resolveSupabasePublicUrl();
  const supabaseAnonKey = resolveSupabasePublicKey();

  return (
    <InscriptionClient
      selectedPlan={selectedPlan}
      interval={interval}
      initialEmail={initialEmail}
      initialAuthError={initialAuthError}
      currentUnpaidEmail={currentUnpaidEmail}
      supabaseUrl={supabaseUrl}
      supabaseAnonKey={supabaseAnonKey}
    />
  );
}
