import { redirect } from 'next/navigation';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { resolvePostAuthRedirect } from '@/lib/auth/post-auth-redirect';

export const dynamic = 'force-dynamic';

export default async function BillingSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  const params = await searchParams;
  const sessionId = params.session_id?.trim() || '';

  if (sessionId.startsWith('cs_')) {
    redirect(`/api/stripe/confirm?session_id=${encodeURIComponent(sessionId)}`);
  }

  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      const dest = await resolvePostAuthRedirect(user.id, null, {
        supabase,
        userEmail: user.email,
      });
      redirect(dest);
    }
  }

  redirect('/connexion');
}
