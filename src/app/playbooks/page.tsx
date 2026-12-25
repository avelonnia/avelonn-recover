import { AppShell } from '@/components/layout/AppShell';
import { PlaybooksClient } from '@/components/playbooks/PlaybooksClient';
import { requireWorkspaceContext } from '@/lib/supabase/workspace-loader';
import {
  buildSynthesizedPlaybooks,
  ensureWorkspaceDefaultsSeeded,
} from '@/lib/supabase/bootstrap';
import { DEFAULT_CADENCE_BY_PLAYBOOK } from '@/lib/recover/default-templates';
import { buildDemoDataset } from '@/lib/demo-data';
import { loadWorkspaceEmailConnections } from '@/lib/email/connections';
import type { PlaybookRow } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function PlaybooksPage() {
  const { workspace, userEmail, isDemo, hasUsedTrialForDemoEmail, db } =
    await requireWorkspaceContext();

  if (isDemo) {
    const demo = buildDemoDataset(userEmail, workspace.company_name);
    return (
      <AppShell
        workspace={workspace}
        userEmail={userEmail}
        isDemoMode
        hasUsedTrialForDemoEmail={hasUsedTrialForDemoEmail}
      >
        <PlaybooksClient
          initialPlaybooks={demo.playbooks}
          emailConnections={demo.emailConnections}
          hasValidFallbackSender
          planTier={workspace.plan_tier}
          isDemo
        />
      </AppShell>
    );
  }

  const [initialPlaybooksRes, initialRulesRes, emailConnections] = await Promise.all([
    db
      .from('playbooks')
      .select('*')
      .eq('workspace_id', workspace.id)
      .order('created_at', { ascending: true }),
    db
      .from('reminder_rules')
      .select('playbook_id, offset_days, sort_order')
      .eq('workspace_id', workspace.id)
      .order('sort_order', { ascending: true }),
    loadWorkspaceEmailConnections(db, workspace),
  ]);

  let playbooksRes = initialPlaybooksRes;
  let rulesRes = initialRulesRes;

  let rawPlaybooks = (playbooksRes.data ?? []) as PlaybookRow[];

  if (rawPlaybooks.length === 0) {
    await ensureWorkspaceDefaultsSeeded(
      db,
      workspace.id,
      workspace.company_name,
      workspace.reply_to_email
    );
    [playbooksRes, rulesRes] = await Promise.all([
      db
        .from('playbooks')
        .select('*')
        .eq('workspace_id', workspace.id)
        .order('created_at', { ascending: true }),
      db
        .from('reminder_rules')
        .select('playbook_id, offset_days, sort_order')
        .eq('workspace_id', workspace.id)
        .order('sort_order', { ascending: true }),
    ]);
    rawPlaybooks = (playbooksRes.data ?? []) as PlaybookRow[];
  }

  // Hydrate cadence_days from reminder_rules whenever column is absent/empty in legacy DB schema
  const offsetsByPlaybook = new Map<string, number[]>();
  for (const r of (rulesRes.data ?? []) as Array<{
    playbook_id: string | null;
    offset_days: number;
  }>) {
    if (!r.playbook_id) continue;
    const list = offsetsByPlaybook.get(r.playbook_id) ?? [];
    list.push(r.offset_days);
    offsetsByPlaybook.set(r.playbook_id, list);
  }

  const hydratedPlaybooks: PlaybookRow[] =
    rawPlaybooks.length > 0
      ? rawPlaybooks.map((pb) => {
          if (Array.isArray(pb.cadence_days) && pb.cadence_days.length > 0) {
            return pb;
          }
          const fromRules = offsetsByPlaybook.get(pb.id);
          if (fromRules && fromRules.length > 0) {
            return {
              ...pb,
              cadence_days: [...fromRules].sort((a, b) => a - b),
            };
          }
          return {
            ...pb,
            cadence_days: [
              ...(DEFAULT_CADENCE_BY_PLAYBOOK[pb.playbook_type] ?? [0, 7, 15]),
            ],
          };
        })
      : buildSynthesizedPlaybooks(workspace.id);

  const hasValidFallbackSender = Boolean(
    workspace.sender_name?.trim() && workspace.reply_to_email?.trim()
  );

  return (
    <AppShell workspace={workspace} userEmail={userEmail} isDemoMode={false}>
      <PlaybooksClient
        initialPlaybooks={hydratedPlaybooks}
        emailConnections={emailConnections}
        hasValidFallbackSender={hasValidFallbackSender}
        planTier={workspace.plan_tier}
      />
    </AppShell>
  );
}
