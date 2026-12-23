import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { ensureWorkspaceBootstrapped } from '@/lib/supabase/bootstrap';
import { getAppUrl } from '@/lib/app-url';
import {
  AUTH_ORIGIN_COOKIE,
  PENDING_PLAN_COOKIE,
  resolvePostAuthRedirect,
} from '@/lib/auth/post-auth-redirect';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const oauthError = url.searchParams.get('error') || url.searchParams.get('error_code');
  const appUrl = getAppUrl(request);

  if (oauthError) {
    console.error('[auth/callback] oauth error received:', oauthError);
    return NextResponse.redirect(new URL('/connexion?error=oauth_failed', appUrl));
  }

  if (!code) {
    return NextResponse.redirect(new URL('/connexion?error=oauth_failed', appUrl));
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data?.user) {
      console.error('[auth/callback] exchangeCodeForSession failed:', error?.message);
      return NextResponse.redirect(new URL('/connexion?error=oauth_failed', appUrl));
    }

    const user = data.user;
    const { data: existingWs } = await supabase
      .from('workspaces')
      .select('id')
      .eq('owner_id', user.id)
      .maybeSingle();

    if (!existingWs) {
      const metaName =
        (user.user_metadata?.company_name as string | undefined) ||
        (user.user_metadata?.full_name as string | undefined) ||
        (user.email ? user.email.split('@')[0] : 'Mon entreprise');

      const wsId = await ensureWorkspaceBootstrapped({
        userId: user.id,
        userEmail: user.email,
        companyName: metaName.slice(0, 120),
        countryCode: 'FR',
        defaultLocale: 'fr',
        currency: 'EUR',
        replyToEmail: user.email || 'contact@entreprise.fr',
        timezone: 'Europe/Paris',
        client: supabase,
        markOnboardingCompleted: false,
      });

      if (wsId && user.email) {
        try {
          const { createSupabaseAdmin, isSupabaseAdminConfigured } = await import('@/lib/supabase/admin');
          if (isSupabaseAdminConfigured()) {
            const admin = createSupabaseAdmin();
            await admin
              .from('demo_leads')
              .update({ converted_user_id: user.id })
              .ilike('email', user.email)
              .is('converted_user_id', null);
          }
        } catch {
          // Non-blocking conversion tracking
        }
      }
    }

    const cookieStore = await cookies();
    const authOrigin = cookieStore.get(AUTH_ORIGIN_COOKIE)?.value ?? null;
    const rawPendingPlan = cookieStore.get(PENDING_PLAN_COOKIE)?.value ?? null;
    const effectivePendingPlan = authOrigin === 'login' ? null : rawPendingPlan;

    const destination = await resolvePostAuthRedirect(user.id, effectivePendingPlan, {
      supabase,
      userEmail: user.email,
    });

    const res = NextResponse.redirect(new URL(destination, appUrl));
    res.cookies.delete(PENDING_PLAN_COOKIE);
    res.cookies.delete(AUTH_ORIGIN_COOKIE);
    res.cookies.delete('avelonn_demo');
    res.cookies.delete('avelonn_demo_email');
    res.cookies.delete('avelonn_demo_company');
    return res;
  } catch {
    console.error('[auth/callback] unexpected exception');
    return NextResponse.redirect(new URL('/connexion?error=oauth_failed', appUrl));
  }
}
