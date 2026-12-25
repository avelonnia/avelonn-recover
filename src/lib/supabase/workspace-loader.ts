import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient, isSupabaseConfigured } from './server';
import { createSupabaseAdmin, getBestDbClient, isSupabaseAdminConfigured } from './admin';
import { buildOwnerFallbackWorkspace } from './workspace-resolver';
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

export interface WorkspaceContext {
  userId: string;
  userEmail: string;
  workspace: WorkspaceRow;
  isDemoMode: boolean;
  isDemo: boolean;
  hasUsedTrialForDemoEmail: boolean;
  supabase: SupabaseClient;
  db: SupabaseClient;
}

export const requireWorkspaceContext = cache(async (): Promise<WorkspaceContext> => {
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
  const routing = await getWorkspaceRoutingState(supabase, user, {
    allowStripeReconcile: false,
  });

  if (!routing.hasActiveSubscription) {
    redirect('/tarifs?notice=subscription_required');
  }

  if (!routing.onboardingCompleted) {
    redirect('/onboarding');
  }

  const { isOwnerAdminEmail } = await import('@/lib/auth/owner');
  const isOwner = isOwnerAdminEmail(user.email);
  const db = getBestDbClient(supabase);

  let resolvedWorkspace = routing.workspace;

  if (!resolvedWorkspace) {
    if (isOwner) {
      resolvedWorkspace = buildOwnerFallbackWorkspace(user.id, user.email);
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
  }

  return {
    userId: user.id,
    userEmail: user.email ?? user.phone ?? resolvedWorkspace.reply_to_email,
    workspace: resolvedWorkspace,
    isDemoMode: false,
    isDemo: false,
    hasUsedTrialForDemoEmail: Boolean(resolvedWorkspace.trial_used_at),
    supabase,
    db,
  };
});
