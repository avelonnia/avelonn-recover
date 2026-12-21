import 'server-only';
import { getServerEnv } from '@/lib/env';

export interface SendResendParams {
  senderLabel: string;
  replyTo: string;
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  text: string;
  html: string;
  idempotencyKey?: string;
  unsubscribeUrl?: string | null;
}

export async function sendViaResend(params: SendResendParams): Promise<{ ok: true; id: string | null } | { ok: false; status: number }> {
  const env = getServerEnv();
  const cleanLabel = params.senderLabel.replace(/[<>\r\n]/g, '').trim() || 'Avelonn Recover';
  const fromMatch = env.RESEND_FROM_EMAIL.match(/<([^>]+)>/);
  const fromEmail = fromMatch ? `${cleanLabel} <${fromMatch[1]}>` : env.RESEND_FROM_EMAIL;

  const headers: Record<string, string> = {
    Authorization: `Bearer ${env.RESEND_API_KEY}`,
    'Content-Type': 'application/json',
  };
  if (params.idempotencyKey) {
    headers['Idempotency-Key'] = params.idempotencyKey;
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers,
    signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({
      from: fromEmail,
      to: params.to,
      cc: params.cc?.length ? params.cc : undefined,
      bcc: params.bcc?.length ? params.bcc : undefined,
      reply_to: params.replyTo,
      subject: params.subject,
      text: params.text,
      html: params.html,
      headers: params.unsubscribeUrl
        ? {
            'List-Unsubscribe': `<${params.unsubscribeUrl}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
          }
        : undefined,
    }),
  });

  if (!res.ok) {
    return { ok: false, status: res.status };
  }

  const data = (await res.json()) as { id?: string };
  return { ok: true, id: data.id ?? null };
}
