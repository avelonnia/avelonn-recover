import { AppShell } from '@/components/layout/AppShell';
import { MeetingsClient } from '@/components/meetings/MeetingsClient';
import { createClient } from '@/lib/supabase/server';
import { requireWorkspaceContext } from '@/lib/supabase/workspace-loader';
import { buildDemoDataset } from '@/lib/demo-data';
import { todayInTimezoneISO } from '@/lib/billing/dates';
import type { ContactRow, MeetingNoteRow, ReceivableRow } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function MeetingsPage() {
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
        <MeetingsClient
          workspace={workspace}
          todayISO={demo.todayISO}
          initialNotes={demo.meetingNotes}
          initialContacts={demo.contacts}
          initialReceivables={demo.receivables}
          isDemoMode
        />
      </AppShell>
    );
  }

  const supabase = await createClient();
  const todayISO = todayInTimezoneISO(workspace.reminder_timezone);

  const [{ data: notes }, { data: contacts }, { data: receivables }] = await Promise.all([
    supabase
      .from('meeting_notes')
      .select('*')
      .eq('workspace_id', workspace.id)
      .order('meeting_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('contacts')
      .select('*')
      .eq('workspace_id', workspace.id)
      .order('display_name', { ascending: true })
      .limit(200),
    supabase
      .from('receivables')
      .select('*')
      .eq('workspace_id', workspace.id)
      .order('created_at', { ascending: false })
      .limit(100),
  ]);

  return (
    <AppShell workspace={workspace} userEmail={userEmail} isDemoMode={false}>
      <MeetingsClient
        workspace={workspace}
        todayISO={todayISO}
        initialNotes={(notes ?? []) as MeetingNoteRow[]}
        initialContacts={(contacts ?? []) as ContactRow[]}
        initialReceivables={(receivables ?? []) as ReceivableRow[]}
        isDemoMode={false}
      />
    </AppShell>
  );
}
