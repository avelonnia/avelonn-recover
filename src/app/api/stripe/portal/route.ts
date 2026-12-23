import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getStripeClient, getStripeCustomerPortalFallbackUrl } from '@/lib/stripe';
import { getAppUrl } from '@/lib/app-url';

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('stripe_customer_id')
    .eq('owner_id', user.id)
    .maybeSingle();

  const stripe = getStripeClient();
  const portalFallback = getStripeCustomerPortalFallbackUrl();

  if (!stripe) {
    if (portalFallback) {
      return NextResponse.json({ ok: true, url: portalFallback });
    }
    return NextResponse.json({ error: 'STRIPE_NOT_CONFIGURED' }, { status: 501 });
  }

  if (!workspace?.stripe_customer_id) {
    if (portalFallback) {
      return NextResponse.json({ ok: true, url: portalFallback });
    }
    return NextResponse.json({ error: 'NO_STRIPE_CUSTOMER' }, { status: 400 });
  }

  try {
    const session = await stripe.billingPortal.sessions.create({
      customer: workspace.stripe_customer_id,
      return_url: `${getAppUrl(request)}/settings`,
    });
    return NextResponse.json({ ok: true, url: session.url });
  } catch (err) {
    console.error('[stripe/portal] failed', err instanceof Error ? err.message : 'unknown');
    if (portalFallback) {
      return NextResponse.json({ ok: true, url: portalFallback });
    }
    return NextResponse.json({ error: 'STRIPE_PORTAL_ERROR' }, { status: 502 });
  }
}
