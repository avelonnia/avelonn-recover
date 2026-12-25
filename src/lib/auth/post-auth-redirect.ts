import 'server-only';
import type Stripe from 'stripe';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabase/admin';
import { isOwnerAdminEmail } from '@/lib/auth/owner';
import { ensureWorkspaceBootstrapped } from '@/lib/supabase/bootstrap';
import { fetchUserWorkspace } from '@/lib/supabase/workspace-resolver';
import { getStripeClient } from '@/lib/stripe';
import { normalizePlanTier } from '@/lib/plans';
import type { WorkspaceRow } from '@/lib/types';

export const PENDING_PLAN_COOKIE = 'avelonn_pending_plan';
export const AUTH_ORIGIN_COOKIE = 'avelonn_auth_origin';

const INACTIVE_SUB_STATUSES = new Set([
  'canceled',
  'unpaid',
  'incomplete',
  'incomplete_expired',
]);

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

function isWorkspaceActiveFromRow(workspace: WorkspaceRow | null): boolean {
  if (!workspace) return false;
  const status = workspace.stripe_subscription_status?.trim().toLowerCase() ?? null;
  if (status === 'active' || status === 'trialing') {
    return true;
  }
  const isPaidTier = workspace.plan_tier === 'SOLO' || workspace.plan_tier === 'PRO';
  if (isPaidTier && (!status || !INACTIVE_SUB_STATUSES.has(status))) {
    return true;
  }
  return false;
}

async function updateWorkspaceSubscriptionSafely(
  writer: SupabaseClient,
  workspaceId: string,
  payload: {
    plan_tier: 'SOLO' | 'PRO';
    stripe_customer_id?: string | null;
    stripe_subscription_id?: string | null;
    stripe_price_id?: string | null;
    stripe_subscription_status: string;
    current_period_end?: string | null;
  }
): Promise<void> {
  const fullPayload: Record<string, unknown> = {
    plan_tier: payload.plan_tier,
    stripe_subscription_status: payload.stripe_subscription_status,
  };
  if (payload.stripe_customer_id) fullPayload.stripe_customer_id = payload.stripe_customer_id;
  if (payload.stripe_subscription_id) fullPayload.stripe_subscription_id = payload.stripe_subscription_id;
  if (payload.stripe_price_id) fullPayload.stripe_price_id = payload.stripe_price_id;
  if (payload.current_period_end) fullPayload.current_period_end = payload.current_period_end;

  const { error } = await writer
    .from('workspaces')
    .update(fullPayload)
    .eq('id', workspaceId);

  if (error) {
    console.warn('[post-auth] full workspace subscription update failed, retrying v1 columns:', error.message);
    const minimalPayload: Record<string, unknown> = {
      plan_tier: payload.plan_tier,
      stripe_subscription_status: payload.stripe_subscription_status,
    };
    if (payload.stripe_customer_id) minimalPayload.stripe_customer_id = payload.stripe_customer_id;
    await writer
      .from('workspaces')
      .update(minimalPayload)
      .eq('id', workspaceId);
  }
}

function inferTierFromSubscription(sub: Stripe.Subscription, metaTier?: string | null): 'SOLO' | 'PRO' {
  const rawTier = metaTier || sub.metadata?.plan_tier || sub.metadata?.plan_label;
  const normalized = rawTier ? normalizePlanTier(rawTier) : null;
  if (normalized === 'PRO') return 'PRO';
  if (normalized === 'SOLO') return 'SOLO';
  const unitAmount = sub.items.data[0]?.price?.unit_amount ?? 0;
  return unitAmount >= 9000 ? 'PRO' : 'SOLO';
}

async function reconcileSubscriptionFromStripe(params: {
  writer: SupabaseClient;
  user: { id: string; email?: string | null };
  workspace: WorkspaceRow | null;
}): Promise<{
  workspace: WorkspaceRow | null;
  foundActive: boolean;
}> {
  const stripe = getStripeClient();
  if (!stripe) {
    return { workspace: params.workspace, foundActive: false };
  }

  let matchedSub: Stripe.Subscription | null = null;
  let matchedCustomerId: string | null = params.workspace?.stripe_customer_id ?? null;
  let metaTier: string | null = null;

  try {
    // 1. Existing stripe_subscription_id
    if (params.workspace?.stripe_subscription_id) {
      try {
        const sub = await stripe.subscriptions.retrieve(params.workspace.stripe_subscription_id);
        if (sub.status === 'active' || sub.status === 'trialing') {
          matchedSub = sub;
          matchedCustomerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
        }
      } catch {
        // Subscription might belong to another mode or was deleted
      }
    }

    // 2. Existing stripe_customer_id
    if (!matchedSub && params.workspace?.stripe_customer_id) {
      try {
        const subs = await stripe.subscriptions.list({
          customer: params.workspace.stripe_customer_id,
          status: 'all',
          limit: 10,
        });
        const activeSub = subs.data.find((s) => s.status === 'active' || s.status === 'trialing');
        if (activeSub) {
          matchedSub = activeSub;
          matchedCustomerId = params.workspace.stripe_customer_id;
        }
      } catch {
        // Ignore lookup failure
      }
    }

    // 3. Lookup Stripe customers by email
    if (!matchedSub && params.user.email) {
      try {
        const customers = await stripe.customers.list({
          email: params.user.email.trim().toLowerCase(),
          limit: 5,
        });
        for (const customer of customers.data) {
          const subs = await stripe.subscriptions.list({
            customer: customer.id,
            status: 'all',
            limit: 10,
          });
          const activeSub = subs.data.find((s) => s.status === 'active' || s.status === 'trialing');
          if (activeSub) {
            matchedSub = activeSub;
            matchedCustomerId = customer.id;
            break;
          }
        }
      } catch {
        // Ignore lookup failure
      }
    }

    // 4. Fallback: inspect recent completed Checkout Sessions referencing this user or workspace
    if (!matchedSub) {
      try {
        const sessions = await stripe.checkout.sessions.list({
          limit: 15,
          expand: ['data.subscription'],
        });
        const wsId = params.workspace?.id ?? null;
        for (const session of sessions.data) {
          if (session.status !== 'complete') continue;
          const matchesRef =
            session.metadata?.user_id === params.user.id ||
            (wsId && session.metadata?.workspace_id === wsId) ||
            session.client_reference_id === params.user.id ||
            (wsId && session.client_reference_id === wsId);
          if (!matchesRef) continue;
          const subObj =
            session.subscription && typeof session.subscription === 'object'
              ? (session.subscription as Stripe.Subscription)
              : null;
          if (subObj && (subObj.status === 'active' || subObj.status === 'trialing')) {
            matchedSub = subObj;
            matchedCustomerId =
              typeof session.customer === 'string'
                ? session.customer
                : session.customer?.id ?? matchedCustomerId;
            metaTier = session.metadata?.plan_tier || session.metadata?.plan_label || null;
            break;
          }
        }
      } catch {
        // Ignore lookup failure
      }
    }

    if (!matchedSub) {
      return { workspace: params.workspace, foundActive: false };
    }

    const planTier = inferTierFromSubscription(matchedSub, metaTier);
    const priceId = matchedSub.items.data[0]?.price?.id ?? null;
    const periodEndIso = matchedSub.items.data[0]?.current_period_end
      ? new Date(matchedSub.items.data[0].current_period_end * 1000).toISOString()
      : null;

    let ws = params.workspace;
    if (!ws) {
      const wsId = await ensureWorkspaceBootstrapped({
        userId: params.user.id,
        userEmail: params.user.email,
        companyName:
          (params.user.email ? params.user.email.split('@')[0] : 'Mon Entreprise').slice(0, 80),
        replyToEmail: params.user.email ?? 'contact@entreprise.fr',
        client: params.writer,
        markOnboardingCompleted: false,
      });
      if (wsId) {
        const { data: created } = await params.writer
          .from('workspaces')
          .select('*')
          .eq('id', wsId)
          .maybeSingle();
        if (created) ws = created as WorkspaceRow;
      }
    }

    if (ws) {
      await updateWorkspaceSubscriptionSafely(params.writer, ws.id, {
        plan_tier: planTier,
        stripe_customer_id: matchedCustomerId,
        stripe_subscription_id: matchedSub.id,
        stripe_price_id: priceId,
        stripe_subscription_status: matchedSub.status,
        current_period_end: periodEndIso,
      });

      ws = {
        ...ws,
        plan_tier: planTier,
        stripe_customer_id: matchedCustomerId,
        stripe_subscription_id: matchedSub.id,
        stripe_price_id: priceId,
        stripe_subscription_status: matchedSub.status,
        current_period_end: periodEndIso,
      };
    }

    return { workspace: ws, foundActive: true };
  } catch (err) {
    console.warn(
      '[post-auth] Stripe reconciliation skipped:',
      err instanceof Error ? err.message : 'unknown'
    );
    return { workspace: params.workspace, foundActive: false };
  }
}

export async function getWorkspaceRoutingState(
  supabase: SupabaseClient,
  user: { id: string; email?: string | null },
  options?: { allowStripeReconcile?: boolean }
): Promise<WorkspaceRoutingState> {
  const isOwner = isOwnerAdminEmail(user.email);
  const adminClient = isSupabaseAdminConfigured() ? createSupabaseAdmin() : null;
  const writer = adminClient ?? supabase;

  let workspace = await fetchUserWorkspace(supabase, user.id, {
    createIfMissing: false,
    userEmail: user.email,
  });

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
        try {
          const { error: ownerUpdErr } = await writer
            .from('workspaces')
            .update({
              plan_tier: 'PRO',
              stripe_subscription_status: 'active',
              trial_ends_at: null,
              onboarding_completed: true,
            })
            .eq('id', wsId);
          if (ownerUpdErr) {
            await writer
              .from('workspaces')
              .update({
                plan_tier: 'PRO',
                stripe_subscription_status: 'active',
              })
              .eq('id', wsId);
          }
        } catch {
          // Non-blocking owner update
        }
        workspace = await fetchUserWorkspace(writer, user.id, {
          createIfMissing: false,
          userEmail: user.email,
        });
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
      if (adminClient) {
        try {
          const { error: ownerUpdErr } = await adminClient
            .from('workspaces')
            .update({
              plan_tier: 'PRO',
              stripe_subscription_status: 'active',
              trial_ends_at: null,
              onboarding_completed: true,
            })
            .eq('id', workspace.id);
          if (ownerUpdErr) {
            await adminClient
              .from('workspaces')
              .update({
                plan_tier: 'PRO',
                stripe_subscription_status: 'active',
              })
              .eq('id', workspace.id);
          }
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

  let hasActiveSubscription = isWorkspaceActiveFromRow(workspace);

  // Backup check against subscriptions table
  if (!hasActiveSubscription && workspace?.id) {
    try {
      const { data: subRow } = await writer
        .from('subscriptions')
        .select('plan_tier, status, stripe_customer_id, stripe_subscription_id, stripe_price_id, current_period_end')
        .eq('workspace_id', workspace.id)
        .in('status', ['active', 'trialing'])
        .order('current_period_end', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (subRow) {
        hasActiveSubscription = true;
        const normalized = normalizePlanTier(subRow.plan_tier);
        const tier: 'SOLO' | 'PRO' = normalized === 'PRO' ? 'PRO' : 'SOLO';
        await updateWorkspaceSubscriptionSafely(writer, workspace.id, {
          plan_tier: tier,
          stripe_customer_id: subRow.stripe_customer_id,
          stripe_subscription_id: subRow.stripe_subscription_id,
          stripe_price_id: subRow.stripe_price_id,
          stripe_subscription_status: subRow.status,
          current_period_end: subRow.current_period_end,
        });
        workspace = {
          ...workspace,
          plan_tier: tier,
          stripe_customer_id: subRow.stripe_customer_id,
          stripe_subscription_id: subRow.stripe_subscription_id,
          stripe_price_id: subRow.stripe_price_id,
          stripe_subscription_status: subRow.status,
          current_period_end: subRow.current_period_end,
        };
      }
    } catch {
      // Ignore if subscriptions table is absent
    }
  }

  const shouldReconcileStripe =
    options?.allowStripeReconcile !== undefined
      ? options.allowStripeReconcile
      : true;
  const hasStripeSignal = Boolean(
    workspace?.stripe_customer_id || workspace?.stripe_subscription_id
  );

  // Live Stripe reconciliation if DB still shows inactive
  if (!hasActiveSubscription && (shouldReconcileStripe || hasStripeSignal)) {
    const reconciled = await reconcileSubscriptionFromStripe({
      writer,
      user,
      workspace,
    });
    if (reconciled.foundActive) {
      hasActiveSubscription = true;
      workspace = reconciled.workspace;
    }
  }

  const rawCompletedAt = (workspace as (WorkspaceRow & { onboarding_completed_at?: string | null }) | null)
    ?.onboarding_completed_at;
  const missingOnboardingColumn =
    workspace !== null && !Object.prototype.hasOwnProperty.call(workspace, 'onboarding_completed');
  let onboardingCompleted = Boolean(
    workspace?.onboarding_completed || rawCompletedAt || missingOnboardingColumn
  );

  // Existing paying accounts with real data should not be forced back through onboarding
  if (hasActiveSubscription && !onboardingCompleted && workspace?.id) {
    try {
      const [{ count: recCount }, { count: contactCount }, { count: docCount }] = await Promise.all([
        writer.from('receivables').select('id', { count: 'exact', head: true }).eq('workspace_id', workspace.id),
        writer.from('contacts').select('id', { count: 'exact', head: true }).eq('workspace_id', workspace.id),
        writer.from('quick_documents').select('id', { count: 'exact', head: true }).eq('workspace_id', workspace.id),
      ]);
      if ((recCount ?? 0) > 0 || (contactCount ?? 0) > 0 || (docCount ?? 0) > 0) {
        onboardingCompleted = true;
        await writer
          .from('workspaces')
          .update({ onboarding_completed: true })
          .eq('id', workspace.id);
      }
    } catch {
      // Non-blocking data check
    }
  }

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
