import 'server-only';
import Stripe from 'stripe';

let stripeInstance: Stripe | null = null;

function isConfiguredValue(val: string | undefined, prefixes?: string[]): boolean {
  const clean = val?.trim() ?? '';
  if (!clean || clean.includes('...') || clean.includes('placeholder') || clean.includes('COLLE_ICI')) {
    return false;
  }
  if (!prefixes || prefixes.length === 0) return true;
  return prefixes.some((p) => clean.startsWith(p));
}

export function isStripeConfigured(): boolean {
  return isConfiguredValue(process.env.STRIPE_SECRET_KEY, ['sk_', 'rk_']);
}

export function isAnnualStripeConfigured(): boolean {
  const standardYearly =
    process.env.STRIPE_PRICE_STANDARD_YEARLY || process.env.STRIPE_PRICE_SOLO_YEARLY;
  return (
    isConfiguredValue(standardYearly, ['price_']) &&
    isConfiguredValue(process.env.STRIPE_PRICE_PRO_YEARLY, ['price_'])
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
      ? process.env.STRIPE_PRICE_STANDARD_YEARLY || process.env.STRIPE_PRICE_SOLO_YEARLY
      : process.env.STRIPE_PRICE_STANDARD_MONTHLY || process.env.STRIPE_PRICE_SOLO_MONTHLY;

  return isConfiguredValue(raw, ['price_']) ? raw!.trim() : null;
}

export function getStripePaymentLink(plan: 'SOLO' | 'PRO'): string | null {
  const raw =
    plan === 'PRO'
      ? process.env.STRIPE_PAYMENT_LINK_PRO
      : process.env.STRIPE_PAYMENT_LINK_STANDARD || process.env.STRIPE_PAYMENT_LINK_SOLO;

  const clean = raw?.trim() ?? '';
  if (!clean || !clean.startsWith('https://buy.stripe.com/') || clean.includes('test_')) {
    return null;
  }
  return clean;
}

export function getStripeCustomerPortalFallbackUrl(): string | null {
  const raw = process.env.STRIPE_CUSTOMER_PORTAL_URL?.trim() ?? '';
  if (!raw || !raw.startsWith('https://billing.stripe.com/p/login/') || raw.includes('/test_')) {
    return null;
  }
  return raw;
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
