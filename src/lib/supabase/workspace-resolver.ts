import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getBestDbClient, getSupabaseAdminClients } from '@/lib/supabase/admin';
import { isOwnerAdminEmail } from '@/lib/auth/owner';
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

export function buildOwnerFallbackWorkspace(userId: string, email?: string | null): WorkspaceRow {
  const nowIso = new Date().toISOString();
  return {
    id: userId,
    owner_id: userId,
    company_name: 'Avelonn',
    sender_name: 'Avelonn',
    country_code: 'FR',
    default_locale: 'fr',
    reporting_currency: 'EUR',
    reply_to_email: email ?? 'avelonnia.bf@gmail.com',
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
  userId: string,
  options?: { createIfMissing?: boolean; userEmail?: string | null }
): Promise<WorkspaceRow | null> {
  if (!userId) return null;

  let rows: WorkspaceRow[] = [];
  try {
    const { data: ssrRows, error: ssrErr } = await supabase
      .from('workspaces')
      .select('*')
      .eq('owner_id', userId)
      .order('created_at', { ascending: true })
      .limit(20);

    if (!ssrErr && Array.isArray(ssrRows) && ssrRows.length > 0) {
      rows = ssrRows as WorkspaceRow[];
    }
  } catch {
    // Fall through to admin candidates
  }

  const adminClients = getSupabaseAdminClients();
  const primaryAdmin = adminClients[0] ?? null;

  if (rows.length === 0 && adminClients.length > 0) {
    for (const admin of adminClients) {
      try {
        const { data: adminRows } = await admin
          .from('workspaces')
          .select('*')
          .eq('owner_id', userId)
          .order('created_at', { ascending: true })
          .limit(20);

        if (Array.isArray(adminRows) && adminRows.length > 0) {
          rows = adminRows as WorkspaceRow[];
          break;
        }
      } catch {
        // Try next candidate
      }
    }
  }

  if (rows.length === 0) {
    if (options?.createIfMissing === false) {
      return null;
    }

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

    const isOwner = isOwnerAdminEmail(email);
    try {
      const { ensureWorkspaceBootstrapped } = await import('@/lib/supabase/bootstrap');
      await ensureWorkspaceBootstrapped({
        userId,
        userEmail: email,
        companyName: isOwner ? 'Avelonn' : (email?.split('@')[0] || 'Mon Entreprise').slice(0, 80),
        replyToEmail: email || 'contact@entreprise.fr',
        markOnboardingCompleted: isOwner,
        client: supabase,
      });
    } catch (err) {
      console.warn(
        '[workspace-resolver] auto-bootstrap failed:',
        err instanceof Error ? err.message : 'unknown'
      );
    }

    const found = await fetchUserWorkspace(supabase, userId, { createIfMissing: false });
    if (found) {
      if (isOwner) {
        const writer = getBestDbClient(supabase);
        try {
          const { error: updErr } = await writer
            .from('workspaces')
            .update({
              plan_tier: 'PRO',
              stripe_subscription_status: 'active',
              trial_ends_at: null,
              onboarding_completed: true,
            })
            .eq('id', found.id);
          if (updErr) {
            await writer
              .from('workspaces')
              .update({ plan_tier: 'PRO', stripe_subscription_status: 'active' })
              .eq('id', found.id);
          }
        } catch {
          // Keep in-memory elevation
        }
        return {
          ...found,
          plan_tier: 'PRO',
          stripe_subscription_status: 'active',
          trial_ends_at: null,
          onboarding_completed: true,
        };
      }
      return found;
    }

    if (isOwner) {
      return buildOwnerFallbackWorkspace(userId, email);
    }

    return null;
  }

  if (rows.length === 1) return rows[0];

  if (primaryAdmin) {
    try {
      return await mergeAndCleanupDuplicates(primaryAdmin, rows);
    } catch {
      // Fall back to pure scoring selection
    }
  }

  return pickCanonicalWorkspace(rows);
}
