import { AppShell } from '@/components/layout/AppShell';
import { ScenariosClient } from '@/components/scenarios/ScenariosClient';
import { requireWorkspaceContext } from '@/lib/supabase/workspace-loader';
import { ensureWorkspaceDefaultsSeeded } from '@/lib/supabase/bootstrap';
import { buildDemoDataset } from '@/lib/demo-data';
import { loadWorkspaceEmailConnections } from '@/lib/email/connections';
import { todayInTimezoneISO } from '@/lib/billing/dates';
import type { ContactRow, PlaybookRow, ReceivableRow, ReminderRuleRow } from '@/lib/types';
import type { DashboardReceivable } from '@/components/dashboard/DashboardClient';

export const dynamic = 'force-dynamic';

export default async function ScenariosPage() {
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
        <ScenariosClient
          workspace={workspace}
          todayISO={demo.todayISO}
          playbooks={demo.playbooks}
          initialRules={demo.rules}
          sampleReceivables={demo.receivables}
          emailConnections={demo.emailConnections}
          isDemo
        />
      </AppShell>
    );
  }

  let [playbooksRes, rulesRes] = await Promise.all([
    db
      .from('playbooks')
      .select('*')
      .eq('workspace_id', workspace.id)
      .order('created_at', { ascending: true }),
    db
      .from('reminder_rules')
      .select('*')
      .eq('workspace_id', workspace.id)
      .order('sort_order', { ascending: true }),
  ]);

  if ((playbooksRes.data ?? []).length === 0 || (rulesRes.data ?? []).length === 0) {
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
        .select('*')
        .eq('workspace_id', workspace.id)
        .order('sort_order', { ascending: true }),
    ]);
  }

  const [{ data: recs }, emailConnections] = await Promise.all([
    db
      .from('receivables')
      .select('*, contacts(*)')
      .eq('workspace_id', workspace.id)
      .limit(10),
    loadWorkspaceEmailConnections(db, workspace),
  ]);

  const sampleReceivables: DashboardReceivable[] = (recs ?? []).map((row) => {
    const rawContact = row.contacts;
    const contact = Array.isArray(rawContact) ? rawContact[0] : rawContact;
    return {
      ...(row as unknown as ReceivableRow),
      contact: (contact as ContactRow) ?? null,
    };
  });

  return (
    <AppShell workspace={workspace} userEmail={userEmail} isDemoMode={false}>
      <ScenariosClient
        workspace={workspace}
        todayISO={todayInTimezoneISO(workspace.reminder_timezone)}
        playbooks={(playbooksRes.data ?? []) as PlaybookRow[]}
        initialRules={(rulesRes.data ?? []) as ReminderRuleRow[]}
        sampleReceivables={sampleReceivables}
        emailConnections={emailConnections}
      />
    </AppShell>
  );
}
