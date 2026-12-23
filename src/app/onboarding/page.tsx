import { redirect } from 'next/navigation';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { OnboardingWizard } from '@/components/onboarding/OnboardingWizard';

export const dynamic = 'force-dynamic';

export default async function OnboardingPage() {
  if (!isSupabaseConfigured()) {
    redirect('/login');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const { data: existingWs } = await supabase
    .from('workspaces')
    .select('id, onboarding_completed, company_name, reply_to_email, plan_tier, stripe_subscription_status')
    .eq('owner_id', user.id)
    .maybeSingle();

  const isOwner = user.email?.toLowerCase() === 'avelonnia.bf@gmail.com';

  if (existingWs?.onboarding_completed || isOwner) {
    redirect('/dashboard');
  }

  if (existingWs?.id) {
    const [{ count: recCount }, { count: contactCount }, { count: docCount }] = await Promise.all([
      supabase.from('receivables').select('id', { count: 'exact', head: true }).eq('workspace_id', existingWs.id),
      supabase.from('contacts').select('id', { count: 'exact', head: true }).eq('workspace_id', existingWs.id),
      supabase.from('quick_documents').select('id', { count: 'exact', head: true }).eq('workspace_id', existingWs.id),
    ]);
    if ((recCount ?? 0) > 0 || (contactCount ?? 0) > 0 || (docCount ?? 0) > 0) {
      redirect('/dashboard');
    }
  }

  const emailPrefix = user.email?.split('@')[0] ?? '';
  const rawCompany = existingWs?.company_name?.trim() ?? '';
  const defaultCompany =
    rawCompany === 'Mon Entreprise' || (emailPrefix && rawCompany === emailPrefix)
      ? ''
      : rawCompany;

  return (
    <OnboardingWizard
      defaultEmail={existingWs?.reply_to_email || user.email || ''}
      defaultCompany={defaultCompany}
    />
  );
}
