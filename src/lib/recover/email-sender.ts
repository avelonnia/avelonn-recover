import 'server-only';
import nodemailer from 'nodemailer';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getServerEnv } from '@/lib/env';
import { decryptSecret } from '@/lib/security/encryption';
import { sendViaResend } from '@/lib/recover/resend-sender';

export interface WorkspaceEmailParams {
  workspaceId: string;
  admin: SupabaseClient;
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

export async function sendViaCustomSmtp(params: {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  fromName: string;
  fromEmail: string;
  replyTo: string;
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  text: string;
  html: string;
  unsubscribeUrl?: string | null;
}): Promise<{ ok: true; id: string | null } | { ok: false; status: number }> {
  try {
    const transporter = nodemailer.createTransport({
      host: params.host,
      port: params.port,
      secure: params.secure,
      auth: {
        user: params.user,
        pass: params.password,
      },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });

    const cleanLabel = params.fromName.replace(/[<>\r\n]/g, '').trim() || 'Avelonn Recover';
    const info = await transporter.sendMail({
      from: `"${cleanLabel}" <${params.fromEmail}>`,
      to: params.to.join(', '),
      cc: params.cc?.length ? params.cc.join(', ') : undefined,
      bcc: params.bcc?.length ? params.bcc.join(', ') : undefined,
      replyTo: params.replyTo,
      subject: params.subject,
      text: params.text,
      html: params.html,
      headers: params.unsubscribeUrl
        ? {
            'List-Unsubscribe': `<${params.unsubscribeUrl}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
          }
        : undefined,
    });

    return { ok: true, id: info.messageId ?? null };
  } catch (err) {
    console.error('[smtp-sender] failed:', err instanceof Error ? err.message : 'unknown');
    return { ok: false, status: 502 };
  }
}

export async function sendWorkspaceEmail(
  params: WorkspaceEmailParams
): Promise<{ ok: true; id: string | null; channelUsed: string } | { ok: false; status: number }> {
  const { data: conn } = await params.admin
    .from('email_connections')
    .select('*')
    .eq('workspace_id', params.workspaceId)
    .maybeSingle();

  if (
    conn &&
    conn.is_active &&
    conn.channel_type === 'SMTP' &&
    conn.smtp_host &&
    conn.smtp_port &&
    conn.smtp_user &&
    conn.smtp_password_encrypted &&
    conn.sender_email
  ) {
    try {
      const password = decryptSecret(conn.smtp_password_encrypted);
      const smtpRes = await sendViaCustomSmtp({
        host: conn.smtp_host,
        port: conn.smtp_port,
        secure: Boolean(conn.smtp_secure),
        user: conn.smtp_user,
        password,
        fromName: conn.sender_name || params.senderLabel,
        fromEmail: conn.sender_email,
        replyTo: conn.reply_to_email || params.replyTo,
        to: params.to,
        cc: params.cc,
        bcc: params.bcc,
        subject: params.subject,
        text: params.text,
        html: params.html,
        unsubscribeUrl: params.unsubscribeUrl,
      });
      if (smtpRes.ok) {
        return { ok: true, id: smtpRes.id, channelUsed: 'SMTP' };
      }
      // Fallback cleanly to platform channel if workspace SMTP fails temporarily
      console.warn('[email-sender] custom SMTP failed, falling back to platform channel');
    } catch {
      console.warn('[email-sender] decrypt or SMTP error, falling back to platform channel');
    }
  }

  // Verified Custom Domain via Resend
  if (
    conn &&
    conn.is_active &&
    conn.channel_type === 'CUSTOM_DOMAIN' &&
    conn.domain_status === 'VERIFIED' &&
    conn.sender_email
  ) {
    const env = getServerEnv();
    const cleanLabel = (conn.sender_name || params.senderLabel).replace(/[<>\r\n]/g, '').trim() || 'Avelonn Recover';
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
        ...(params.idempotencyKey ? { 'Idempotency-Key': params.idempotencyKey } : {}),
      },
      signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({
        from: `${cleanLabel} <${conn.sender_email}>`,
        to: params.to,
        cc: params.cc?.length ? params.cc : undefined,
        bcc: params.bcc?.length ? params.bcc : undefined,
        reply_to: conn.reply_to_email || params.replyTo,
        subject: params.subject,
        text: params.text,
        html: params.html,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { id?: string };
      return { ok: true, id: data.id ?? null, channelUsed: 'CUSTOM_DOMAIN' };
    }
  }

  const fallback = await sendViaResend({
    senderLabel: conn?.sender_name || params.senderLabel,
    replyTo: conn?.reply_to_email || params.replyTo,
    to: params.to,
    cc: params.cc,
    bcc: params.bcc,
    subject: params.subject,
    text: params.text,
    html: params.html,
    idempotencyKey: params.idempotencyKey,
    unsubscribeUrl: params.unsubscribeUrl,
  });

  if (!fallback.ok) return { ok: false, status: fallback.status };
  return { ok: true, id: fallback.id, channelUsed: 'PLATFORM' };
}
