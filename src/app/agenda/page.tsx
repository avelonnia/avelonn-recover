import { AppShell } from '@/components/layout/AppShell';
import { AgendaClient } from '@/components/agenda/AgendaClient';
import { getAppUrl } from '@/lib/app-url';
import { createClient } from '@/lib/supabase/server';
import { requireWorkspaceContext } from '@/lib/supabase/workspace-loader';
import type { CalendarConnectionPublic } from '@/lib/calendar/google';
import type { BookingRow, BookingSettingsRow, ScheduledCallRow } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function AgendaPage() {
  const { workspace, userEmail, isDemo, hasUsedTrialForDemoEmail } = await requireWorkspaceContext();
  const appUrl = getAppUrl();

  let calls: ScheduledCallRow[] = [];
  let bookings: BookingRow[] = [];
  let settings: BookingSettingsRow | null = null;
  let calendarConnection: CalendarConnectionPublic | null = null;

  if (!isDemo) {
    const supabase = await createClient();
    const [{ data: c }, { data: b }, { data: s }, { data: cal }] = await Promise.all([
      supabase
        .from('scheduled_calls')
        .select('*')
        .eq('workspace_id', workspace.id)
        .order('starts_at', { ascending: true })
        .limit(100),
      supabase
        .from('bookings')
        .select('id, workspace_id, guest_name, guest_email, guest_phone, reason, starts_at, ends_at, status, created_at')
        .eq('workspace_id', workspace.id)
        .order('starts_at', { ascending: true })
        .limit(100),
      supabase
        .from('booking_settings')
        .select('*')
        .eq('workspace_id', workspace.id)
        .maybeSingle(),
      supabase
        .from('calendar_connections')
        .select('id, provider, account_email, status, sync_busy, create_events, last_synced_at')
        .eq('workspace_id', workspace.id)
        .eq('provider', 'google')
        .maybeSingle(),
    ]);
    calls = (c ?? []) as ScheduledCallRow[];
    bookings = (b ?? []) as BookingRow[];
    settings = (s as BookingSettingsRow | null) ?? null;
    calendarConnection = (cal as CalendarConnectionPublic | null) ?? null;
  }

  return (
    <AppShell
      workspace={workspace}
      userEmail={userEmail}
      isDemoMode={isDemo}
      hasUsedTrialForDemoEmail={hasUsedTrialForDemoEmail}
    >
      <AgendaClient
        initialCalls={calls}
        initialBookings={bookings}
        initialSettings={settings}
        initialCalendarConnection={calendarConnection}
        appUrl={appUrl}
        isDemoMode={isDemo}
      />
    </AppShell>
  );
}
