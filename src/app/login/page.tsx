import { AuthClient } from '@/components/auth/AuthClient';
import { resolveSupabasePublicKey, resolveSupabasePublicUrl } from '@/lib/supabase/env';

export const dynamic = 'force-dynamic';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    email?: string;
    next?: string;
    intent?: string;
    plan?: string;
    interval?: string;
    error?: string;
    auth_error?: string;
  }>;
}) {
  const params = await searchParams;
  const initialEmail = params.email || '';
  const safeNext =
    params.next && params.next.startsWith('/') && !params.next.startsWith('//')
      ? params.next
      : null;
  const intent = params.intent === 'checkout' ? 'checkout' : 'trial';
  const rawPlan = (params.plan ?? '').toUpperCase();
  const plan: 'SOLO' | 'PRO' | undefined =
    rawPlan === 'PRO'
      ? 'PRO'
      : rawPlan === 'SOLO' || rawPlan === 'STANDARD'
      ? 'SOLO'
      : undefined;
  const interval: 'month' | 'year' = params.interval === 'year' ? 'year' : 'month';
  const hasOAuthError = params.error === 'oauth_failed' || params.auth_error === 'oauth';
  const initialAuthError = hasOAuthError
    ? 'La connexion externe n’a pas abouti ou a été annulée. Réessayez ou utilisez votre email professionnel.'
    : null;

  const supabaseUrl = resolveSupabasePublicUrl();
  const supabaseAnonKey = resolveSupabasePublicKey();

  return (
    <AuthClient
      mode="login"
      initialEmail={initialEmail}
      nextPath={safeNext}
      intent={intent}
      plan={plan}
      interval={interval}
      initialAuthError={initialAuthError}
      supabaseUrl={supabaseUrl}
      supabaseAnonKey={supabaseAnonKey}
    />
  );
}
