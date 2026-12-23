import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createStripeCheckoutForUser } from '@/lib/stripe-checkout';

const checkoutSchema = z.object({
  plan: z.enum(['solo', 'standard', 'pro', 'SOLO', 'STANDARD', 'PRO']).default('SOLO'),
  interval: z.enum(['month', 'year']).default('month'),
});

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
  const rawInterval = parsed.success ? parsed.data.interval : 'month';

  const result = await createStripeCheckoutForUser({
    request,
    supabase,
    user,
    rawPlan,
    rawInterval,
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, message: result.message },
      { status: result.status }
    );
  }

  return NextResponse.json({ ok: true, url: result.url });
}
