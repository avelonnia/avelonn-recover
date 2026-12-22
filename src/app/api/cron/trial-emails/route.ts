import { NextResponse } from 'next/server';
import { getServerEnv } from '@/lib/env';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { processTrialOnboardingEmails } from '@/lib/recover/trial-onboarding-emails';
import { timingSafeEqualStr } from '@/lib/security/tokens';

export const maxDuration = 60;

export async function GET(request: Request) {
  const env = getServerEnv();
  const authHeader = request.headers.get('authorization') ?? '';
  if (!timingSafeEqualStr(authHeader, `Bearer ${env.CRON_SECRET}`)) {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  }

  const admin = createSupabaseAdmin();
  const { data: workspaces } = await admin
    .from('workspaces')
    .select('*')
    .eq('plan_tier', 'TRIAL');

  let sent = 0;
  for (const ws of workspaces ?? []) {
    try {
      sent += await processTrialOnboardingEmails(admin, ws);
    } catch {
      // Non-blocking
    }
  }

  return NextResponse.json({ ok: true, onboardingEmailsSent: sent });
}
