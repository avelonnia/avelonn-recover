import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';

const checkoutSchema = z.object({
  plan: z.enum(['SOLO', 'PRO']).default('SOLO'),
  interval: z.enum(['month', 'year']).default('month'),
  withTrial: z.boolean().default(true),
});

export async function POST(request: Request) {
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  if (!stripeKey) {
    return NextResponse.json({ error: 'STRIPE_NOT_CONFIGURED' }, { status: 501 });
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const parsed = checkoutSchema.safeParse(body);
  const plan = parsed.success ? parsed.data.plan : 'SOLO';
  const interval = parsed.success ? parsed.data.interval : 'month';
  const withTrial = parsed.success ? parsed.data.withTrial : true;

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('id, stripe_customer_id, reply_to_email, plan_tier')
    .eq('owner_id', user.id)
    .single();
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  // Monthly: Solo 29 €, Pro 79 € | Annual (-20%): Solo 276 €/yr (23 €/mo), Pro 756 €/yr (63 €/mo)
  const unitAmount =
    interval === 'year'
      ? plan === 'PRO'
        ? '75600'
        : '27600'
      : plan === 'PRO'
      ? '7900'
      : '2900';

  const params = new URLSearchParams({
    mode: 'subscription',
    success_url: `${appUrl}/settings?billing=success&plan=${plan}`,
    cancel_url: `${appUrl}/checkout?plan=${plan}&canceled=1`,
    'line_items[0][price_data][currency]': 'eur',
    'line_items[0][price_data][unit_amount]': unitAmount,
    'line_items[0][price_data][recurring][interval]': interval,
    'line_items[0][price_data][product_data][name]': `Avelonn Recover ${plan} (${interval === 'year' ? 'Annuel -20 %' : 'Mensuel'})`,
    'line_items[0][quantity]': '1',
    allow_promotion_codes: 'true',
    billing_address_collection: 'auto',
    client_reference_id: workspace.id,
    'metadata[workspace_id]': workspace.id,
    'metadata[plan_tier]': plan,
  });

  if (withTrial && workspace.plan_tier === 'TRIAL' && !workspace.stripe_customer_id) {
    params.set('subscription_data[trial_period_days]', '14');
  }

  if (workspace.stripe_customer_id) {
    params.set('customer', workspace.stripe_customer_id);
  } else {
    params.set('customer_email', user.email || workspace.reply_to_email);
  }

  const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${stripeKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
  });

  if (!res.ok) {
    return NextResponse.json({ error: 'STRIPE_CHECKOUT_ERROR' }, { status: 502 });
  }
  const session = (await res.json()) as { url?: string };
  return NextResponse.json({ ok: true, url: session.url });
}
