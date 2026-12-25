import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient, isSupabaseConfigured } from './server';
import { createSupabaseAdmin, isSupabaseAdminConfigured } from './admin';
import { buildDemoDataset } from '@/lib/demo-data';
import type { WorkspaceRow } from '@/lib/types';

export async function getDemoWorkspaceContext(): Promise<{
  userId: string;
  userEmail: string;
  workspace: WorkspaceRow;
  isDemoMode: true;
  isDemo: true;
  hasUsedTrialForDemoEmail: boolean;
}> {
  const cookieStore = await cookies();
  const demoEmail = cookieStore.get('avelonn_demo_email')?.value || 'demo@exemple-avelonn.fr';
  const rawDemoCompany = cookieStore.get('avelonn_demo_company')?.value;
  const demoCompany = rawDemoCompany ? `${rawDemoCompany} · DÉMO` : 'Atelier Horizon · DÉMO';
  const demo = buildDemoDataset(demoEmail, demoCompany);

  let hasUsedTrialForDemoEmail = false;
  if (isSupabaseAdminConfigured() && demoEmail !== 'demo@exemple-avelonn.fr') {
    try {
      const admin = createSupabaseAdmin();
      const { data: claim } = await admin
        .from('trial_claims')
        .select('email_normalized')
        .eq('email_normalized', demoEmail.trim().toLowerCase())
        .maybeSingle();
      hasUsedTrialForDemoEmail = Boolean(claim);
    } catch {
      hasUsedTrialForDemoEmail = false;
    }
  }

  return {
    userId: demo.workspace.owner_id,
    userEmail: demoEmail,
    workspace: demo.workspace,
    isDemoMode: true,
    isDemo: true,
    hasUsedTrialForDemoEmail,
  };
}

export async function requireWorkspaceContext(): Promise<{
  userId: string;
  userEmail: string;
  workspace: WorkspaceRow;
  isDemoMode: boolean;
  isDemo: boolean;
  hasUsedTrialForDemoEmail: boolean;
}> {
  if (!isSupabaseConfigured()) {
    redirect('/connexion');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/connexion');
  }

  const { getWorkspaceRoutingState } = await import('@/lib/auth/post-auth-redirect');
  const routing = await getWorkspaceRoutingState(supabase, user);

  if (!routing.hasActiveSubscription) {
    redirect('/tarifs?notice=subscription_required');
  }

  if (!routing.onboardingCompleted) {
    redirect('/onboarding');
  }

  const { isOwnerAdminEmail } = await import('@/lib/auth/owner');
  const isOwner = isOwnerAdminEmail(user.email);

  let resolvedWorkspace = routing.workspace;

  if (!resolvedWorkspace) {
    try {
      const { ensureWorkspaceBootstrapped } = await import('./bootstrap');
      const { fetchUserWorkspace } = await import('./workspace-resolver');
      const wsId = await ensureWorkspaceBootstrapped({
        userId: user.id,
        userEmail: user.email,
        companyName: isOwner ? 'Avelonn' : (user.email?.split('@')[0] || 'Mon Entreprise').slice(0, 80),
        countryCode: 'FR',
        defaultLocale: 'fr',
        currency: 'EUR',
        replyToEmail: user.email ?? 'avelonnia.bf@gmail.com',
        timezone: 'Europe/Paris',
        markOnboardingCompleted: true,
        client: supabase,
      });
      if (wsId) {
        if (isOwner && isSupabaseAdminConfigured()) {
          const admin = createSupabaseAdmin();
          const { error: ownerUpdErr } = await admin
            .from('workspaces')
            .update({
              plan_tier: 'PRO',
              stripe_subscription_status: 'active',
              trial_ends_at: null,
              onboarding_completed: true,
            })
            .eq('id', wsId);
          if (ownerUpdErr) {
            await admin
              .from('workspaces')
              .update({ plan_tier: 'PRO', stripe_subscription_status: 'active' })
              .eq('id', wsId);
          }
        }
        resolvedWorkspace = await fetchUserWorkspace(supabase, user.id);
      }
    } catch {
      // Non-blocking fallback handled below
    }
  }

  if (!resolvedWorkspace) {
    if (isOwner) {
      const nowIso = new Date().toISOString();
      resolvedWorkspace = {
        id: user.id,
        owner_id: user.id,
        company_name: 'Avelonn',
        sender_name: 'Avelonn',
        country_code: 'FR',
        default_locale: 'fr',
        reporting_currency: 'EUR',
        reply_to_email: user.email ?? 'avelonnia.bf@gmail.com',
        bcc_owner_email: null,
        signature_text: null,
        payment_instructions: null,
        legal_late_notice_fr: null,
        legal_late_notice_en: null,
        reminder_timezone: 'Europe/Paris',
        reminder_send_hour: 9,
        reminder_weekdays_only: true,
        reminders_global_enabled: true,
        plan_tier: 'PRO',
        stripe_customer_id: null,
        stripe_subscription_status: 'active',
        onboarding_completed: true,
        created_at: nowIso,
        updated_at: nowIso,
      };
    } else {
      redirect('/onboarding');
    }
  }

  if (
    isOwner &&
    (resolvedWorkspace.plan_tier !== 'PRO' ||
      resolvedWorkspace.stripe_subscription_status !== 'active' ||
      !resolvedWorkspace.onboarding_completed)
  ) {
    resolvedWorkspace = {
      ...resolvedWorkspace,
      plan_tier: 'PRO',
      stripe_subscription_status: 'active',
      trial_ends_at: null,
      onboarding_completed: true,
    };
    if (isSupabaseAdminConfigured()) {
      try {
        const admin = createSupabaseAdmin();
        const { error: ownerUpdErr } = await admin
          .from('workspaces')
          .update({
            plan_tier: 'PRO',
            stripe_subscription_status: 'active',
            trial_ends_at: null,
            onboarding_completed: true,
          })
          .eq('id', resolvedWorkspace.id);
        if (ownerUpdErr) {
          await admin
            .from('workspaces')
            .update({ plan_tier: 'PRO', stripe_subscription_status: 'active' })
            .eq('id', resolvedWorkspace.id);
        }
      } catch {
        // Keep in-memory elevation
      }
    }
  }

  return {
    userId: user.id,
    userEmail: user.email ?? user.phone ?? resolvedWorkspace.reply_to_email,
    workspace: resolvedWorkspace,
    isDemoMode: false,
    isDemo: false,
    hasUsedTrialForDemoEmail: Boolean(resolvedWorkspace.trial_used_at),
  };
}
