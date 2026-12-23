import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function LoginRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; error?: string; auth_error?: string; switch?: string }>;
}) {
  const params = await searchParams;
  const qs = new URLSearchParams();
  if (params.email) qs.set('email', params.email);
  if (params.error) qs.set('error', params.error);
  if (params.auth_error) qs.set('error', params.auth_error === 'oauth' ? 'oauth_failed' : params.auth_error);
  if (params.switch) qs.set('switch', params.switch);
  const query = qs.toString();
  redirect(query ? `/connexion?${query}` : '/connexion');
}
