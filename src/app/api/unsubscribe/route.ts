import { NextResponse } from 'next/server';
import { getServerEnv } from '@/lib/env';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { verifyUnsubscribeToken } from '@/lib/security/tokens';

export async function POST(request: Request) {
  const env = getServerEnv();
  const url = new URL(request.url);
  const token = url.searchParams.get('t') ?? '';

  const contactId = verifyUnsubscribeToken(token, env.UNSUBSCRIBE_SECRET);
  if (!contactId) return NextResponse.json({ error: 'INVALID_TOKEN' }, { status: 400 });

  const admin = createSupabaseAdmin();
  await admin
    .from('contacts')
    .update({ unsubscribed_marketing: true, unsubscribed_at: new Date().toISOString() })
    .eq('id', contactId);

  return NextResponse.json({ ok: true });
}
