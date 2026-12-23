import { redirect } from 'next/navigation';
import { AuthClient } from '@/components/auth/AuthClient';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { resolveSupabasePublicKey, resolveSupabasePublicUrl } from '@/lib/supabase/env';
import {
  parsePendingPlan,
  resolvePostAuthRedirect,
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
  const pendingValue =
    interval === 'year' ? `${selectedPlan}:year` : selectedPlan;

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const dest = await resolvePostAuthRedirect(user.id, pendingValue, {
          supabase,
          userEmail: user.email,
        });
        redirect(dest);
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
    <AuthClient
      mode="signup"
      initialEmail={initialEmail}
      intent="checkout"
      plan={selectedPlan === 'pro' ? 'PRO' : 'SOLO'}
      interval={interval}
      initialAuthError={initialAuthError}
      supabaseUrl={supabaseUrl}
      supabaseAnonKey={supabaseAnonKey}
    />
  );
}
