import { redirect } from 'next/navigation';
import { AuthClient } from '@/components/auth/AuthClient';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { resolveSupabasePublicKey, resolveSupabasePublicUrl } from '@/lib/supabase/env';
import { resolvePostAuthRedirect } from '@/lib/auth/post-auth-redirect';

export const dynamic = 'force-dynamic';

export default async function ConnexionPage({
  searchParams,
}: {
  searchParams: Promise<{
    email?: string;
    error?: string;
    auth_error?: string;
  }>;
}) {
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const dest = await resolvePostAuthRedirect(user.id, null, {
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

  const params = await searchParams;
  const initialEmail = params.email || '';
  const hasOAuthError =
    params.error === 'oauth_failed' ||
    params.auth_error === 'oauth' ||
    Boolean(params.error);
  const initialAuthError = hasOAuthError
    ? params.error === 'session_expired'
      ? 'Votre session a expiré. Connectez-vous à nouveau pour continuer.'
      : 'La connexion externe n’a pas abouti ou a été annulée. Réessayez ou utilisez votre email.'
    : null;

  const supabaseUrl = resolveSupabasePublicUrl();
  const supabaseAnonKey = resolveSupabasePublicKey();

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
