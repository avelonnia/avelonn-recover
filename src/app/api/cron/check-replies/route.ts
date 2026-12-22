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
  const { data: connections } = await admin
    .from('email_connections')
    .select('id, workspace_id, sender_email')
    .eq('imap_sync_enabled', true)
    .eq('status', 'CONNECTED');

  return NextResponse.json({ ok: true, checkedInboxes: (connections ?? []).length });
}
