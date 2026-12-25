import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import type Stripe from 'stripe';
import { isSupabaseConfigured } from '@/lib/supabase/server';
import { createSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabase/admin';
import { ensureWorkspaceBootstrapped } from '@/lib/supabase/bootstrap';
import { fetchUserWorkspace } from '@/lib/supabase/workspace-resolver';
import { resolveSupabasePublicKey, resolveSupabasePublicUrl } from '@/lib/supabase/env';
import { getStripeClient } from '@/lib/stripe';
import { getAppUrl } from '@/lib/app-url';
import { normalizePlanTier } from '@/lib/plans';
import {
  PENDING_PLAN_COOKIE,
  resolvePostAuthRedirect,
} from '@/lib/auth/post-auth-redirect';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const sessionId = url.searchParams.get('session_id')?.trim() || '';
  const appUrl = getAppUrl(request);
  const isHttps =
    request.headers.get('x-forwarded-proto') === 'https' ||
    url.protocol === 'https:';

  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(new URL('/connexion', appUrl));
  }

  const cookiesToApply: Array<{
    name: string;
    value: string;
    options?: Parameters<NextResponse['cookies']['set']>[2];
  }> = [];

  const supabase = createServerClient(
    resolveSupabasePublicUrl(),
    resolveSupabasePublicKey(),
    {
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
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(new URL('/connexion', appUrl));
  }

  const existingWs = await fetchUserWorkspace(supabase, user.id, {
    createIfMissing: false,
    userEmail: user.email,
  });

  const existingOnboardingCompleted = Boolean(existingWs?.onboarding_completed);

  const wsId =
    existingWs?.id ??
    (await ensureWorkspaceBootstrapped({
      userId: user.id,
      userEmail: user.email,
      companyName:
        (user.user_metadata?.company_name as string | undefined) ||
        (user.user_metadata?.full_name as string | undefined) ||
        user.email?.split('@')[0] ||
        'Mon Entreprise',
      replyToEmail: user.email ?? 'contact@entreprise.fr',
      markOnboardingCompleted: existingOnboardingCompleted,
      client: supabase,
    }));

  const stripe = sessionId.startsWith('cs_') ? getStripeClient() : null;
  if (wsId && stripe) {
    try {
      const session = await stripe.checkout.sessions.retrieve(sessionId, {
        expand: ['subscription'],
      });
      const matchesOwner =
        session.metadata?.user_id === user.id ||
        session.metadata?.workspace_id === wsId ||
        session.client_reference_id === wsId ||
        session.client_reference_id === user.id ||
        Boolean(
          session.customer_details?.email &&
            user.email &&
            session.customer_details.email.toLowerCase() === user.email.toLowerCase()
        );

      const isPaidOrTrial =
        session.status === 'complete' ||
        session.payment_status === 'paid' ||
        session.payment_status === 'no_payment_required';

      if (matchesOwner && isPaidOrTrial) {
        const subObj =
          session.subscription && typeof session.subscription === 'object'
            ? (session.subscription as Stripe.Subscription)
            : null;
        const subId =
          typeof session.subscription === 'string'
            ? session.subscription
            : subObj?.id ?? null;
        const customerId =
          typeof session.customer === 'string'
            ? session.customer
            : session.customer?.id ?? null;
        const priceId = subObj?.items.data[0]?.price?.id ?? null;
        const unitAmount = subObj?.items.data[0]?.price?.unit_amount ?? 0;
        const rawTier =
          session.metadata?.plan_tier ||
          session.metadata?.plan_label ||
          subObj?.metadata?.plan_tier ||
          subObj?.metadata?.plan_label;
        const normalized = rawTier ? normalizePlanTier(rawTier) : null;
        const planTier: 'SOLO' | 'PRO' =
          normalized === 'PRO'
            ? 'PRO'
            : normalized === 'SOLO'
            ? 'SOLO'
            : unitAmount >= 9000
            ? 'PRO'
            : 'SOLO';

        const subStatus =
          subObj?.status === 'trialing' || subObj?.status === 'active'
            ? subObj.status
            : 'active';

        const periodEndIso = subObj?.items.data[0]?.current_period_end
          ? new Date(subObj.items.data[0].current_period_end * 1000).toISOString()
          : null;

        const writer = isSupabaseAdminConfigured() ? createSupabaseAdmin() : supabase;
        const { error: wsUpdErr } = await writer
          .from('workspaces')
          .update({
            plan_tier: planTier,
            stripe_customer_id: customerId,
            stripe_subscription_id: subId,
            stripe_price_id: priceId,
            stripe_subscription_status: subStatus,
            current_period_end: periodEndIso,
          })
          .eq('id', wsId);

        if (wsUpdErr) {
          console.warn(
            '[stripe/confirm] full workspace update failed, retrying v1 columns:',
            wsUpdErr.message
          );
          await writer
            .from('workspaces')
            .update({
              plan_tier: planTier,
              stripe_customer_id: customerId,
              stripe_subscription_status: subStatus,
            })
            .eq('id', wsId);
        }

        if (isSupabaseAdminConfigured() && customerId && subId) {
          const admin = createSupabaseAdmin();
          await Promise.all([
            admin.from('subscriptions').upsert(
              {
                workspace_id: wsId,
                stripe_customer_id: customerId,
                stripe_subscription_id: subId,
                stripe_price_id: priceId,
                plan_tier: planTier,
                status: subStatus,
                current_period_end: periodEndIso,
                cancel_at_period_end: Boolean(subObj?.cancel_at_period_end),
              },
              { onConflict: 'stripe_subscription_id' }
            ),
            admin.from('receivables').delete().eq('workspace_id', wsId).eq('is_sample', true),
            admin.from('contacts').delete().eq('workspace_id', wsId).eq('is_sample', true),
            admin.from('quick_documents').delete().eq('workspace_id', wsId).eq('is_sample', true),
            admin.from('meeting_notes').delete().eq('workspace_id', wsId).eq('is_sample', true),
            admin.from('scheduled_calls').delete().eq('workspace_id', wsId).eq('is_sample', true),
          ]).catch(() => undefined);
        }
      }
    } catch (err) {
      console.error(
        '[stripe/confirm] session retrieval failed:',
        err instanceof Error ? err.message : 'unknown'
      );
    }
  }

  const destination = await resolvePostAuthRedirect(user.id, null, {
    supabase,
    userEmail: user.email,
  });

  const res = NextResponse.redirect(new URL(destination, appUrl));
  for (const c of cookiesToApply) {
    res.cookies.set(c.name, c.value, c.options);
  }
  res.cookies.delete(PENDING_PLAN_COOKIE);
  res.cookies.delete('avelonn_demo');
  res.cookies.delete('avelonn_demo_email');
  res.cookies.delete('avelonn_demo_company');
  return res;
}
