import { AuthClient } from '@/components/auth/AuthClient';

export const dynamic = 'force-dynamic';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; error?: string; auth_error?: string }>;
}) {
  const params = await searchParams;
  const initialEmail = params.email || '';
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
      mode="login"
      initialEmail={initialEmail}
      initialAuthError={initialAuthError}
      supabaseUrl={supabaseUrl}
      supabaseAnonKey={supabaseAnonKey}
    />
  );
}
