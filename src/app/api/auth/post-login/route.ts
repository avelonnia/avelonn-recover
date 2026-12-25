import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { ensureWorkspaceBootstrapped } from '@/lib/supabase/bootstrap';
import {
  AUTH_ORIGIN_COOKIE,
  PENDING_PLAN_COOKIE,
  resolvePostAuthRedirect,
} from '@/lib/auth/post-auth-redirect';

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  }

  let body: { pendingPlan?: string | null; clearPendingPlan?: boolean; origin?: 'login' | 'signup' } = {};
  try {
    body = (await request.json()) as {
      pendingPlan?: string | null;
      clearPendingPlan?: boolean;
      origin?: 'login' | 'signup';
    };
  } catch {
    body = {};
  }

  const cookieStore = await cookies();
  const cookiePending = cookieStore.get(PENDING_PLAN_COOKIE)?.value ?? null;
  const cookieOrigin = cookieStore.get(AUTH_ORIGIN_COOKIE)?.value ?? null;
  const isLoginOrigin =
    body.origin === 'login' || body.clearPendingPlan === true || cookieOrigin === 'login';
  const effectivePendingPlan = isLoginOrigin
    ? null
    : body.pendingPlan || cookiePending;

  const { fetchUserWorkspace } = await import('@/lib/supabase/workspace-resolver');
  const existingWs = await fetchUserWorkspace(supabase, user.id, {
    createIfMissing: false,
    userEmail: user.email,
  });

  if (!existingWs) {
    const metaName =
      (user.user_metadata?.company_name as string | undefined) ||
      (user.user_metadata?.full_name as string | undefined) ||
      (user.email ? user.email.split('@')[0] : 'Mon entreprise');

    await ensureWorkspaceBootstrapped({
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
  }

  const redirectTo = await resolvePostAuthRedirect(user.id, effectivePendingPlan, {
    supabase,
    userEmail: user.email,
  });

  const res = NextResponse.json({ ok: true, redirectTo });
  res.cookies.delete(PENDING_PLAN_COOKIE);
  res.cookies.delete(AUTH_ORIGIN_COOKIE);
  res.cookies.delete('avelonn_demo');
  res.cookies.delete('avelonn_demo_email');
  res.cookies.delete('avelonn_demo_company');
  return res;
}
