import 'server-only';
import nodemailer from 'nodemailer';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getServerEnv } from '@/lib/env';
import { decryptSecret, encryptSecret } from '@/lib/security/encryption';
import { sendViaResend } from '@/lib/recover/resend-sender';

export interface WorkspaceEmailParams {
  workspaceId: string;
  admin: SupabaseClient;
  emailConnectionId?: string | null;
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

async function getValidGoogleAccessToken(
  admin: SupabaseClient,
  conn: Record<string, unknown>
): Promise<string | null> {
  const encryptedAccess = conn.oauth_access_token_encrypted as string | null;
  const encryptedRefresh = conn.oauth_refresh_token_encrypted as string | null;
  const expiresAt = conn.oauth_expires_at ? new Date(String(conn.oauth_expires_at)).getTime() : 0;

  if (encryptedAccess && expiresAt > Date.now() + 60_000) {
    return decryptSecret(encryptedAccess);
  }
  if (!encryptedRefresh) {
    return encryptedAccess ? decryptSecret(encryptedAccess) : null;
  }

  const clientId = process.env.GOOGLE_MAIL_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_MAIL_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;

  const refreshToken = decryptSecret(encryptedRefresh);
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) return null;

  await admin
    .from('email_connections')
    .update({
      oauth_access_token_encrypted: encryptSecret(data.access_token),
      oauth_expires_at: new Date(Date.now() + (data.expires_in ?? 3500) * 1000).toISOString(),
    })
    .eq('id', conn.id);

  return data.access_token;
}

async function sendViaGmailApi(params: {
  accessToken: string;
  fromName: string;
  fromEmail: string;
  replyTo: string;
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  text: string;
  html: string;
}): Promise<{ ok: true; id: string | null } | { ok: false; status: number }> {
  const cleanLabel = params.fromName.replace(/[<>\r\n"]/g, '').trim() || 'Avelonn Recover';
  const boundary = `avelonn_${Date.now().toString(36)}`;
  const encodedSubject = `=?UTF-8?B?${Buffer.from(params.subject, 'utf8').toString('base64')}?=`;

  const headers = [
    `From: "${cleanLabel}" <${params.fromEmail}>`,
    `To: ${params.to.join(', ')}`,
    params.cc?.length ? `Cc: ${params.cc.join(', ')}` : null,
    params.bcc?.length ? `Bcc: ${params.bcc.join(', ')}` : null,
    `Reply-To: ${params.replyTo}`,
    `Subject: ${encodedSubject}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ]
    .filter(Boolean)
    .join('\r\n');

  const mimeBody = [
    headers,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(params.text, 'utf8').toString('base64'),
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(params.html, 'utf8').toString('base64'),
    `--${boundary}--`,
  ].join('\r\n');

  const raw = Buffer.from(mimeBody, 'utf8').toString('base64url');
  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({ raw }),
  });

  if (!res.ok) return { ok: false, status: res.status };
  const data = (await res.json()) as { id?: string };
  return { ok: true, id: data.id ?? null };
}

async function getValidMicrosoftAccessToken(
  admin: SupabaseClient,
  conn: Record<string, unknown>
): Promise<string | null> {
  const encryptedAccess = conn.oauth_access_token_encrypted as string | null;
  const encryptedRefresh = conn.oauth_refresh_token_encrypted as string | null;
  const expiresAt = conn.oauth_expires_at ? new Date(String(conn.oauth_expires_at)).getTime() : 0;

  if (encryptedAccess && expiresAt > Date.now() + 60_000) {
    return decryptSecret(encryptedAccess);
  }
  if (!encryptedRefresh) {
    return encryptedAccess ? decryptSecret(encryptedAccess) : null;
  }

  const clientId = process.env.MICROSOFT_MAIL_CLIENT_ID?.trim();
  const clientSecret = process.env.MICROSOFT_MAIL_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;

  const refreshToken = decryptSecret(encryptedRefresh);
  const res = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
      scope: 'offline_access User.Read Mail.Send Mail.Read',
    }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { access_token?: string; expires_in?: number; refresh_token?: string };
  if (!data.access_token) return null;

  await admin
    .from('email_connections')
    .update({
      oauth_access_token_encrypted: encryptSecret(data.access_token),
      ...(data.refresh_token ? { oauth_refresh_token_encrypted: encryptSecret(data.refresh_token) } : {}),
      oauth_expires_at: new Date(Date.now() + (data.expires_in ?? 3500) * 1000).toISOString(),
    })
    .eq('id', conn.id);

  return data.access_token;
}

async function sendViaMicrosoftGraph(params: {
  accessToken: string;
  replyTo: string;
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  html: string;
}): Promise<{ ok: true; id: string | null } | { ok: false; status: number }> {
  const res = await fetch('https://graph.microsoft.com/v1.0/me/sendMail', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({
      message: {
        subject: params.subject,
        body: { contentType: 'HTML', content: params.html },
        toRecipients: params.to.map((address) => ({ emailAddress: { address } })),
        ccRecipients: (params.cc ?? []).map((address) => ({ emailAddress: { address } })),
        bccRecipients: (params.bcc ?? []).map((address) => ({ emailAddress: { address } })),
        replyTo: [{ emailAddress: { address: params.replyTo } }],
      },
      saveToSentItems: true,
    }),
  });

  if (!res.ok) return { ok: false, status: res.status };
  return { ok: true, id: `msgraph_${Date.now()}` };
}

export async function sendWorkspaceEmail(
  params: WorkspaceEmailParams
): Promise<{
  ok: true;
  id: string | null;
  channelUsed: string;
  emailConnectionId: string | null;
} | { ok: false; status: number }> {
  const { data: allConns } = await params.admin
    .from('email_connections')
    .select('*')
    .eq('workspace_id', params.workspaceId)
    .eq('is_active', true)
    .order('is_default', { ascending: false })
    .order('created_at', { ascending: true });

  const list = (allConns ?? []) as Array<Record<string, unknown>>;
  const conn =
    (params.emailConnectionId ? list.find((c) => c.id === params.emailConnectionId) : undefined) ??
    list.find((c) => c.is_default) ??
    list.find((c) => c.channel_type !== 'PLATFORM') ??
    list[0] ??
    null;

  const connId = conn?.id ? String(conn.id) : null;

  // 1. Google OAuth (Gmail API)
  if (conn && conn.channel_type === 'GOOGLE_OAUTH' && conn.sender_email) {
    try {
      const accessToken = await getValidGoogleAccessToken(params.admin, conn);
      if (accessToken) {
        const gmailRes = await sendViaGmailApi({
          accessToken,
          fromName: String(conn.sender_name || params.senderLabel),
          fromEmail: String(conn.sender_email),
          replyTo: String(conn.reply_to_email || params.replyTo),
          to: params.to,
          cc: params.cc,
          bcc: params.bcc,
          subject: params.subject,
          text: params.text,
          html: params.html,
        });
        if (gmailRes.ok) {
          return { ok: true, id: gmailRes.id, channelUsed: 'GMAIL_OAUTH', emailConnectionId: connId };
        }
      }
      console.warn('[email-sender] Gmail OAuth send failed, falling back to platform channel');
    } catch {
      console.warn('[email-sender] Gmail OAuth exception, falling back to platform channel');
    }
  }

  // 2. Microsoft 365 / Outlook OAuth (Graph API)
  if (conn && conn.channel_type === 'MICROSOFT_OAUTH' && conn.sender_email) {
    try {
      const accessToken = await getValidMicrosoftAccessToken(params.admin, conn);
      if (accessToken) {
        const msRes = await sendViaMicrosoftGraph({
          accessToken,
          replyTo: String(conn.reply_to_email || params.replyTo),
          to: params.to,
          cc: params.cc,
          bcc: params.bcc,
          subject: params.subject,
          html: params.html,
        });
        if (msRes.ok) {
          return { ok: true, id: msRes.id, channelUsed: 'MICROSOFT_OAUTH', emailConnectionId: connId };
        }
      }
      console.warn('[email-sender] Microsoft OAuth send failed, falling back to platform channel');
    } catch {
      console.warn('[email-sender] Microsoft OAuth exception, falling back to platform channel');
    }
  }

  // 3. Custom SMTP
  if (
    conn &&
    conn.channel_type === 'SMTP' &&
    conn.smtp_host &&
    conn.smtp_port &&
    conn.smtp_user &&
    conn.smtp_password_encrypted &&
    conn.sender_email
  ) {
    try {
      const password = decryptSecret(String(conn.smtp_password_encrypted));
      const smtpRes = await sendViaCustomSmtp({
        host: String(conn.smtp_host),
        port: Number(conn.smtp_port),
        secure: Boolean(conn.smtp_secure),
        user: String(conn.smtp_user),
        password,
        fromName: String(conn.sender_name || params.senderLabel),
        fromEmail: String(conn.sender_email),
        replyTo: String(conn.reply_to_email || params.replyTo),
        to: params.to,
        cc: params.cc,
        bcc: params.bcc,
        subject: params.subject,
        text: params.text,
        html: params.html,
        unsubscribeUrl: params.unsubscribeUrl,
      });
      if (smtpRes.ok) {
        return { ok: true, id: smtpRes.id, channelUsed: 'SMTP', emailConnectionId: connId };
      }
      console.warn('[email-sender] custom SMTP failed, falling back to platform channel');
    } catch {
      console.warn('[email-sender] decrypt or SMTP error, falling back to platform channel');
    }
  }

  // 4. Verified Custom Domain via Resend
  if (
    conn &&
    conn.channel_type === 'CUSTOM_DOMAIN' &&
    conn.domain_status === 'VERIFIED' &&
    conn.sender_email
  ) {
    const env = getServerEnv();
    const cleanLabel =
      String(conn.sender_name || params.senderLabel).replace(/[<>\r\n]/g, '').trim() || 'Avelonn Recover';
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
        ...(params.idempotencyKey ? { 'Idempotency-Key': params.idempotencyKey } : {}),
      },
      signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({
        from: `${cleanLabel} <${String(conn.sender_email)}>`,
        to: params.to,
        cc: params.cc?.length ? params.cc : undefined,
        bcc: params.bcc?.length ? params.bcc : undefined,
        reply_to: String(conn.reply_to_email || params.replyTo),
        subject: params.subject,
        text: params.text,
        html: params.html,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { id?: string };
      return { ok: true, id: data.id ?? null, channelUsed: 'CUSTOM_DOMAIN', emailConnectionId: connId };
    }
  }

  // 5. Fallback Platform via Resend
  const fallback = await sendViaResend({
    senderLabel: String(conn?.sender_name || params.senderLabel),
    replyTo: String(conn?.reply_to_email || params.replyTo),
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
  return { ok: true, id: fallback.id, channelUsed: 'PLATFORM', emailConnectionId: connId };
}
