import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function POST() {
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  if (!stripeKey) {
    return NextResponse.json({ error: 'STRIPE_NOT_CONFIGURED' }, { status: 501 });
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('stripe_customer_id')
    .eq('owner_id', user.id)
    .single();

  if (!workspace?.stripe_customer_id) {
    return NextResponse.json({ error: 'NO_STRIPE_CUSTOMER' }, { status: 400 });
  }

  const params = new URLSearchParams({
    customer: workspace.stripe_customer_id,
    return_url: `${appUrl}/settings`,
  });

  const res = await fetch('https://api.stripe.com/v1/billing_portal/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${stripeKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
  });

  if (!res.ok) {
    return NextResponse.json({ error: 'STRIPE_PORTAL_ERROR' }, { status: 502 });
  }
  const session = (await res.json()) as { url?: string };
  return NextResponse.json({ ok: true, url: session.url });
}
