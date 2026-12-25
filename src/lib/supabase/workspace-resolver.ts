import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabase/admin';
import type { WorkspaceRow } from '@/lib/types';

const INACTIVE_SUB_STATUSES = new Set([
  'canceled',
  'unpaid',
  'incomplete',
  'incomplete_expired',
]);

function hasActiveSubscriptionSignal(ws: WorkspaceRow): boolean {
  const status = ws.stripe_subscription_status?.trim().toLowerCase() ?? null;
  if (status === 'active' || status === 'trialing') return true;
  if ((ws.plan_tier === 'SOLO' || ws.plan_tier === 'PRO') && (!status || !INACTIVE_SUB_STATUSES.has(status))) {
    return true;
  }
  return false;
}

function isCustomCompanyName(name?: string | null): boolean {
  const clean = (name ?? '').trim().toLowerCase();
  return Boolean(clean) && clean !== 'mon entreprise' && clean !== 'mon espace';
}

function scoreWorkspace(ws: WorkspaceRow, dataCount = 0): number {
  let score = 0;
  if (dataCount > 0) score += 200;

  const status = ws.stripe_subscription_status?.trim().toLowerCase() ?? null;
  if (status === 'active' || status === 'trialing') {
    score += 100;
  }

  if (ws.plan_tier === 'PRO' && (!status || !INACTIVE_SUB_STATUSES.has(status))) {
    score += 60;
  } else if (ws.plan_tier === 'SOLO' && (!status || !INACTIVE_SUB_STATUSES.has(status))) {
    score += 50;
  }

  if (ws.stripe_subscription_id) score += 30;
  if (ws.stripe_customer_id) score += 20;
  if (ws.onboarding_completed) score += 15;
  if (isCustomCompanyName(ws.company_name)) score += 5;

  return score;
}

export function pickCanonicalWorkspace(
  rows: WorkspaceRow[],
  dataCountsByWsId?: Record<string, number>
): WorkspaceRow | null {
  if (!rows || rows.length === 0) return null;
  if (rows.length === 1) return rows[0];

  const sorted = [...rows].sort((a, b) => {
    const scoreA = scoreWorkspace(a, dataCountsByWsId?.[a.id] ?? 0);
    const scoreB = scoreWorkspace(b, dataCountsByWsId?.[b.id] ?? 0);
    if (scoreB !== scoreA) return scoreB - scoreA;

    const timeA = a.created_at ? new Date(a.created_at).getTime() : Number.MAX_SAFE_INTEGER;
    const timeB = b.created_at ? new Date(b.created_at).getTime() : Number.MAX_SAFE_INTEGER;
    return timeA - timeB;
  });

  return sorted[0];
}

async function countWorkspaceData(
  client: SupabaseClient,
  workspaceId: string
): Promise<number> {
  try {
    const [recRes, contactRes, docRes, noteRes] = await Promise.all([
      client.from('receivables').select('id', { count: 'exact', head: true }).eq('workspace_id', workspaceId),
      client.from('contacts').select('id', { count: 'exact', head: true }).eq('workspace_id', workspaceId),
      client.from('quick_documents').select('id', { count: 'exact', head: true }).eq('workspace_id', workspaceId),
      client.from('meeting_notes').select('id', { count: 'exact', head: true }).eq('workspace_id', workspaceId),
    ]);
    return (
      (recRes.count ?? 0) +
      (contactRes.count ?? 0) +
      (docRes.count ?? 0) +
      (noteRes.count ?? 0)
    );
  } catch {
    return 0;
  }
}

async function mergeAndCleanupDuplicates(
  admin: SupabaseClient,
  rows: WorkspaceRow[]
): Promise<WorkspaceRow> {
  const counts: Record<string, number> = {};
  await Promise.all(
    rows.map(async (row) => {
      counts[row.id] = await countWorkspaceData(admin, row.id);
    })
  );

  const canonical = pickCanonicalWorkspace(rows, counts) ?? rows[0];
  let merged: WorkspaceRow = { ...canonical };

  const duplicates = rows.filter((r) => r.id !== canonical.id);
  const subPatch: Record<string, unknown> = {};

  if (!hasActiveSubscriptionSignal(merged)) {
    const activeDup = duplicates.find((d) => hasActiveSubscriptionSignal(d));
    if (activeDup) {
      subPatch.plan_tier = activeDup.plan_tier;
      subPatch.stripe_subscription_status = activeDup.stripe_subscription_status ?? 'active';
      if (activeDup.stripe_customer_id && !merged.stripe_customer_id) {
        subPatch.stripe_customer_id = activeDup.stripe_customer_id;
      }
      if (activeDup.stripe_subscription_id && !merged.stripe_subscription_id) {
        subPatch.stripe_subscription_id = activeDup.stripe_subscription_id;
      }
      if (activeDup.stripe_price_id && !merged.stripe_price_id) {
        subPatch.stripe_price_id = activeDup.stripe_price_id;
      }
      if (activeDup.current_period_end && !merged.current_period_end) {
        subPatch.current_period_end = activeDup.current_period_end;
      }
    }
  } else {
    for (const dup of duplicates) {
      if (dup.stripe_customer_id && !merged.stripe_customer_id && !subPatch.stripe_customer_id) {
        subPatch.stripe_customer_id = dup.stripe_customer_id;
      }
      if (dup.stripe_subscription_id && !merged.stripe_subscription_id && !subPatch.stripe_subscription_id) {
        subPatch.stripe_subscription_id = dup.stripe_subscription_id;
      }
    }
  }

  if (Object.keys(subPatch).length > 0) {
    try {
      const { error } = await admin
        .from('workspaces')
        .update(subPatch)
        .eq('id', canonical.id);

      if (error) {
        const v1Patch: Record<string, unknown> = {};
        if (subPatch.plan_tier) v1Patch.plan_tier = subPatch.plan_tier;
        if (subPatch.stripe_customer_id) v1Patch.stripe_customer_id = subPatch.stripe_customer_id;
        if (subPatch.stripe_subscription_status) {
          v1Patch.stripe_subscription_status = subPatch.stripe_subscription_status;
        }
        if (Object.keys(v1Patch).length > 0) {
          await admin.from('workspaces').update(v1Patch).eq('id', canonical.id);
        }
      }
      merged = { ...merged, ...(subPatch as Partial<WorkspaceRow>) };
    } catch {
      // Non-blocking metadata merge
    }
  }

  // Delete strictly empty duplicate workspaces with no distinct Stripe subscription ID
  for (const dup of duplicates) {
    const isEmpty = (counts[dup.id] ?? 0) === 0;
    const hasDistinctSub =
      Boolean(dup.stripe_subscription_id) &&
      dup.stripe_subscription_id !== merged.stripe_subscription_id;

    if (isEmpty && !hasDistinctSub) {
      try {
        await admin.from('workspaces').delete().eq('id', dup.id);
      } catch {
        // Non-blocking cleanup
      }
    }
  }

  return merged;
}

export async function fetchUserWorkspace(
  supabase: SupabaseClient,
  userId: string
): Promise<WorkspaceRow | null> {
  if (!userId) return null;

  let rows: WorkspaceRow[] = [];
  const { data: ssrRows, error: ssrErr } = await supabase
    .from('workspaces')
    .select('*')
    .eq('owner_id', userId)
    .order('created_at', { ascending: true })
    .limit(20);

  if (!ssrErr && Array.isArray(ssrRows) && ssrRows.length > 0) {
    rows = ssrRows as WorkspaceRow[];
  }

  const admin = isSupabaseAdminConfigured() ? createSupabaseAdmin() : null;

  if (rows.length === 0 && admin) {
    try {
      const { data: adminRows } = await admin
        .from('workspaces')
        .select('*')
        .eq('owner_id', userId)
        .order('created_at', { ascending: true })
        .limit(20);

      if (Array.isArray(adminRows) && adminRows.length > 0) {
        rows = adminRows as WorkspaceRow[];
      }
    } catch {
      // Keep rows empty
    }
  }

  if (rows.length === 0) return null;
  if (rows.length === 1) return rows[0];

  if (admin) {
    try {
      return await mergeAndCleanupDuplicates(admin, rows);
    } catch {
      // Fall back to pure scoring selection
    }
  }

  return pickCanonicalWorkspace(rows);
}
