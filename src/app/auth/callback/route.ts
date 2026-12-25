import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { ensureWorkspaceBootstrapped } from '@/lib/supabase/bootstrap';
import { fetchUserWorkspace } from '@/lib/supabase/workspace-resolver';
import { resolveSupabasePublicKey, resolveSupabasePublicUrl } from '@/lib/supabase/env';
import { getAppUrl } from '@/lib/app-url';
import {
  AUTH_ORIGIN_COOKIE,
  PENDING_PLAN_COOKIE,
  resolvePostAuthRedirect,
} from '@/lib/auth/post-auth-redirect';

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const oauthError = url.searchParams.get('error') || url.searchParams.get('error_code');
  const appUrl = getAppUrl(request);
  const isHttps =
    request.headers.get('x-forwarded-proto') === 'https' ||
    url.protocol === 'https:';

  if (oauthError) {
    console.error('[auth/callback] oauth error received:', oauthError);
    return NextResponse.redirect(new URL('/connexion?error=oauth_failed', appUrl));
  }

  if (!code) {
    return NextResponse.redirect(new URL('/connexion?error=oauth_failed', appUrl));
  }

  const supabaseUrl = resolveSupabasePublicUrl();
  const supabaseAnonKey = resolveSupabasePublicKey();
  if (!supabaseUrl || !supabaseAnonKey) {
    console.error('[auth/callback] missing Supabase public env vars');
    return NextResponse.redirect(new URL('/connexion?error=oauth_failed', appUrl));
  }

  const cookiesToApply: Array<{
    name: string;
    value: string;
    options?: Parameters<NextResponse['cookies']['set']>[2];
  }> = [];

  try {
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            request.cookies.set(name, value);
            cookiesToApply.push({
              name,
              value,
              options: {
                ...options,
                sameSite: options?.sameSite ?? 'lax',
                secure: options?.secure ?? isHttps,
              },
            });
          });
        },
      },
    });

    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data?.user) {
      console.error('[auth/callback] exchangeCodeForSession failed:', error?.message);
      return NextResponse.redirect(new URL('/connexion?error=oauth_failed', appUrl));
    }

    const user = data.user;
    const existingWs = await fetchUserWorkspace(supabase, user.id, {
      createIfMissing: false,
      userEmail: user.email,
    });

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

    const authOrigin = request.cookies.get(AUTH_ORIGIN_COOKIE)?.value ?? null;
    const rawPendingPlan = request.cookies.get(PENDING_PLAN_COOKIE)?.value ?? null;
    const effectivePendingPlan = authOrigin === 'login' ? null : rawPendingPlan;

    const rawNext = url.searchParams.get('next')?.trim() ?? '';
    const isSafeNext =
      rawNext.startsWith('/') &&
      !rawNext.startsWith('//') &&
      !rawNext.startsWith('/api/') &&
      !rawNext.includes('\\');

    const destination = isSafeNext
      ? rawNext
      : await resolvePostAuthRedirect(user.id, effectivePendingPlan, {
          supabase,
          userEmail: user.email,
        });

    const res = NextResponse.redirect(new URL(destination, appUrl));
    for (const c of cookiesToApply) {
      res.cookies.set(c.name, c.value, c.options);
    }
    res.cookies.delete(PENDING_PLAN_COOKIE);
    res.cookies.delete(AUTH_ORIGIN_COOKIE);
    res.cookies.delete('avelonn_demo');
    res.cookies.delete('avelonn_demo_email');
    res.cookies.delete('avelonn_demo_company');
    return res;
  } catch (err) {
    console.error('[auth/callback] unexpected exception:', err instanceof Error ? err.message : 'unknown');
    return NextResponse.redirect(new URL('/connexion?error=oauth_failed', appUrl));
  }
}
