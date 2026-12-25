import { redirect } from 'next/navigation';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { getWorkspaceRoutingState } from '@/lib/auth/post-auth-redirect';
import { OnboardingWizard } from '@/components/onboarding/OnboardingWizard';

export const dynamic = 'force-dynamic';

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams?: Promise<{ reconfigure?: string; edit?: string }>;
}) {
  if (!isSupabaseConfigured()) {
    redirect('/connexion');
  }

  const sp = searchParams ? await searchParams : undefined;
  const isReconfigure = sp?.reconfigure === '1' || sp?.edit === '1';

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/connexion');
  }

  const routing = await getWorkspaceRoutingState(supabase, user);

  if (!routing.hasActiveSubscription) {
    redirect('/tarifs?notice=subscription_required');
  }

  if (routing.onboardingCompleted && !isReconfigure) {
    redirect('/dashboard');
  }

  const existingWs = routing.workspace;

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
      defaultSiret={existingWs?.siren_siret ?? ''}
      defaultVat={existingWs?.vat_number ?? ''}
      defaultIban={existingWs?.bank_iban ?? ''}
      defaultBic={existingWs?.bank_bic ?? ''}
      defaultSignature={existingWs?.signature_text ?? ''}
    />
  );
}
