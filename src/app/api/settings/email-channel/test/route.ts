import { NextResponse } from 'next/server';
import { z } from 'zod';
import nodemailer from 'nodemailer';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { decryptSecret } from '@/lib/security/encryption';
import { sendViaResend } from '@/lib/recover/resend-sender';

const testSchema = z.object({
  recipientEmail: z.string().trim().email().optional(),
});

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const rl = await checkRateLimit('email-channel-test', user.id, 10, '10 m');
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

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('id, company_name, sender_name, reply_to_email')
    .eq('owner_id', user.id)
    .single();
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const admin = createSupabaseAdmin();
  const { data: conn } = await admin
    .from('email_connections')
    .select('*')
    .eq('workspace_id', workspace.id)
    .maybeSingle();

  const targetEmail = parsed.success && parsed.data.recipientEmail
    ? parsed.data.recipientEmail
    : user.email || workspace.reply_to_email;

  if (conn?.channel_type === 'SMTP') {
    if (!conn.smtp_host || !conn.smtp_port || !conn.smtp_user || !conn.smtp_password_encrypted || !conn.sender_email) {
      return NextResponse.json(
        { error: 'INCOMPLETE_SMTP', message: 'Enregistrez d’abord tous les paramètres SMTP (hôte, port, identifiant, mot de passe, expéditeur).' },
        { status: 400 }
      );
    }

    try {
      const password = decryptSecret(conn.smtp_password_encrypted);
      const transporter = nodemailer.createTransport({
        host: conn.smtp_host,
        port: conn.smtp_port,
        secure: Boolean(conn.smtp_secure),
        auth: { user: conn.smtp_user, pass: password },
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
      });

      await transporter.verify();
      await transporter.sendMail({
        from: `"${(conn.sender_name || workspace.company_name).replace(/[<>\r\n]/g, '')}" <${conn.sender_email}>`,
        to: targetEmail,
        replyTo: conn.reply_to_email || workspace.reply_to_email,
        subject: `[Test Avelonn Recover] Expédition SMTP vérifiée`,
        text: `Bonjour,\n\nVotre configuration SMTP personnalisée (${conn.sender_email}) fonctionne correctement pour vos relances Avelonn Recover.\n`,
      });

      await admin
        .from('email_connections')
        .update({ last_tested_at: new Date().toISOString(), last_error: null })
        .eq('workspace_id', workspace.id);

      return NextResponse.json({ ok: true, sentTo: targetEmail, channel: 'SMTP' });
    } catch (err) {
      console.error('[email-channel/test] smtp test failed:', err instanceof Error ? err.message : 'unknown');
      await admin
        .from('email_connections')
        .update({ last_error: 'Connexion SMTP refusée ou identifiants incorrects.' })
        .eq('workspace_id', workspace.id);

      return NextResponse.json(
        { error: 'SMTP_TEST_FAILED', message: 'Connexion SMTP refusée. Vérifiez l’hôte, le port, le chiffrement TLS/SSL et votre mot de passe d’application.' },
        { status: 400 }
      );
    }
  }

  // Test platform / custom domain via Resend
  const res = await sendViaResend({
    senderLabel: conn?.sender_name || workspace.sender_name || workspace.company_name,
    replyTo: conn?.reply_to_email || workspace.reply_to_email,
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

  await admin
    .from('email_connections')
    .update({ last_tested_at: new Date().toISOString(), last_error: null })
    .eq('workspace_id', workspace.id);

  return NextResponse.json({ ok: true, sentTo: targetEmail, channel: conn?.channel_type ?? 'PLATFORM' });
}
