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
    .select('id, onboarding_completed, company_name, reply_to_email')
    .eq('owner_id', user.id)
    .maybeSingle();

  if (existingWs?.onboarding_completed) {
    redirect('/dashboard');
  }

  return (
    <OnboardingWizard
      defaultEmail={existingWs?.reply_to_email || user.email || ''}
      defaultCompany={existingWs?.company_name ?? ''}
    />
  );
}
