import { NextResponse } from 'next/server';
import { z } from 'zod';
import nodemailer from 'nodemailer';
import { createClient } from '@/lib/supabase/server';
import { getBestDbClient } from '@/lib/supabase/admin';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { decryptSecret } from '@/lib/security/encryption';
import { sendViaResend } from '@/lib/recover/resend-sender';
import { translateSmtpErrorFR } from '@/lib/email/providers';
import { fetchUserWorkspace } from '@/lib/supabase/workspace-resolver';

const testSchema = z.object({
  connectionId: z.string().uuid().optional().nullable(),
  recipientEmail: z.string().trim().email().optional(),
});

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const rl = await checkRateLimit('email-channel-test', user.id, 12, '10 m');
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'RATE_LIMITED', message: 'Trop de tests effectués. Réessayez dans quelques minutes.' },
      { status: 429 }
    );
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const parsed = testSchema.safeParse(body);

  const workspace = await fetchUserWorkspace(supabase, user.id, { userEmail: user.email });
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const db = getBestDbClient(supabase);
  const { data: allConns } = await db
    .from('email_connections')
    .select('*')
    .eq('workspace_id', workspace.id)
    .order('created_at', { ascending: true });

  const conns = ((allConns ?? []) as Array<Record<string, unknown>>).sort(
    (a, b) => Number(Boolean(b.is_default)) - Number(Boolean(a.is_default))
  );
  const targetConnId = parsed.success ? parsed.data.connectionId : null;
  const conn =
    (targetConnId ? conns.find((c) => c.id === targetConnId) : undefined) ??
    conns.find((c) => c.is_default) ??
    conns[0] ??
    null;

  const targetEmail =
    parsed.success && parsed.data.recipientEmail
      ? parsed.data.recipientEmail
      : user.email || workspace.reply_to_email;

  if (conn?.channel_type === 'SMTP') {
    if (
      !conn.smtp_host ||
      !conn.smtp_port ||
      !conn.smtp_user ||
      !conn.smtp_password_encrypted ||
      !conn.sender_email
    ) {
      return NextResponse.json(
        {
          error: 'INCOMPLETE_SMTP',
          message: 'Complétez d’abord votre adresse email, serveur, port et mot de passe d’application.',
        },
        { status: 400 }
      );
    }

    try {
      const password = decryptSecret(String(conn.smtp_password_encrypted));
      const transporter = nodemailer.createTransport({
        host: String(conn.smtp_host),
        port: Number(conn.smtp_port),
        secure: Boolean(conn.smtp_secure),
        auth: { user: String(conn.smtp_user), pass: password },
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
      });

      await transporter.verify();
      await transporter.sendMail({
        from: `"${String(conn.sender_name || workspace.company_name).replace(/[<>\r\n]/g, '')}" <${String(conn.sender_email)}>`,
        to: targetEmail,
        replyTo: String(conn.reply_to_email || workspace.reply_to_email),
        subject: '[Test Avelonn Recover] Votre boîte mail est prête',
        text: `Bonjour,\n\nCet email confirme que votre boîte (${String(conn.sender_email)}) est connectée et prête à envoyer vos relances depuis Avelonn Recover.\n`,
      });

      const testedAt = new Date().toISOString();
      const { error: updErr } = await db
        .from('email_connections')
        .update({
          status: 'CONNECTED',
          last_tested_at: testedAt,
          last_error: null,
        })
        .eq('id', conn.id)
        .eq('workspace_id', workspace.id);
      if (updErr) {
        await db
          .from('email_connections')
          .update({ last_tested_at: testedAt, last_error: null })
          .eq('id', conn.id)
          .eq('workspace_id', workspace.id);
      }

      return NextResponse.json({
        ok: true,
        sentTo: targetEmail,
        channel: 'SMTP',
        connectionId: conn.id,
        status: 'CONNECTED',
      });
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'unknown';
      console.error('[email-channel/test] smtp failed:', rawMsg);
      const friendlyMsg = translateSmtpErrorFR(rawMsg);

      const { error: errUpd } = await db
        .from('email_connections')
        .update({
          status: 'ERROR',
          last_error: friendlyMsg,
        })
        .eq('id', conn.id)
        .eq('workspace_id', workspace.id);
      if (errUpd) {
        await db
          .from('email_connections')
          .update({ last_error: friendlyMsg })
          .eq('id', conn.id)
          .eq('workspace_id', workspace.id);
      }

      return NextResponse.json(
        { error: 'SMTP_TEST_FAILED', message: friendlyMsg },
        { status: 400 }
      );
    }
  }

  const res = await sendViaResend({
    senderLabel: String(conn?.sender_name || workspace.sender_name || workspace.company_name),
    replyTo: String(conn?.reply_to_email || workspace.reply_to_email),
    to: [targetEmail],
    subject: '[Test Avelonn Recover] Canal d’envoi opérationnel',
    text: 'Bonjour,\n\nCet email confirme que votre canal d’expédition Avelonn Recover est opérationnel.\n',
    html: '<p>Bonjour,</p><p>Cet email confirme que votre canal d’expédition Avelonn Recover est opérationnel.</p>',
  });

  if (!res.ok) {
    return NextResponse.json(
      { error: 'SEND_TEST_FAILED', message: 'Le service d’envoi de test est momentanément indisponible.' },
      { status: 502 }
    );
  }

  if (conn?.id) {
    const testedAt = new Date().toISOString();
    const { error: updErr } = await db
      .from('email_connections')
      .update({
        status: conn.channel_type === 'PLATFORM' ? 'UNCONFIGURED' : 'CONNECTED',
        last_tested_at: testedAt,
        last_error: null,
      })
      .eq('id', conn.id)
      .eq('workspace_id', workspace.id);
    if (updErr) {
      await db
        .from('email_connections')
        .update({ last_tested_at: testedAt, last_error: null })
        .eq('id', conn.id)
        .eq('workspace_id', workspace.id);
    }
  }

  return NextResponse.json({
    ok: true,
    sentTo: targetEmail,
    channel: String(conn?.channel_type ?? 'PLATFORM'),
    connectionId: conn?.id ?? null,
    status: conn?.channel_type === 'PLATFORM' ? 'UNCONFIGURED' : 'CONNECTED',
  });
}
