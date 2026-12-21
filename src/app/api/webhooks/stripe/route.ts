import { NextResponse } from 'next/server';
import { createHmac } from 'node:crypto';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { timingSafeEqualStr } from '@/lib/security/tokens';

function verifyStripeSignature(rawBody: string, header: string | null, secret: string): boolean {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(',').map((kv) => kv.split('=')));
  const ts = parts.t;
  const v1 = parts.v1;
  if (!ts || !v1) return false;
  const age = Math.abs(Math.floor(Date.now() / 1000) - Number(ts));
  if (!Number.isFinite(age) || age > 300) return false;
  const expected = createHmac('sha256', secret).update(`${ts}.${rawBody}`).digest('hex');
  return timingSafeEqualStr(v1, expected);
}

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: 'STRIPE_NOT_CONFIGURED' }, { status: 501 });

  const rawBody = await request.text();
  const valid = verifyStripeSignature(rawBody, request.headers.get('stripe-signature'), secret);
  if (!valid) return NextResponse.json({ error: 'INVALID_SIGNATURE' }, { status: 401 });

  const event = JSON.parse(rawBody) as {
    type?: string;
    data?: {
      object?: {
        customer?: string;
        status?: string;
        metadata?: { workspace_id?: string; plan_tier?: string };
      };
    };
  };

  const obj = event.data?.object;
  if (!obj) return NextResponse.json({ ok: true });

  const admin = createSupabaseAdmin();

  if (event.type === 'checkout.session.completed' && obj.metadata?.workspace_id) {
    const tier = obj.metadata.plan_tier === 'PRO' ? 'PRO' : 'SOLO';
    await admin
      .from('workspaces')
      .update({
        plan_tier: tier,
        stripe_customer_id: obj.customer ?? null,
        stripe_subscription_status: 'active',
      })
      .eq('id', obj.metadata.workspace_id);
  } else if (
    (event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.deleted') &&
    obj.customer
  ) {
    await admin
      .from('workspaces')
      .update({
        stripe_subscription_status: obj.status ?? 'canceled',
        plan_tier: obj.status === 'canceled' ? 'TRIAL' : undefined,
      })
      .eq('stripe_customer_id', obj.customer);
  }

  return NextResponse.json({ ok: true });
}
