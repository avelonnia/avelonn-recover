import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAppUrl } from '@/lib/app-url';
import { isTrialExpired, type PlanTier } from '@/config/plans';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const oauthError = url.searchParams.get('error');
  const nextPath = url.searchParams.get('next');
  const safeNext = nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/dashboard';
  const appUrl = getAppUrl();

  if (oauthError) {
    console.error('[auth/callback] oauth error received');
    return NextResponse.redirect(new URL('/login?error=oauth_failed', appUrl));
  }

  if (!code) {
    return NextResponse.redirect(new URL(safeNext, appUrl));
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data?.user) {
      console.error('[auth/callback] exchangeCodeForSession failed');
      return NextResponse.redirect(new URL('/login?error=oauth_failed', appUrl));
    }

    const user = data.user;
    const { data: existingWs } = await supabase
      .from('workspaces')
      .select('id, plan_tier, stripe_subscription_status, trial_started_at, trial_ends_at')
      .eq('owner_id', user.id)
      .maybeSingle();

    const provider = String(user.app_metadata?.provider ?? '');
    if (!existingWs && (provider === 'google' || provider === 'azure')) {
      const metaName =
        (user.user_metadata?.company_name as string | undefined) ||
        (user.user_metadata?.full_name as string | undefined) ||
        (user.email ? user.email.split('@')[0] : 'Mon entreprise');

      const { data: wsId, error: bootErr } = await supabase.rpc('bootstrap_workspace', {
        p_company_name: metaName.slice(0, 120),
        p_country_code: 'FR',
        p_default_locale: 'fr',
        p_currency: 'EUR',
        p_reply_to_email: user.email || 'contact@entreprise.fr',
        p_timezone: 'Europe/Paris',
      });

      if (!bootErr && wsId) {
        if (user.email) {
          try {
            const { createSupabaseAdmin } = await import('@/lib/supabase/admin');
            const admin = createSupabaseAdmin();
            await admin
              .from('demo_leads')
              .update({ converted_user_id: user.id })
              .ilike('email', user.email)
              .is('converted_user_id', null);
          } catch {
            // Non-blocking conversion tracking
          }
        }

        const { data: createdWs } = await supabase
          .from('workspaces')
          .select('plan_tier, stripe_subscription_status, trial_started_at, trial_ends_at')
          .eq('id', wsId)
          .maybeSingle();

        if (
          createdWs &&
          isTrialExpired({
            plan_tier: (createdWs.plan_tier as PlanTier) ?? 'TRIAL',
            stripe_subscription_status: createdWs.stripe_subscription_status,
            trial_started_at: createdWs.trial_started_at,
            trial_ends_at: createdWs.trial_ends_at,
          })
        ) {
          return NextResponse.redirect(new URL('/pricing', appUrl));
        }
        return NextResponse.redirect(new URL('/dashboard', appUrl));
      }
    }

    if (
      existingWs &&
      isTrialExpired({
        plan_tier: (existingWs.plan_tier as PlanTier) ?? 'TRIAL',
        stripe_subscription_status: existingWs.stripe_subscription_status,
        trial_started_at: existingWs.trial_started_at,
        trial_ends_at: existingWs.trial_ends_at,
      }) &&
      safeNext === '/dashboard'
    ) {
      return NextResponse.redirect(new URL('/dashboard', appUrl));
    }
  } catch {
    console.error('[auth/callback] unexpected exception');
    return NextResponse.redirect(new URL('/login?error=oauth_failed', appUrl));
  }

  const res = NextResponse.redirect(new URL(safeNext, appUrl));
  res.cookies.delete('avelonn_demo');
  res.cookies.delete('avelonn_demo_email');
  res.cookies.delete('avelonn_demo_company');
  return res;
}
