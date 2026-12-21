import { AppShell } from '@/components/layout/AppShell';
import {
  DashboardClient,
  type DashboardDraftLog,
  type DashboardReceivable,
} from '@/components/dashboard/DashboardClient';
import { createClient } from '@/lib/supabase/server';
import { requireWorkspaceContext } from '@/lib/supabase/workspace-loader';
import { buildDemoDataset } from '@/lib/demo-data';
import { todayInTimezoneISO } from '@/lib/billing/dates';
import type { ContactRow, PlaybookRow, ReceivableRow, ReminderLogRow } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const { workspace, userEmail, isDemo } = await requireWorkspaceContext();

  if (isDemo) {
    const demo = buildDemoDataset(userEmail, workspace.company_name);
    return (
      <AppShell workspace={workspace} userEmail={userEmail} isDemo>
        <DashboardClient
          workspace={workspace}
          isDemo
          todayISO={demo.todayISO}
          playbooks={demo.playbooks}
          receivables={demo.receivables}
          draftLogs={demo.draftLogs}
          problemLogsByReceivable={demo.problemLogsByReceivable}
        />
      </AppShell>
    );
  }

  const supabase = await createClient();

  const [{ data: playbooks }, { data: receivablesRaw }, { data: logsRaw }] = await Promise.all([
    supabase
      .from('playbooks')
      .select('*')
      .eq('workspace_id', workspace.id)
      .order('created_at', { ascending: true }),
    supabase
      .from('receivables')
      .select('*, contacts(*)')
      .eq('workspace_id', workspace.id)
      .order('due_date', { ascending: true }),
    supabase
      .from('reminder_logs')
      .select('*')
      .eq('workspace_id', workspace.id)
      .in('status', ['DRAFT_REVIEW', 'BOUNCED', 'COMPLAINED', 'FAILED'])
      .order('created_at', { ascending: false }),
  ]);

  const receivables: DashboardReceivable[] = (receivablesRaw ?? []).map((row) => {
    const rawContact = row.contacts;
    const contact = Array.isArray(rawContact) ? rawContact[0] : rawContact;
    return {
      ...(row as unknown as ReceivableRow),
      contact: (contact as ContactRow) ?? null,
    };
  });

  const recMap = new Map(receivables.map((r) => [r.id, r]));
  const draftLogs: DashboardDraftLog[] = [];
  const problemLogsByReceivable: Record<string, ReminderLogRow> = {};

  for (const log of (logsRaw ?? []) as ReminderLogRow[]) {
    if (log.status === 'DRAFT_REVIEW') {
      draftLogs.push({
        ...log,
        receivable: log.receivable_id ? recMap.get(log.receivable_id) ?? null : null,
      });
    } else if (log.receivable_id && !problemLogsByReceivable[log.receivable_id]) {
      problemLogsByReceivable[log.receivable_id] = log;
    }
  }

  const todayISO = todayInTimezoneISO(workspace.reminder_timezone);

  return (
    <AppShell workspace={workspace} userEmail={userEmail}>
      <DashboardClient
        workspace={workspace}
        todayISO={todayISO}
        playbooks={(playbooks ?? []) as PlaybookRow[]}
        receivables={receivables}
        draftLogs={draftLogs}
        problemLogsByReceivable={problemLogsByReceivable}
      />
    </AppShell>
  );
}
