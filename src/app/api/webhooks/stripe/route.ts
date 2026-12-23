import { NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { getStripeClient, getStripePriceId } from '@/lib/stripe';
import { normalizePlanTier } from '@/lib/plans';

export async function POST(request: Request) {
  const stripe = getStripeClient();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!stripe || !webhookSecret) {
    return NextResponse.json({ error: 'STRIPE_NOT_CONFIGURED' }, { status: 501 });
  }

  const signature = request.headers.get('stripe-signature');
  if (!signature) {
    return NextResponse.json({ error: 'MISSING_SIGNATURE' }, { status: 400 });
  }

  const rawBody = await request.text();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    console.error('[stripe/webhook] signature error', err instanceof Error ? err.message : 'invalid');
    return NextResponse.json({ error: 'INVALID_SIGNATURE' }, { status: 401 });
  }

  const admin = createSupabaseAdmin();

  const { data: existingEvent } = await admin
    .from('stripe_events')
    .select('event_id')
    .eq('event_id', event.id)
    .maybeSingle();

  if (existingEvent) {
    return NextResponse.json({ received: true, duplicate: true });
  }

  await admin.from('stripe_events').insert({
    event_id: event.id,
    type: event.type,
  });

  const inferPlanFromPriceId = (priceId: string | null): 'SOLO' | 'PRO' | null => {
    if (!priceId) return null;
    if (
      priceId === getStripePriceId('PRO', 'month') ||
      priceId === getStripePriceId('PRO', 'year')
    ) {
      return 'PRO';
    }
    if (
      priceId === getStripePriceId('SOLO', 'month') ||
      priceId === getStripePriceId('SOLO', 'year')
    ) {
      return 'SOLO';
    }
    return null;
  };

  const upsertSubscription = async (sub: Stripe.Subscription, fallbackWorkspaceId?: string) => {
    const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
    const priceId = sub.items.data[0]?.price?.id ?? null;
    const metaTier = sub.metadata?.plan_tier || sub.metadata?.plan_label;
    const inferred = metaTier ? normalizePlanTier(metaTier) : inferPlanFromPriceId(priceId);
    const planTier: 'TRIAL' | 'SOLO' | 'PRO' =
      sub.status === 'canceled'
        ? 'TRIAL'
        : inferred === 'PRO'
        ? 'PRO'
        : 'SOLO';

    const periodEndIso = sub.items.data[0]?.current_period_end
      ? new Date(sub.items.data[0].current_period_end * 1000).toISOString()
      : null;

    let workspaceId = sub.metadata?.workspace_id || fallbackWorkspaceId;
    if (!workspaceId && sub.metadata?.user_id) {
      const { data: wsByOwner } = await admin
        .from('workspaces')
        .select('id')
        .eq('owner_id', sub.metadata.user_id)
        .maybeSingle();
      workspaceId = wsByOwner?.id;
    }
    if (!workspaceId) {
      const { data: ws } = await admin
        .from('workspaces')
        .select('id')
        .eq('stripe_customer_id', customerId)
        .maybeSingle();
      workspaceId = ws?.id;
    }

    if (!workspaceId) return;

    await admin
      .from('workspaces')
      .update({
        plan_tier: planTier,
        stripe_customer_id: customerId,
        stripe_subscription_id: sub.id,
        stripe_price_id: priceId,
        stripe_subscription_status: sub.status,
        current_period_end: periodEndIso,
      })
      .eq('id', workspaceId);

    await admin.from('subscriptions').upsert(
      {
        workspace_id: workspaceId,
        stripe_customer_id: customerId,
        stripe_subscription_id: sub.id,
        stripe_price_id: priceId,
        plan_tier: planTier,
        status: sub.status,
        current_period_end: periodEndIso,
        cancel_at_period_end: sub.cancel_at_period_end,
      },
      { onConflict: 'stripe_subscription_id' }
    );
  };

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object as Stripe.Checkout.Session;
      const workspaceId = session.metadata?.workspace_id || session.client_reference_id || undefined;
      const customerId = typeof session.customer === 'string' ? session.customer : session.customer?.id;
      const subId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id;

      if (subId) {
        const sub = await stripe.subscriptions.retrieve(subId);
        await upsertSubscription(sub, workspaceId);
      } else if (workspaceId && customerId) {
        const tier = session.metadata?.plan_tier === 'PRO' ? 'PRO' : 'SOLO';
        await admin
          .from('workspaces')
          .update({
            plan_tier: tier,
            stripe_customer_id: customerId,
            stripe_subscription_status: 'active',
          })
          .eq('id', workspaceId);
      }
      if (workspaceId) {
        await Promise.all([
          admin.from('receivables').delete().eq('workspace_id', workspaceId).eq('is_sample', true),
          admin.from('contacts').delete().eq('workspace_id', workspaceId).eq('is_sample', true),
          admin.from('quick_documents').delete().eq('workspace_id', workspaceId).eq('is_sample', true),
          admin.from('meeting_notes').delete().eq('workspace_id', workspaceId).eq('is_sample', true),
          admin.from('scheduled_calls').delete().eq('workspace_id', workspaceId).eq('is_sample', true),
        ]);
      }
      break;
    }
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted': {
      const sub = event.data.object as Stripe.Subscription;
      await upsertSubscription(sub);
      break;
    }
    case 'invoice.payment_failed': {
      const invoice = event.data.object as Stripe.Invoice;
      const customerId = typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id;
      if (customerId) {
        await admin
          .from('workspaces')
          .update({ stripe_subscription_status: 'past_due' })
          .eq('stripe_customer_id', customerId);
      }
      break;
    }
    default:
      break;
  }

  return NextResponse.json({ ok: true });
}
