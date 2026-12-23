import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function SignupRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; interval?: string; email?: string; error?: string; auth_error?: string }>;
}) {
  const params = await searchParams;
  const qs = new URLSearchParams();
  if (params.plan) {
    const normalized = params.plan.toLowerCase() === 'solo' ? 'standard' : params.plan.toLowerCase();
    qs.set('plan', normalized);
  }
  if (params.interval === 'year') qs.set('interval', 'year');
  if (params.email) qs.set('email', params.email);
  if (params.error) qs.set('error', params.error);
  if (params.auth_error) qs.set('error', params.auth_error === 'oauth' ? 'oauth_failed' : params.auth_error);
  const query = qs.toString();
  redirect(query ? `/inscription?${query}` : '/inscription');
}
