import { LandingPage } from '@/components/marketing/LandingPage';
import { isAnnualStripeConfigured } from '@/lib/stripe';

export const dynamic = 'force-dynamic';

export default function HomePage() {
  return <LandingPage annualEnabled={isAnnualStripeConfigured()} />;
}
