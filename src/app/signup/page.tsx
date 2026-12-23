import { AuthClient } from '@/components/auth/AuthClient';
import { resolveSupabasePublicKey, resolveSupabasePublicUrl } from '@/lib/supabase/env';

export const dynamic = 'force-dynamic';

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{
    email?: string;
    intent?: string;
    plan?: string;
    interval?: string;
    next?: string;
    error?: string;
    auth_error?: string;
  }>;
}) {
  const params = await searchParams;
  const initialEmail = params.email || '';
  const intent = params.intent === 'checkout' ? 'checkout' : 'trial';
  const rawPlan = (params.plan ?? '').toUpperCase();
  const plan: 'SOLO' | 'PRO' | undefined =
    rawPlan === 'PRO'
      ? 'PRO'
      : rawPlan === 'SOLO' || rawPlan === 'STANDARD'
      ? 'SOLO'
      : undefined;
  const interval: 'month' | 'year' = params.interval === 'year' ? 'year' : 'month';
  const safeNext =
    params.next && params.next.startsWith('/') && !params.next.startsWith('//')
      ? params.next
      : null;
  const hasOAuthError = params.error === 'oauth_failed' || params.auth_error === 'oauth';
  const initialAuthError = hasOAuthError
    ? 'La connexion externe n’a pas abouti ou a été annulée. Réessayez ou utilisez votre email professionnel.'
    : null;

  const supabaseUrl = resolveSupabasePublicUrl();
  const supabaseAnonKey = resolveSupabasePublicKey();

  return (
    <AuthClient
      mode="signup"
      initialEmail={initialEmail}
      intent={intent}
      plan={plan}
      interval={interval}
      nextPath={safeNext}
      initialAuthError={initialAuthError}
      supabaseUrl={supabaseUrl}
      supabaseAnonKey={supabaseAnonKey}
    />
  );
}
