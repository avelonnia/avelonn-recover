import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { encryptSecret } from '@/lib/security/encryption';
import type { EmailConnectionPublicRow } from '@/lib/types';

const updateChannelSchema = z.object({
  channelType: z.enum(['PLATFORM', 'SMTP', 'CUSTOM_DOMAIN', 'GOOGLE_OAUTH', 'MICROSOFT_OAUTH']),
  senderName: z.string().trim().max(120).optional().or(z.literal('')),
  senderEmail: z.string().trim().email().max(200).optional().or(z.literal('')),
  replyToEmail: z.string().trim().email().max(200).optional().or(z.literal('')),
  smtpHost: z.string().trim().max(200).optional().or(z.literal('')),
  smtpPort: z.number().int().min(1).max(65535).optional().nullable(),
  smtpSecure: z.boolean().optional(),
  smtpUser: z.string().trim().max(200).optional().or(z.literal('')),
  smtpPassword: z.string().max(300).optional(),
  customDomain: z.string().trim().max(180).optional().or(z.literal('')),
});

function toPublicConnection(
  wsId: string,
  row: Record<string, unknown> | null,
  fallbackCompany: string,
  fallbackReplyTo: string
): EmailConnectionPublicRow {
  if (!row) {
    return {
      workspace_id: wsId,
      channel_type: 'PLATFORM',
      sender_email: null,
      sender_name: fallbackCompany,
      reply_to_email: fallbackReplyTo,
      smtp_host: null,
      smtp_port: 465,
      smtp_secure: true,
      smtp_user: null,
      has_smtp_password: false,
      has_oauth_tokens: false,
      custom_domain: null,
      domain_status: 'PENDING',
      dns_records_json: [],
      is_active: true,
      last_tested_at: null,
      last_error: null,
    };
  }

  return {
    id: String(row.id ?? ''),
    workspace_id: wsId,
    channel_type: (row.channel_type as EmailConnectionPublicRow['channel_type']) ?? 'PLATFORM',
    sender_email: (row.sender_email as string | null) ?? null,
    sender_name: (row.sender_name as string | null) ?? fallbackCompany,
    reply_to_email: (row.reply_to_email as string | null) ?? fallbackReplyTo,
    smtp_host: (row.smtp_host as string | null) ?? null,
    smtp_port: (row.smtp_port as number | null) ?? 465,
    smtp_secure: row.smtp_secure !== false,
    smtp_user: (row.smtp_user as string | null) ?? null,
    has_smtp_password: Boolean(row.smtp_password_encrypted),
    has_oauth_tokens: Boolean(row.oauth_refresh_token_encrypted || row.oauth_access_token_encrypted),
    custom_domain: (row.custom_domain as string | null) ?? null,
    domain_status: (row.domain_status as EmailConnectionPublicRow['domain_status']) ?? 'PENDING',
    dns_records_json: Array.isArray(row.dns_records_json) ? row.dns_records_json : [],
    is_active: row.is_active !== false,
    last_tested_at: (row.last_tested_at as string | null) ?? null,
    last_error: (row.last_error as string | null) ?? null,
  };
}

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

  const { data: conn } = await supabase
    .from('email_connections')
    .select('*')
    .eq('workspace_id', workspace.id)
    .maybeSingle();

  return NextResponse.json({
    connection: toPublicConnection(
      workspace.id,
      conn,
      workspace.sender_name || workspace.company_name,
      workspace.reply_to_email
    ),
  });
}

export async function PUT(request: Request) {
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

  const parsed = updateChannelSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });
  }

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('id, company_name, sender_name, reply_to_email')
    .eq('owner_id', user.id)
    .single();
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const { data: existing } = await supabase
    .from('email_connections')
    .select('id, smtp_password_encrypted')
    .eq('workspace_id', workspace.id)
    .maybeSingle();

  const d = parsed.data;
  if (d.channelType === 'SMTP' && (!d.smtpHost || !d.smtpUser || !d.senderEmail)) {
    return NextResponse.json(
      { error: 'VALIDATION_ERROR', message: 'Renseignez l’hôte SMTP, l’identifiant et l’adresse d’expédition.' },
      { status: 400 }
    );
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

  const upsertPayload = {
    workspace_id: workspace.id,
    channel_type: d.channelType,
    sender_name: d.senderName || workspace.sender_name || workspace.company_name,
    sender_email: d.senderEmail || null,
    reply_to_email: d.replyToEmail || workspace.reply_to_email,
    smtp_host: d.smtpHost || null,
    smtp_port: d.smtpPort ?? 465,
    smtp_secure: d.smtpSecure !== false,
    smtp_user: d.smtpUser || null,
    smtp_password_encrypted: encryptedPassword,
    custom_domain: d.customDomain?.toLowerCase() || null,
    is_active: true,
    last_error: null,
  };

  const { data: saved, error } = await supabase
    .from('email_connections')
    .upsert(upsertPayload, { onConflict: 'workspace_id' })
    .select('*')
    .single();

  if (error || !saved) {
    console.error('[email-channel] save failed');
    return NextResponse.json(
      { error: 'SAVE_FAILED', message: 'Enregistrement impossible pour le moment.' },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    connection: toPublicConnection(
      workspace.id,
      saved,
      workspace.sender_name || workspace.company_name,
      workspace.reply_to_email
    ),
  });
}
