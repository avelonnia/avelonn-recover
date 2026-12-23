import { redirect } from 'next/navigation';
import { ConnexionClient } from '@/components/auth/ConnexionClient';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { resolveSupabasePublicKey, resolveSupabasePublicUrl } from '@/lib/supabase/env';
import { getWorkspaceRoutingState } from '@/lib/auth/post-auth-redirect';

export const dynamic = 'force-dynamic';

export default async function ConnexionPage({
  searchParams,
}: {
  searchParams: Promise<{
    email?: string;
    error?: string;
    auth_error?: string;
    switch?: string;
  }>;
}) {
  const params = await searchParams;
  const forceSwitch = params.switch === '1';
  let currentSessionEmail: string | null = null;

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const state = await getWorkspaceRoutingState(supabase, user);
        if (state.hasActiveSubscription && !forceSwitch) {
          redirect(state.onboardingCompleted ? '/dashboard' : '/onboarding');
        }
        currentSessionEmail = user.email ?? null;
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
    <ConnexionClient
      initialEmail={initialEmail}
      initialAuthError={initialAuthError}
      currentSessionEmail={currentSessionEmail}
      supabaseUrl={supabaseUrl}
      supabaseAnonKey={supabaseAnonKey}
    />
  );
}
