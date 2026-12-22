import { NextResponse } from 'next/server';
import { getServerEnv } from '@/lib/env';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { timingSafeEqualStr } from '@/lib/security/tokens';

export const maxDuration = 30;

export async function GET(request: Request) {
  const env = getServerEnv();
  const authHeader = request.headers.get('authorization') ?? '';
  if (!timingSafeEqualStr(authHeader, `Bearer ${env.CRON_SECRET}`)) {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  }

  const admin = createSupabaseAdmin();
  const now = new Date();
  const soon = new Date(now.getTime() + 60 * 60_000);
  let created = 0;

  const { data: calls } = await admin
    .from('scheduled_calls')
    .select('id, workspace_id, subject, starts_at')
    .eq('status', 'scheduled')
    .gte('starts_at', now.toISOString())
    .lte('starts_at', soon.toISOString());

  for (const c of calls ?? []) {
    const { error } = await admin.from('notifications').insert({
      workspace_id: c.workspace_id,
      type: 'call_reminder',
      title: `Appel à venir : ${c.subject}`,
      body: `Prévu à ${new Intl.DateTimeFormat('fr-FR', { timeStyle: 'short' }).format(
        new Date(c.starts_at)
      )}`,
      href: '/agenda',
      dedupe_key: `call-rem:${c.id}`,
    });
    if (!error) created++;
  }

  const { data: notes } = await admin
    .from('meeting_notes')
    .select('id, workspace_id, title, remind_at')
    .eq('status', 'open')
    .not('remind_at', 'is', null)
    .gte('remind_at', now.toISOString())
    .lte('remind_at', soon.toISOString());

  for (const n of notes ?? []) {
    const { error } = await admin.from('notifications').insert({
      workspace_id: n.workspace_id,
      type: 'note_reminder',
      title: `Rappel note : ${n.title || 'Pense-bête'}`,
      href: '/rdv',
      dedupe_key: `note-rem:${n.id}`,
    });
    if (!error) created++;
  }

  return NextResponse.json({ ok: true, remindersCreated: created });
}
