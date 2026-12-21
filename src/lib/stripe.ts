import 'server-only';
import Stripe from 'stripe';

let stripeInstance: Stripe | null = null;

export function isStripeConfigured(): boolean {
  const key = process.env.STRIPE_SECRET_KEY?.trim() ?? '';
  return Boolean(key && key.startsWith('sk_') && !key.startsWith('sk_...'));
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
