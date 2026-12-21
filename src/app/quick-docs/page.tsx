import { AppShell } from '@/components/layout/AppShell';
import { QuickDocsClient, type QuickDocFollowupInfo } from '@/components/quick-docs/QuickDocsClient';
import { createClient } from '@/lib/supabase/server';
import { requireWorkspaceContext } from '@/lib/supabase/workspace-loader';
import { buildDemoDataset } from '@/lib/demo-data';
import type { ContactRow, QuickDocumentRow, ReceivableRow, ReminderLogRow } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function QuickDocsPage() {
  const { workspace, userEmail, isDemo, hasUsedTrialForDemoEmail } = await requireWorkspaceContext();

  if (isDemo) {
    const demo = buildDemoDataset(userEmail, workspace.company_name);
    const followupByReceivableId: Record<string, QuickDocFollowupInfo> = {};
    for (const r of demo.receivables) {
      const stat = demo.sentFollowupCountsByReceivable[r.id];
      const hasDraft = demo.draftLogs.some((d) => d.receivable_id === r.id);
      followupByReceivableId[r.id] = {
        sentCount: stat?.sentCount ?? 0,
        hasDraftPending: hasDraft,
        receivableStatus: r.status,
      };
    }
    const contactsById: Record<string, ContactRow> = {};
    for (const c of demo.contacts) {
      contactsById[c.id] = c;
    }

    return (
      <AppShell
        workspace={workspace}
        userEmail={userEmail}
        isDemoMode
        hasUsedTrialForDemoEmail={hasUsedTrialForDemoEmail}
      >
        <QuickDocsClient
          workspace={workspace}
          initialDocs={demo.quickDocs}
          followupByReceivableId={followupByReceivableId}
          contactsById={contactsById}
          isDemoMode
          isDemo
        />
      </AppShell>
    );
  }

  const supabase = await createClient();
  const [{ data: docs }, { data: receivables }, { data: logs }, { data: contacts }] = await Promise.all([
    supabase
      .from('quick_documents')
      .select('*')
      .eq('workspace_id', workspace.id)
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('receivables')
      .select('id, status')
      .eq('workspace_id', workspace.id),
    supabase
      .from('reminder_logs')
      .select('receivable_id, status')
      .eq('workspace_id', workspace.id)
      .in('status', ['SENT', 'DELIVERED', 'OPENED', 'DRAFT_REVIEW']),
    supabase
      .from('contacts')
      .select('*')
      .eq('workspace_id', workspace.id),
  ]);

  const followupByReceivableId: Record<string, QuickDocFollowupInfo> = {};
  for (const r of (receivables ?? []) as Array<Pick<ReceivableRow, 'id' | 'status'>>) {
    followupByReceivableId[r.id] = {
      sentCount: 0,
      hasDraftPending: false,
      receivableStatus: r.status,
    };
  }
  for (const l of (logs ?? []) as Array<Pick<ReminderLogRow, 'receivable_id' | 'status'>>) {
    if (!l.receivable_id) continue;
    const cur = followupByReceivableId[l.receivable_id];
    if (!cur) continue;
    if (l.status === 'DRAFT_REVIEW') {
      cur.hasDraftPending = true;
    } else {
      cur.sentCount += 1;
    }
  }

  const contactsById: Record<string, ContactRow> = {};
  for (const c of (contacts ?? []) as ContactRow[]) {
    contactsById[c.id] = c;
  }

  return (
    <AppShell workspace={workspace} userEmail={userEmail} isDemoMode={false}>
      <QuickDocsClient
        workspace={workspace}
        initialDocs={(docs ?? []) as QuickDocumentRow[]}
        followupByReceivableId={followupByReceivableId}
        contactsById={contactsById}
        isDemoMode={false}
        isDemo={false}
      />
    </AppShell>
  );
}
