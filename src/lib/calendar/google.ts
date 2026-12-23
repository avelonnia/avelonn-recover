import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { decryptSecret, encryptSecret } from '@/lib/security/encryption';

interface StoredCalendarCredentials {
  access_token: string;
  refresh_token?: string | null;
  expires_at?: string | null;
}

export interface CalendarConnectionPublic {
  id: string;
  provider: 'google' | 'microsoft';
  account_email: string;
  status: 'connected' | 'pending' | 'error';
  sync_busy: boolean;
  create_events: boolean;
  last_synced_at: string | null;
}

export function getGoogleCalendarOAuthConfig() {
  const clientId = (
    process.env.GOOGLE_CALENDAR_CLIENT_ID ||
    process.env.GOOGLE_MAIL_CLIENT_ID ||
    ''
  ).trim();
  const clientSecret = (
    process.env.GOOGLE_CALENDAR_CLIENT_SECRET ||
    process.env.GOOGLE_MAIL_CLIENT_SECRET ||
    ''
  ).trim();
  const enabled =
    process.env.NEXT_PUBLIC_ENABLE_GCAL_OAUTH === 'true' ||
    process.env.NEXT_PUBLIC_ENABLE_CALENDAR_OAUTH === 'true' ||
    process.env.NEXT_PUBLIC_ENABLE_GMAIL_OAUTH === 'true' ||
    Boolean(clientId && clientSecret);

  return { enabled, clientId, clientSecret };
}

export async function getValidGoogleCalendarToken(workspaceId: string): Promise<{
  accessToken: string;
  syncBusy: boolean;
  createEvents: boolean;
  connectionId: string;
} | null> {
  const admin = createSupabaseAdmin();
  const { data: conn } = await admin
    .from('calendar_connections')
    .select('id, status, encrypted_credentials, sync_busy, create_events')
    .eq('workspace_id', workspaceId)
    .eq('provider', 'google')
    .eq('status', 'connected')
    .maybeSingle();

  if (!conn || !conn.encrypted_credentials) return null;

  let creds: StoredCalendarCredentials;
  try {
    creds = JSON.parse(decryptSecret(conn.encrypted_credentials)) as StoredCalendarCredentials;
  } catch {
    return null;
  }

  if (!creds.access_token) return null;

  const expiresAtMs = creds.expires_at ? new Date(creds.expires_at).getTime() : 0;
  const isExpiringSoon = !expiresAtMs || expiresAtMs - Date.now() < 120_000;

  if (!isExpiringSoon) {
    return {
      accessToken: creds.access_token,
      syncBusy: Boolean(conn.sync_busy),
      createEvents: Boolean(conn.create_events),
      connectionId: conn.id,
    };
  }

  if (!creds.refresh_token) {
    return {
      accessToken: creds.access_token,
      syncBusy: Boolean(conn.sync_busy),
      createEvents: Boolean(conn.create_events),
      connectionId: conn.id,
    };
  }

  const { clientId, clientSecret } = getGoogleCalendarOAuthConfig();
  if (!clientId || !clientSecret) return null;

  try {
    const refreshRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: creds.refresh_token,
        grant_type: 'refresh_token',
      }),
    });

    if (!refreshRes.ok) {
      await admin
        .from('calendar_connections')
        .update({ status: 'error' })
        .eq('id', conn.id);
      return null;
    }

    const refreshed = (await refreshRes.json()) as {
      access_token?: string;
      expires_in?: number;
    };
    if (!refreshed.access_token) return null;

    const updatedCreds: StoredCalendarCredentials = {
      access_token: refreshed.access_token,
      refresh_token: creds.refresh_token,
      expires_at: new Date(
        Date.now() + (refreshed.expires_in ?? 3500) * 1000
      ).toISOString(),
    };

    await admin
      .from('calendar_connections')
      .update({
        encrypted_credentials: encryptSecret(JSON.stringify(updatedCreds)),
        last_synced_at: new Date().toISOString(),
      })
      .eq('id', conn.id);

    return {
      accessToken: refreshed.access_token,
      syncBusy: Boolean(conn.sync_busy),
      createEvents: Boolean(conn.create_events),
      connectionId: conn.id,
    };
  } catch {
    return null;
  }
}

export async function fetchGoogleCalendarBusySlots(
  workspaceId: string,
  timeMinIso: string,
  timeMaxIso: string
): Promise<Array<{ start: number; end: number }>> {
  const tokenInfo = await getValidGoogleCalendarToken(workspaceId);
  if (!tokenInfo || !tokenInfo.syncBusy) return [];

  try {
    const res = await fetch('https://www.googleapis.com/calendar/v3/freeBusy', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenInfo.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        timeMin: timeMinIso,
        timeMax: timeMaxIso,
        items: [{ id: 'primary' }],
      }),
    });
    if (!res.ok) return [];

    const data = (await res.json()) as {
      calendars?: { primary?: { busy?: Array<{ start: string; end: string }> } };
    };
    const busyList = data.calendars?.primary?.busy ?? [];
    return busyList
      .map((item) => ({
        start: new Date(item.start).getTime(),
        end: new Date(item.end).getTime(),
      }))
      .filter((item) => Number.isFinite(item.start) && Number.isFinite(item.end));
  } catch {
    return [];
  }
}

export async function createGoogleCalendarEvent(
  workspaceId: string,
  params: {
    summary: string;
    description?: string | null;
    startsAt: string;
    endsAt: string;
    attendeeEmail?: string | null;
    attendeeName?: string | null;
    timeZone?: string;
  }
): Promise<string | null> {
  const tokenInfo = await getValidGoogleCalendarToken(workspaceId);
  if (!tokenInfo || !tokenInfo.createEvents) return null;

  try {
    const attendees = params.attendeeEmail
      ? [
          {
            email: params.attendeeEmail,
            displayName: params.attendeeName || undefined,
          },
        ]
      : undefined;

    const sendUpdates = attendees ? 'all' : 'none';
    const res = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events?sendUpdates=${sendUpdates}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenInfo.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          summary: params.summary,
          description: params.description || undefined,
          start: {
            dateTime: params.startsAt,
            timeZone: params.timeZone || 'Europe/Paris',
          },
          end: {
            dateTime: params.endsAt,
            timeZone: params.timeZone || 'Europe/Paris',
          },
          attendees,
        }),
      }
    );

    if (!res.ok) return null;
    const created = (await res.json()) as { id?: string };

    const admin = createSupabaseAdmin();
    await admin
      .from('calendar_connections')
      .update({ last_synced_at: new Date().toISOString() })
      .eq('id', tokenInfo.connectionId);

    return created.id ?? null;
  } catch {
    return null;
  }
}
