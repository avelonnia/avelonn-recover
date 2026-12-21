import 'server-only';
import Stripe from 'stripe';

let stripeInstance: Stripe | null = null;

function isConfiguredValue(val: string | undefined, prefix?: string): boolean {
  const clean = val?.trim() ?? '';
  if (!clean || clean.includes('...') || clean.includes('placeholder')) return false;
  return prefix ? clean.startsWith(prefix) : true;
}

export function isStripeConfigured(): boolean {
  return isConfiguredValue(process.env.STRIPE_SECRET_KEY, 'sk_');
}

export function isAnnualStripeConfigured(): boolean {
  return (
    isConfiguredValue(process.env.STRIPE_PRICE_SOLO_YEARLY, 'price_') &&
    isConfiguredValue(process.env.STRIPE_PRICE_PRO_YEARLY, 'price_')
  );
}

export function getStripePriceId(
  plan: 'SOLO' | 'PRO',
  interval: 'month' | 'year'
): string | null {
  const raw =
    plan === 'PRO'
      ? interval === 'year'
        ? process.env.STRIPE_PRICE_PRO_YEARLY
        : process.env.STRIPE_PRICE_PRO_MONTHLY
      : interval === 'year'
      ? process.env.STRIPE_PRICE_SOLO_YEARLY
      : process.env.STRIPE_PRICE_SOLO_MONTHLY;

  return isConfiguredValue(raw, 'price_') ? raw!.trim() : null;
}

export function getStripeClient(): Stripe | null {
  if (!isStripeConfigured()) return null;
  if (!stripeInstance) {
    stripeInstance = new Stripe(process.env.STRIPE_SECRET_KEY!.trim(), {
      typescript: true,
    });
  }
  return stripeInstance;
}
