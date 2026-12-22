import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import {
  getStripeClient,
  getStripePriceId,
  isAnnualStripeConfigured,
} from '@/lib/stripe';
import { getAppUrl } from '@/lib/app-url';
import { PLAN_LIMITS } from '@/lib/plans';

const checkoutSchema = z.object({
  plan: z.enum(['solo', 'pro', 'SOLO', 'PRO']).default('SOLO'),
  interval: z.enum(['month', 'year']).default('month'),
});

export async function POST(request: Request) {
  const stripe = getStripeClient();
  if (!stripe) {
    return NextResponse.json({ error: 'STRIPE_NOT_CONFIGURED' }, { status: 501 });
  }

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
  const rawPlan = parsed.success ? parsed.data.plan.toUpperCase() : 'SOLO';
  const plan: 'SOLO' | 'PRO' = rawPlan === 'PRO' ? 'PRO' : 'SOLO';
  const requestedInterval = parsed.success ? parsed.data.interval : 'month';
  const interval: 'month' | 'year' =
    requestedInterval === 'year' && isAnnualStripeConfigured() ? 'year' : 'month';

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('id, stripe_customer_id, reply_to_email, plan_tier')
    .eq('owner_id', user.id)
    .single();
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const planDef = PLAN_LIMITS[plan];
  const configuredPriceId = getStripePriceId(plan, interval);
  const unitAmount =
    interval === 'year' ? planDef.annualTotalHtEur * 100 : planDef.monthlyHtEur * 100;

  const appUrl = getAppUrl();

  try {
    // Immediate SaaS subscription billing: never add trial_period_days on top of free trial
    const session = await stripe.checkout.sessions.create({
      ui_mode: 'hosted_page',
      mode: 'subscription',
      success_url: `${appUrl}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/pricing`,
      billing_address_collection: 'auto',
      phone_number_collection: { enabled: false },
      automatic_tax: { enabled: false },
      allow_promotion_codes: false,
      payment_method_collection: 'always',
      submit_type: 'auto',
      consent_collection: { promotions: 'auto' },
      integration_identifier: 'hosted_web_0001',
      origin_context: 'web',
      client_reference_id: workspace.id,
      customer: workspace.stripe_customer_id || undefined,
      customer_email: workspace.stripe_customer_id
        ? undefined
        : user.email || workspace.reply_to_email,
      metadata: {
        workspace_id: workspace.id,
        plan_tier: plan,
      },
      subscription_data: {
        metadata: {
          workspace_id: workspace.id,
          plan_tier: plan,
        },
      },
      line_items: [
        configuredPriceId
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

    return NextResponse.json({ ok: true, url: session.url });
  } catch (err) {
    console.error('[stripe/checkout] failed', err instanceof Error ? err.message : 'unknown');
    return NextResponse.json({ error: 'STRIPE_CHECKOUT_ERROR' }, { status: 502 });
  }
}
