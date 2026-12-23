import { redirect } from 'next/navigation';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; interval?: string }>;
}) {
  const params = await searchParams;
  const rawPlan = (params.plan ?? 'pro').toLowerCase();
  const planSlug = rawPlan === 'solo' || rawPlan === 'standard' ? 'standard' : 'pro';
  const intervalQuery = params.interval === 'year' ? '&interval=year' : '';

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        redirect(`/checkout/start?plan=${planSlug}${intervalQuery}`);
      }
    } catch (err) {
      if (
        err &&
        typeof err === 'object' &&
        'digest' in err &&
        String((err as { digest?: string }).digest).startsWith('NEXT_REDIRECT')
      ) {
        throw err;
      }
    }
  }

  redirect(`/inscription?plan=${planSlug}${intervalQuery}`);
}
