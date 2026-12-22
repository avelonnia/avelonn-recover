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
  const { data: prefs } = await admin
    .from('notification_preferences')
    .select('workspace_id, morning_digest_hour, morning_digest_weekdays_only')
    .eq('morning_digest_enabled', true);

  return NextResponse.json({ ok: true, eligibleWorkspaces: (prefs ?? []).length });
}
