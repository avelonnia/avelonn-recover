import { AppShell } from '@/components/layout/AppShell';
import {
  DashboardClient,
  type DashboardDraftLog,
  type DashboardReceivable,
  type FollowupStat,
} from '@/components/dashboard/DashboardClient';
import { createClient } from '@/lib/supabase/server';
import { requireWorkspaceContext } from '@/lib/supabase/workspace-loader';
import { buildDemoDataset } from '@/lib/demo-data';
import { loadWorkspaceEmailConnections } from '@/lib/email/connections';
import { todayInTimezoneISO } from '@/lib/billing/dates';
import type { ContactRow, PlaybookRow, ReceivableRow, ReminderLogRow } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function DashboardPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string }>;
}) {
  const sp = searchParams ? await searchParams : undefined;
  const initialSearchQuery = sp?.q ?? '';
  const { workspace, userEmail, isDemo, hasUsedTrialForDemoEmail } = await requireWorkspaceContext();

  if (isDemo) {
    const demo = buildDemoDataset(userEmail, workspace.company_name);
    return (
      <AppShell
        workspace={workspace}
        userEmail={userEmail}
        isDemoMode
        hasUsedTrialForDemoEmail={hasUsedTrialForDemoEmail}
      >
        <DashboardClient
          workspace={workspace}
          todayISO={demo.todayISO}
          playbooks={demo.playbooks}
          initialReceivables={demo.receivables}
          initialDraftLogs={demo.draftLogs}
          problemLogsByReceivable={demo.problemLogsByReceivable}
          followupStatsByReceivable={demo.sentFollowupCountsByReceivable}
          emailConnections={demo.emailConnections}
          initialSearchQuery={initialSearchQuery}
          hasCustomEmailOrVerifiedReplyTo
          hasAnyDocument
          hasSentReminder
          initialHandledTodayCount={3}
          isDemoMode
          isDemo
        />
      </AppShell>
    );
  }

  const supabase = await createClient();
  const todayISO = todayInTimezoneISO(workspace.reminder_timezone);

  const [
    { data: playbooks },
    { data: receivables },
    { data: allLogs },
    emailConnections,
    { count: quickDocsCount },
    { count: meetingNotesCount },
  ] = await Promise.all([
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
      .in('status', ['SENT', 'DELIVERED', 'OPENED', 'DRAFT_REVIEW', 'BOUNCED', 'COMPLAINED', 'FAILED'])
      .order('created_at', { ascending: false }),
    loadWorkspaceEmailConnections(supabase, workspace),
    supabase
      .from('quick_documents')
      .select('id', { count: 'exact', head: true })
      .eq('workspace_id', workspace.id),
    supabase
      .from('meeting_notes')
      .select('id', { count: 'exact', head: true })
      .eq('workspace_id', workspace.id),
  ]);

  const hydratedReceivables: DashboardReceivable[] = (receivables ?? []).map((row) => {
    const rawContact = row.contacts;
    const contact = Array.isArray(rawContact) ? rawContact[0] : rawContact;
    return {
      ...(row as unknown as ReceivableRow),
      contact: (contact as ContactRow) ?? null,
    };
  });

  const recMap = new Map(hydratedReceivables.map((r) => [r.id, r]));
  const typedLogs = (allLogs ?? []) as ReminderLogRow[];

  const draftLogs: DashboardDraftLog[] = typedLogs
    .filter((l) => l.status === 'DRAFT_REVIEW' && Boolean(l.receivable_id))
    .map((log) => ({
      ...log,
      receivable: log.receivable_id ? recMap.get(log.receivable_id) ?? null : null,
    }));

  const problemLogsByReceivable: Record<string, ReminderLogRow> = {};
  const followupStatsByReceivable: Record<string, FollowupStat> = {};
  let hasSentReminder = false;
  let handledTodayCount = 0;

  for (const log of typedLogs) {
    if (!log.receivable_id) continue;
    if (log.status === 'SENT' || log.status === 'DELIVERED' || log.status === 'OPENED') {
      hasSentReminder = true;
      const existing = followupStatsByReceivable[log.receivable_id] ?? {
        sentCount: 0,
        lastSentAt: null,
      };
      existing.sentCount += 1;
      const candidateAt = log.sent_at ?? log.created_at;
      if (!existing.lastSentAt || candidateAt > existing.lastSentAt) {
        existing.lastSentAt = candidateAt;
      }
      followupStatsByReceivable[log.receivable_id] = existing;

      if (candidateAt.slice(0, 10) === todayISO) {
        handledTodayCount += 1;
      }
    } else if (
      (log.status === 'BOUNCED' || log.status === 'COMPLAINED' || log.status === 'FAILED') &&
      !problemLogsByReceivable[log.receivable_id]
    ) {
      problemLogsByReceivable[log.receivable_id] = log;
    }
  }

  for (const rec of hydratedReceivables) {
    if (rec.paid_at && rec.paid_at.slice(0, 10) === todayISO) {
      handledTodayCount += 1;
    }
  }

  const hasCustomEmailOrVerifiedReplyTo = Boolean(
    emailConnections.some((c) => c.channel_type !== 'PLATFORM' && c.status === 'CONNECTED') ||
      (workspace.sender_name?.trim() &&
        (workspace.response_notification_email?.trim() || workspace.reply_to_email?.trim()))
  );
  const hasAnyDocument =
    hydratedReceivables.length > 0 || (quickDocsCount ?? 0) > 0 || (meetingNotesCount ?? 0) > 0;

  return (
    <AppShell workspace={workspace} userEmail={userEmail} isDemoMode={false}>
      <DashboardClient
        workspace={workspace}
        todayISO={todayISO}
        playbooks={(playbooks ?? []) as PlaybookRow[]}
        initialReceivables={hydratedReceivables}
        initialDraftLogs={draftLogs}
        problemLogsByReceivable={problemLogsByReceivable}
        followupStatsByReceivable={followupStatsByReceivable}
        emailConnections={emailConnections}
        initialSearchQuery={initialSearchQuery}
        hasCustomEmailOrVerifiedReplyTo={hasCustomEmailOrVerifiedReplyTo}
        hasAnyDocument={hasAnyDocument}
        hasSentReminder={hasSentReminder}
        initialHandledTodayCount={handledTodayCount}
        isDemoMode={false}
        isDemo={false}
      />
    </AppShell>
  );
}
