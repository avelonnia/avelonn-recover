import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function PricingRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; checkout?: string; error?: string }>;
}) {
  const params = await searchParams;
  const qs = new URLSearchParams();
  if (params.notice) qs.set('notice', params.notice);
  if (params.checkout) qs.set('checkout', params.checkout);
  if (params.error) qs.set('error', params.error);
  const query = qs.toString();
  redirect(query ? `/tarifs?${query}` : '/tarifs');
}
