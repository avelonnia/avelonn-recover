import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabase/admin';
import { isOwnerAdminEmail } from '@/lib/auth/owner';
import { ensureWorkspaceBootstrapped } from '@/lib/supabase/bootstrap';
import type { WorkspaceRow } from '@/lib/types';

export const PENDING_PLAN_COOKIE = 'avelonn_pending_plan';

export type PendingPlanSlug = 'standard' | 'pro';

export interface ParsedPendingPlan {
  plan: PendingPlanSlug;
  interval: 'month' | 'year';
}

export function parsePendingPlan(raw?: string | null): ParsedPendingPlan | null {
  if (!raw) return null;
  const cleaned = decodeURIComponent(raw).trim().toLowerCase();
  if (!cleaned) return null;

  const [rawPlan, rawInterval] = cleaned.split(':');
  let plan: PendingPlanSlug | null = null;
  if (rawPlan === 'standard' || rawPlan === 'solo') {
    plan = 'standard';
  } else if (rawPlan === 'pro') {
    plan = 'pro';
  }
  if (!plan) return null;

  const interval: 'month' | 'year' = rawInterval === 'year' ? 'year' : 'month';
  return { plan, interval };
}

export function computePostAuthDestination(state: {
  hasActiveSubscription: boolean;
  onboardingCompleted: boolean;
  pendingPlan?: string | null;
}): string {
  if (state.hasActiveSubscription && state.onboardingCompleted) {
    return '/dashboard';
  }
  if (state.hasActiveSubscription && !state.onboardingCompleted) {
    return '/onboarding';
  }
  const parsed = parsePendingPlan(state.pendingPlan);
  if (parsed) {
    return parsed.interval === 'year'
      ? `/checkout/start?plan=${parsed.plan}&interval=year`
      : `/checkout/start?plan=${parsed.plan}`;
  }
  return '/tarifs?notice=subscription_required';
}

export interface WorkspaceRoutingState {
  workspace: WorkspaceRow | null;
  hasActiveSubscription: boolean;
  onboardingCompleted: boolean;
}

export async function getWorkspaceRoutingState(
  supabase: SupabaseClient,
  user: { id: string; email?: string | null }
): Promise<WorkspaceRoutingState> {
  const isOwner = isOwnerAdminEmail(user.email);

  let workspace: WorkspaceRow | null = null;
  const { data: ssrWs, error: ssrErr } = await supabase
    .from('workspaces')
    .select('*')
    .eq('owner_id', user.id)
    .maybeSingle();

  if (!ssrErr && ssrWs) {
    workspace = ssrWs as WorkspaceRow;
  } else if (isSupabaseAdminConfigured()) {
    try {
      const admin = createSupabaseAdmin();
      const { data: adminWs } = await admin
        .from('workspaces')
        .select('*')
        .eq('owner_id', user.id)
        .maybeSingle();
      if (adminWs) workspace = adminWs as WorkspaceRow;
    } catch {
      // Ignore fallback lookup error
    }
  }

  if (isOwner) {
    if (!workspace) {
      const wsId = await ensureWorkspaceBootstrapped({
        userId: user.id,
        userEmail: user.email,
        companyName: 'Avelonn',
        countryCode: 'FR',
        defaultLocale: 'fr',
        currency: 'EUR',
        replyToEmail: user.email ?? 'avelonnia.bf@gmail.com',
        timezone: 'Europe/Paris',
        client: supabase,
        markOnboardingCompleted: true,
      });
      if (wsId) {
        const db = isSupabaseAdminConfigured() ? createSupabaseAdmin() : supabase;
        try {
          await db
            .from('workspaces')
            .update({
              plan_tier: 'PRO',
              stripe_subscription_status: 'active',
              trial_ends_at: null,
              onboarding_completed: true,
            })
            .eq('id', wsId);
        } catch {
          // Non-blocking owner update
        }
        const { data: createdWs } = await db
          .from('workspaces')
          .select('*')
          .eq('id', wsId)
          .maybeSingle();
        if (createdWs) {
          workspace = createdWs as WorkspaceRow;
        }
      }
    }

    if (
      workspace &&
      (workspace.plan_tier !== 'PRO' ||
        workspace.stripe_subscription_status !== 'active' ||
        !workspace.onboarding_completed)
    ) {
      workspace = {
        ...workspace,
        plan_tier: 'PRO',
        stripe_subscription_status: 'active',
        trial_ends_at: null,
        onboarding_completed: true,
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
              onboarding_completed: true,
            })
            .eq('id', workspace.id);
        } catch {
          // Keep in-memory elevation
        }
      }
    }

    return {
      workspace,
      hasActiveSubscription: true,
      onboardingCompleted: true,
    };
  }

  const status = workspace?.stripe_subscription_status ?? null;
  const hasActiveSubscription = status === 'active' || status === 'trialing';
  const rawCompletedAt = (workspace as (WorkspaceRow & { onboarding_completed_at?: string | null }) | null)
    ?.onboarding_completed_at;
  const onboardingCompleted = Boolean(workspace?.onboarding_completed || rawCompletedAt);

  return {
    workspace,
    hasActiveSubscription,
    onboardingCompleted,
  };
}

export async function resolvePostAuthRedirect(
  userId: string,
  pendingPlan?: string | null,
  options?: { supabase?: SupabaseClient; userEmail?: string | null }
): Promise<string> {
  const supabase = options?.supabase ?? (await createClient());
  let email = options?.userEmail ?? null;
  if (!email) {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user?.id === userId) {
        email = user.email ?? null;
      }
    } catch {
      email = null;
    }
  }

  const state = await getWorkspaceRoutingState(supabase, { id: userId, email });
  return computePostAuthDestination({
    hasActiveSubscription: state.hasActiveSubscription,
    onboardingCompleted: state.onboardingCompleted,
    pendingPlan,
  });
}
