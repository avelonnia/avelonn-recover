import { cookies } from 'next/headers';
import { AuthClient } from '@/components/auth/AuthClient';

export const dynamic = 'force-dynamic';

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; error?: string; auth_error?: string }>;
}) {
  const params = await searchParams;
  const cookieStore = await cookies();
  const initialEmail = params.email || cookieStore.get('avelonn_demo_email')?.value || '';
  const hasOAuthError = params.error === 'oauth_failed' || params.auth_error === 'oauth';
  const initialAuthError = hasOAuthError
    ? 'La connexion externe n’a pas abouti ou a été annulée. Réessayez ou utilisez votre email professionnel.'
    : null;

  return <AuthClient mode="signup" initialEmail={initialEmail} initialAuthError={initialAuthError} />;
}
