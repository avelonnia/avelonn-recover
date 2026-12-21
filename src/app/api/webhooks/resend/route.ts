import { NextResponse } from 'next/server';
import { getServerEnv } from '@/lib/env';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { verifySvixSignature } from '@/lib/security/tokens';

export async function POST(request: Request) {
  const env = getServerEnv();
  const rawBody = await request.text();

  const valid = verifySvixSignature({
    rawBody,
    svixId: request.headers.get('svix-id'),
    svixTimestamp: request.headers.get('svix-timestamp'),
    svixSignature: request.headers.get('svix-signature'),
    secret: env.RESEND_WEBHOOK_SECRET,
  });
  if (!valid) return NextResponse.json({ error: 'INVALID_SIGNATURE' }, { status: 401 });

  const event = JSON.parse(rawBody) as { type?: string; data?: { email_id?: string } };
  const messageId = event.data?.email_id;
  if (!messageId) return NextResponse.json({ ok: true });

  const admin = createSupabaseAdmin();
  const nowIso = new Date().toISOString();

  const statusMap: Record<string, string> = {
    'email.delivered': 'DELIVERED',
    'email.opened': 'OPENED',
    'email.bounced': 'BOUNCED',
    'email.complained': 'COMPLAINED',
  };
  const mappedStatus = event.type ? statusMap[event.type] : undefined;
  if (!mappedStatus) return NextResponse.json({ ok: true });

  const updatePayload: Record<string, string> = { status: mappedStatus };
  if (mappedStatus === 'DELIVERED') updatePayload.delivered_at = nowIso;
  if (mappedStatus === 'OPENED') updatePayload.opened_at = nowIso;
  if (mappedStatus === 'BOUNCED' || mappedStatus === 'COMPLAINED') updatePayload.bounced_at = nowIso;

  const { data: logRow } = await admin
    .from('reminder_logs')
    .update(updatePayload)
    .eq('resend_message_id', messageId)
    .select('receivable_id')
    .maybeSingle();

  if (logRow?.receivable_id && (mappedStatus === 'BOUNCED' || mappedStatus === 'COMPLAINED')) {
    const { data: rec } = await admin
      .from('receivables')
      .select('contact_id')
      .eq('id', logRow.receivable_id)
      .maybeSingle();

    if (rec?.contact_id) {
      await admin.from('contacts').update({ email_bounced: true }).eq('id', rec.contact_id);
      await admin
        .from('reminder_logs')
        .update({ status: 'CANCELLED', skip_reason: mappedStatus })
        .eq('receivable_id', logRow.receivable_id)
        .in('status', ['DRAFT_REVIEW', 'QUEUED']);
    }
  }

  return NextResponse.json({ ok: true });
}
