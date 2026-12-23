import { AuthClient } from '@/components/auth/AuthClient';

export const dynamic = 'force-dynamic';

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{
    email?: string;
    intent?: string;
    plan?: string;
    interval?: string;
    error?: string;
    auth_error?: string;
  }>;
}) {
  const params = await searchParams;
  const initialEmail = params.email || '';
  const intent = params.intent === 'checkout' ? 'checkout' : 'trial';
  const rawPlan = (params.plan ?? '').toUpperCase();
  const plan: 'SOLO' | 'PRO' | undefined =
    rawPlan === 'PRO' ? 'PRO' : rawPlan === 'SOLO' ? 'SOLO' : undefined;
  const interval: 'month' | 'year' = params.interval === 'year' ? 'year' : 'month';
  const hasOAuthError = params.error === 'oauth_failed' || params.auth_error === 'oauth';
  const initialAuthError = hasOAuthError
    ? 'La connexion externe n’a pas abouti ou a été annulée. Réessayez ou utilisez votre email professionnel.'
    : null;

  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
  const supabaseAnonKey = (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    ''
  ).trim();

  return (
    <AuthClient
      mode="signup"
      initialEmail={initialEmail}
      intent={intent}
      plan={plan}
      interval={interval}
      initialAuthError={initialAuthError}
      supabaseUrl={supabaseUrl}
      supabaseAnonKey={supabaseAnonKey}
    />
  );
}
