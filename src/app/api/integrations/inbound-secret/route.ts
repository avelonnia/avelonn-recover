import { NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { createClient } from '@/lib/supabase/server';

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const newSecret = `whsec_${randomBytes(24).toString('hex')}`;
  const { data, error } = await supabase
    .from('workspaces')
    .update({ inbound_webhook_secret: newSecret })
    .eq('owner_id', user.id)
    .select('inbound_webhook_secret')
    .single();

  if (error || !data) {
    return NextResponse.json({ error: 'REGENERATE_FAILED' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, secret: data.inbound_webhook_secret });
}
