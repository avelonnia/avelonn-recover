import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { encryptSecret } from '@/lib/security/encryption';
import { hasRecentReauthCookie } from '@/lib/security/reauth';
import { loadWorkspaceEmailConnections, toPublicEmailConnection } from '@/lib/email/connections';

const mailboxSchema = z.object({
  id: z.string().uuid().optional().nullable(),
  label: z.string().trim().max(120).optional().or(z.literal('')),
  provider: z.string().trim().max(40).optional().or(z.literal('')),
  channelType: z.enum(['PLATFORM', 'SMTP', 'CUSTOM_DOMAIN', 'GOOGLE_OAUTH', 'MICROSOFT_OAUTH']),
  senderName: z.string().trim().max(120).optional().or(z.literal('')),
  senderEmail: z.string().trim().email().max(200).optional().or(z.literal('')),
  replyToEmail: z.string().trim().email().max(200).optional().or(z.literal('')),
  isDefault: z.boolean().optional(),
  smtpHost: z.string().trim().max(200).optional().or(z.literal('')),
  smtpPort: z.number().int().min(1).max(65535).optional().nullable(),
  smtpSecure: z.boolean().optional(),
  smtpUser: z.string().trim().max(200).optional().or(z.literal('')),
  smtpPassword: z.string().max(300).optional(),
  imapSyncEnabled: z.boolean().optional(),
  imapHost: z.string().trim().max(200).optional().or(z.literal('')),
  imapPort: z.number().int().min(1).max(65535).optional().nullable(),
  imapSecure: z.boolean().optional(),
  customDomain: z.string().trim().max(180).optional().or(z.literal('')),
});

const patchDefaultSchema = z.object({
  id: z.string().uuid(),
  isDefault: z.literal(true),
});

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('id, company_name, sender_name, reply_to_email')
    .eq('owner_id', user.id)
    .single();
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const connections = await loadWorkspaceEmailConnections(supabase, workspace);
  const defaultConn = connections.find((c) => c.is_default) ?? connections[0] ?? toPublicEmailConnection(workspace.id, null, workspace.sender_name || workspace.company_name, workspace.reply_to_email);

  return NextResponse.json({
    connections,
    connection: defaultConn,
  });
}

async function upsertMailbox(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = mailboxSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', message: 'Vérifiez les champs saisis.' }, { status: 400 });
  }

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('id, company_name, sender_name, reply_to_email')
    .eq('owner_id', user.id)
    .single();
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const d = parsed.data;
  // Require recent reauth when adding/modifying an external SMTP/Custom Domain mailbox
  if (d.channelType !== 'PLATFORM') {
    const reauthed = await hasRecentReauthCookie(user.id);
    if (!reauthed) {
      return NextResponse.json({ error: 'REAUTH_REQUIRED' }, { status: 403 });
    }
  }

  if (d.channelType === 'SMTP' && (!d.smtpHost || !d.smtpUser || !d.senderEmail)) {
    return NextResponse.json(
      { error: 'VALIDATION_ERROR', message: 'Renseignez l’adresse email, l’hôte et l’identifiant.' },
      { status: 400 }
    );
  }

  let existing: { id: string; smtp_password_encrypted: string | null; status: string } | null = null;
  if (d.id) {
    const { data } = await supabase
      .from('email_connections')
      .select('id, smtp_password_encrypted, status')
      .eq('id', d.id)
      .eq('workspace_id', workspace.id)
      .maybeSingle();
    existing = data;
  }

  let encryptedPassword = existing?.smtp_password_encrypted ?? null;
  if (d.smtpPassword && d.smtpPassword.trim().length > 0) {
    try {
      encryptedPassword = encryptSecret(d.smtpPassword.trim());
    } catch {
      console.error('[email-channel] encryption key unavailable');
      return NextResponse.json(
        { error: 'SERVER_ERROR', message: 'Le stockage sécurisé des identifiants est momentanément indisponible.' },
        { status: 500 }
      );
    }
  }

  if (d.channelType === 'SMTP' && !encryptedPassword) {
    return NextResponse.json(
      { error: 'VALIDATION_ERROR', message: 'Saisissez votre mot de passe ou mot de passe d’application.' },
      { status: 400 }
    );
  }

  const { count: existingCount } = await supabase
    .from('email_connections')
    .select('id', { count: 'exact', head: true })
    .eq('workspace_id', workspace.id);

  const shouldBeDefault = Boolean(d.isDefault) || (existingCount ?? 0) === 0;
  if (shouldBeDefault) {
    await supabase
      .from('email_connections')
      .update({ is_default: false })
      .eq('workspace_id', workspace.id);
  }

  const computedStatus =
    d.channelType === 'PLATFORM'
      ? 'UNCONFIGURED'
      : d.smtpPassword?.trim()
      ? 'TEST_REQUIRED'
      : existing?.status === 'CONNECTED'
      ? 'CONNECTED'
      : 'TEST_REQUIRED';

  const payload = {
    workspace_id: workspace.id,
    label: (d.label || d.senderName || d.senderEmail || workspace.company_name).trim(),
    provider: d.provider || (d.channelType === 'SMTP' ? 'CUSTOM_SMTP' : d.channelType),
    channel_type: d.channelType,
    sender_name: d.senderName || workspace.sender_name || workspace.company_name,
    sender_email: d.senderEmail || null,
    reply_to_email: d.replyToEmail || d.senderEmail || workspace.reply_to_email,
    is_default: shouldBeDefault,
    status: computedStatus,
    smtp_host: d.smtpHost || null,
    smtp_port: d.smtpPort ?? 465,
    smtp_secure: d.smtpSecure !== false,
    smtp_user: d.smtpUser || null,
    smtp_password_encrypted: encryptedPassword,
    imap_sync_enabled: Boolean(d.imapSyncEnabled),
    imap_host: d.imapHost || null,
    imap_port: d.imapPort ?? 993,
    imap_secure: d.imapSecure !== false,
    custom_domain: d.customDomain?.toLowerCase() || null,
    is_active: true,
    last_error: null,
  };

  const query = existing
    ? supabase
        .from('email_connections')
        .update(payload)
        .eq('id', existing.id)
        .eq('workspace_id', workspace.id)
        .select('*')
        .single()
    : supabase.from('email_connections').insert(payload).select('*').single();

  const { data: saved, error } = await query;
  if (error || !saved) {
    console.error('[email-channel] upsert failed:', error?.message);
    return NextResponse.json(
      { error: 'SAVE_FAILED', message: 'Enregistrement impossible pour le moment.' },
      { status: 500 }
    );
  }

  const connections = await loadWorkspaceEmailConnections(supabase, workspace);
  return NextResponse.json({
    ok: true,
    connection: toPublicEmailConnection(
      workspace.id,
      saved,
      workspace.sender_name || workspace.company_name,
      workspace.reply_to_email
    ),
    connections,
  });
}

export async function POST(request: Request) {
  return upsertMailbox(request);
}

export async function PUT(request: Request) {
  return upsertMailbox(request);
}

export async function PATCH(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = patchDefaultSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });
  }

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('id, company_name, sender_name, reply_to_email')
    .eq('owner_id', user.id)
    .single();
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  await supabase
    .from('email_connections')
    .update({ is_default: false })
    .eq('workspace_id', workspace.id);

  await supabase
    .from('email_connections')
    .update({ is_default: true })
    .eq('id', parsed.data.id)
    .eq('workspace_id', workspace.id);

  const connections = await loadWorkspaceEmailConnections(supabase, workspace);
  return NextResponse.json({ ok: true, connections });
}

export async function DELETE(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const reauthed = await hasRecentReauthCookie(user.id);
  if (!reauthed) {
    return NextResponse.json({ error: 'REAUTH_REQUIRED' }, { status: 403 });
  }

  const id = new URL(request.url).searchParams.get('id');
  if (!id || !z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'INVALID_ID' }, { status: 400 });
  }

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('id, company_name, sender_name, reply_to_email')
    .eq('owner_id', user.id)
    .single();
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  await supabase
    .from('email_connections')
    .delete()
    .eq('id', id)
    .eq('workspace_id', workspace.id);

  const remaining = await loadWorkspaceEmailConnections(supabase, workspace);
  if (remaining.length > 0 && !remaining.some((c) => c.is_default) && remaining[0].id) {
    await supabase
      .from('email_connections')
      .update({ is_default: true })
      .eq('id', remaining[0].id)
      .eq('workspace_id', workspace.id);
    remaining[0].is_default = true;
  }

  return NextResponse.json({ ok: true, connections: remaining });
}
