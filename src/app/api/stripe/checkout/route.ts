import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { ensureWorkspaceBootstrapped } from '@/lib/supabase/bootstrap';
import {
  getStripeClient,
  getStripePaymentLink,
  getStripePriceId,
  isAnnualStripeConfigured,
} from '@/lib/stripe';
import { getAppUrl } from '@/lib/app-url';
import { normalizePlanTier, PLAN_LIMITS, TRIAL_DURATION_DAYS } from '@/lib/plans';

const checkoutSchema = z.object({
  plan: z.enum(['solo', 'standard', 'pro', 'SOLO', 'STANDARD', 'PRO']).default('SOLO'),
  interval: z.enum(['month', 'year']).default('month'),
});

function classifyStripeError(err: unknown): string {
  const msg = err instanceof Error ? err.message : '';
  const lower = msg.toLowerCase();
  if (lower.includes('permission') || lower.includes('rak_') || lower.includes('restricted')) {
    return 'Clé Stripe restreinte : activez les droits Checkout Sessions (Write), Customers (Write) et Prices (Read).';
  }
  if (lower.includes('invalid api key') || lower.includes('expired api key')) {
    return 'Clé Stripe invalide ou expirée dans la configuration serveur.';
  }
  if (lower.includes('no such price') || lower.includes('no such product')) {
    return 'Identifiant de tarif Stripe introuvable (vérifiez Live vs Test).';
  }
  return 'Le paiement en ligne est momentanément indisponible. Réessayez dans un instant.';
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const parsed = checkoutSchema.safeParse(body);
  const rawPlan = parsed.success ? parsed.data.plan : 'SOLO';
  const normalized = normalizePlanTier(rawPlan);
  const plan: 'SOLO' | 'PRO' = normalized === 'PRO' ? 'PRO' : 'SOLO';
  const requestedInterval = parsed.success ? parsed.data.interval : 'month';
  const interval: 'month' | 'year' =
    requestedInterval === 'year' && isAnnualStripeConfigured() ? 'year' : 'month';

  const { data: existingWs } = await supabase
    .from('workspaces')
    .select('id, stripe_customer_id, reply_to_email, plan_tier')
    .eq('owner_id', user.id)
    .maybeSingle();

  let workspace = existingWs;
  if (!workspace) {
    const wsId = await ensureWorkspaceBootstrapped({
      userId: user.id,
      userEmail: user.email,
      companyName: (user.email?.split('@')[0] || 'Mon Entreprise').slice(0, 80),
      replyToEmail: user.email || 'contact@entreprise.fr',
      client: supabase,
      markOnboardingCompleted: false,
    });
    if (wsId) {
      const { data: fetched } = await supabase
        .from('workspaces')
        .select('id, stripe_customer_id, reply_to_email, plan_tier')
        .eq('id', wsId)
        .maybeSingle();
      workspace = fetched;
    }
  }

  let eligibleForTrial = !workspace || workspace.plan_tier === 'TRIAL';
  if (workspace?.id) {
    try {
      const { data: trialRow } = await supabase
        .from('workspaces')
        .select('trial_used_at')
        .eq('id', workspace.id)
        .maybeSingle();
      if (trialRow?.trial_used_at) {
        eligibleForTrial = false;
      }
    } catch {
      // Column trial_used_at may not exist yet in older schema
    }
  }

  const workspaceIdForStripe = workspace?.id ?? user.id;

  const stripe = getStripeClient();
  if (!stripe) {
    const paymentLink = getStripePaymentLink(plan);
    if (paymentLink) {
      const linkUrl = new URL(paymentLink);
      linkUrl.searchParams.set('client_reference_id', workspaceIdForStripe);
      const email = user.email || workspace?.reply_to_email;
      if (email) linkUrl.searchParams.set('prefilled_email', email);
      return NextResponse.json({ ok: true, url: linkUrl.toString() });
    }
    return NextResponse.json({ error: 'STRIPE_NOT_CONFIGURED' }, { status: 501 });
  }

  const planDef = PLAN_LIMITS[plan];
  const configuredPriceId = getStripePriceId(plan, interval);
  const unitAmount =
    interval === 'year' ? planDef.annualTotalHtEur * 100 : planDef.monthlyHtEur * 100;

  const appUrl = getAppUrl();

  const buildSessionParams = (usePriceData: boolean, ignoreCustomerId: boolean) => ({
    mode: 'subscription' as const,
    success_url: `${appUrl}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${appUrl}/pricing`,
    billing_address_collection: 'auto' as const,
    allow_promotion_codes: false,
    payment_method_collection: 'always' as const,
    client_reference_id: workspaceIdForStripe,
    customer: !ignoreCustomerId && workspace?.stripe_customer_id ? workspace.stripe_customer_id : undefined,
    customer_email:
      !ignoreCustomerId && workspace?.stripe_customer_id
        ? undefined
        : user.email || workspace?.reply_to_email || undefined,
    metadata: {
      workspace_id: workspace?.id ?? '',
      user_id: user.id,
      plan_tier: plan,
      plan_label: plan === 'PRO' ? 'pro' : 'standard',
    },
    subscription_data: {
      ...(eligibleForTrial ? { trial_period_days: TRIAL_DURATION_DAYS } : {}),
      metadata: {
        workspace_id: workspace?.id ?? '',
        user_id: user.id,
        plan_tier: plan,
        plan_label: plan === 'PRO' ? 'pro' : 'standard',
      },
    },
    line_items: [
      !usePriceData && configuredPriceId
        ? { price: configuredPriceId, quantity: 1 }
        : {
            quantity: 1,
            price_data: {
              currency: 'eur',
              unit_amount: unitAmount,
              recurring: { interval },
              product_data: {
                name: `Avelonn Recover ${planDef.name} (${
                  interval === 'year' ? 'Annuel · 2 mois offerts' : 'Mensuel'
                })`,
              },
            },
          },
    ],
  });

  try {
    const session = await stripe.checkout.sessions.create(buildSessionParams(false, false));
    return NextResponse.json({ ok: true, url: session.url });
  } catch (firstErr) {
    console.warn(
      '[stripe/checkout] primary create failed, retrying with inline price_data:',
      firstErr instanceof Error ? firstErr.message : 'unknown'
    );
    try {
      const fallbackSession = await stripe.checkout.sessions.create(buildSessionParams(true, true));
      return NextResponse.json({ ok: true, url: fallbackSession.url });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'unknown';
      console.error('[stripe/checkout] failed:', msg);
      const paymentLink = getStripePaymentLink(plan);
      if (paymentLink) {
        const linkUrl = new URL(paymentLink);
        linkUrl.searchParams.set('client_reference_id', workspaceIdForStripe);
        const email = user.email || workspace?.reply_to_email;
        if (email) linkUrl.searchParams.set('prefilled_email', email);
        return NextResponse.json({ ok: true, url: linkUrl.toString() });
      }
      return NextResponse.json(
        { error: 'STRIPE_CHECKOUT_ERROR', message: classifyStripeError(err) },
        { status: 502 }
      );
    }
  }
}
