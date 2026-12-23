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

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('*')
    .eq('owner_id', user.id)
    .maybeSingle();

  const { isOwnerAdminEmail } = await import('@/lib/auth/owner');
  const isOwner = isOwnerAdminEmail(user.email);

  if (!workspace) {
    if (isOwner) {
      try {
        const { ensureWorkspaceBootstrapped } = await import('./bootstrap');
        const wsId = await ensureWorkspaceBootstrapped({
          userId: user.id,
          userEmail: user.email,
          companyName: 'Avelonn',
          countryCode: 'FR',
          defaultLocale: 'fr',
          currency: 'EUR',
          replyToEmail: user.email ?? 'avelonnia.bf@gmail.com',
          timezone: 'Europe/Paris',
          markOnboardingCompleted: true,
          client: supabase,
        });
        if (wsId) {
          const { isSupabaseAdminConfigured, createSupabaseAdmin } = await import('./admin');
          if (isSupabaseAdminConfigured()) {
            const admin = createSupabaseAdmin();
            await admin
              .from('workspaces')
              .update({
                plan_tier: 'PRO',
                stripe_subscription_status: 'active',
                trial_ends_at: null,
                onboarding_completed: true,
              })
              .eq('id', wsId);
          }
          const { data: createdWs } = await supabase
            .from('workspaces')
            .select('*')
            .eq('id', wsId)
            .maybeSingle();
          if (createdWs) {
            return {
              userId: user.id,
              userEmail: user.email ?? createdWs.reply_to_email,
              workspace: {
                ...(createdWs as WorkspaceRow),
                plan_tier: 'PRO',
                stripe_subscription_status: 'active',
                trial_ends_at: null,
                onboarding_completed: true,
              },
              isDemoMode: false,
              isDemo: false,
              hasUsedTrialForDemoEmail: false,
            };
          }
        }
      } catch {
        // Fallback to onboarding if RPC fails
      }
    }
    redirect('/onboarding');
  }

  let resolvedWorkspace = workspace as WorkspaceRow;
  if (isOwner && (resolvedWorkspace.plan_tier !== 'PRO' || resolvedWorkspace.stripe_subscription_status !== 'active')) {
    resolvedWorkspace = {
      ...resolvedWorkspace,
      plan_tier: 'PRO',
      stripe_subscription_status: 'active',
      trial_ends_at: null,
    };
    if (isSupabaseAdminConfigured()) {
      try {
        const admin = createSupabaseAdmin();
        await admin
          .from('workspaces')
          .update({
            plan_tier: 'PRO',
            stripe_subscription_status: 'active',
            trial_ends_at: null,
          })
          .eq('id', resolvedWorkspace.id);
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
