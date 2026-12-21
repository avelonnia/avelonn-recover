import { AppShell } from '@/components/layout/AppShell';
import { ScenariosClient } from '@/components/scenarios/ScenariosClient';
import { createClient } from '@/lib/supabase/server';
import { requireWorkspaceContext } from '@/lib/supabase/workspace-loader';
import { todayInTimezoneISO } from '@/lib/billing/dates';
import type { ContactRow, PlaybookRow, ReceivableRow, ReminderRuleRow } from '@/lib/types';
import type { DashboardReceivable } from '@/components/dashboard/DashboardClient';

export const dynamic = 'force-dynamic';

export default async function ScenariosPage() {
  const { workspace, userEmail } = await requireWorkspaceContext();
  const supabase = await createClient();

  const [{ data: playbooks }, { data: rules }, { data: recs }] = await Promise.all([
    supabase
      .from('playbooks')
      .select('*')
      .eq('workspace_id', workspace.id)
      .order('created_at', { ascending: true }),
    supabase
      .from('reminder_rules')
      .select('*')
      .eq('workspace_id', workspace.id)
      .order('sort_order', { ascending: true }),
    supabase
      .from('receivables')
      .select('*, contacts(*)')
      .eq('workspace_id', workspace.id)
      .limit(10),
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
    <AppShell workspace={workspace} userEmail={userEmail}>
      <ScenariosClient
        workspace={workspace}
        todayISO={todayInTimezoneISO(workspace.reminder_timezone)}
        playbooks={(playbooks ?? []) as PlaybookRow[]}
        initialRules={(rules ?? []) as ReminderRuleRow[]}
        sampleReceivables={sampleReceivables}
      />
    </AppShell>
  );
}
