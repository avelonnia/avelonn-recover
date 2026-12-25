import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { DnsRecordSpec, EmailChannelType, EmailConnectionPublicRow, EmailMailboxStatus } from '@/lib/types';

function inferStatus(row: Record<string, unknown>): EmailMailboxStatus {
  const explicit = row.status as EmailMailboxStatus | undefined;
  if (explicit && ['CONNECTED', 'TEST_REQUIRED', 'UNCONFIGURED', 'ERROR'].includes(explicit)) {
    return explicit;
  }
  if (row.last_error) return 'ERROR';
  const ch = (row.channel_type as EmailChannelType) ?? 'PLATFORM';
  if (ch === 'PLATFORM') return 'UNCONFIGURED';
  if (ch === 'CUSTOM_DOMAIN') {
    return row.domain_status === 'VERIFIED' ? 'CONNECTED' : 'TEST_REQUIRED';
  }
  if (ch === 'GOOGLE_OAUTH' || ch === 'MICROSOFT_OAUTH') {
    return row.oauth_refresh_token_encrypted || row.oauth_access_token_encrypted ? 'CONNECTED' : 'UNCONFIGURED';
  }
  return row.last_tested_at ? 'CONNECTED' : 'TEST_REQUIRED';
}

export function toPublicEmailConnection(
  wsId: string,
  row: Record<string, unknown> | null,
  fallbackCompany: string,
  fallbackReplyTo: string
): EmailConnectionPublicRow {
  if (!row) {
    return {
      workspace_id: wsId,
      label: fallbackCompany || 'Envoi via Avelonn',
      provider: 'PLATFORM',
      channel_type: 'PLATFORM',
      sender_email: null,
      sender_name: fallbackCompany,
      reply_to_email: fallbackReplyTo,
      is_default: true,
      status: 'UNCONFIGURED',
      smtp_host: null,
      smtp_port: 465,
      smtp_secure: true,
      smtp_user: null,
      has_smtp_password: false,
      has_oauth_tokens: false,
      imap_sync_enabled: false,
      imap_host: null,
      imap_port: 993,
      imap_secure: true,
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
    label: (row.label as string | null) ?? (row.sender_email as string | null) ?? fallbackCompany,
    provider: (row.provider as string | null) ?? null,
    channel_type: (row.channel_type as EmailChannelType) ?? 'PLATFORM',
    sender_email: (row.sender_email as string | null) ?? null,
    sender_name: (row.sender_name as string | null) ?? fallbackCompany,
    reply_to_email: (row.reply_to_email as string | null) ?? fallbackReplyTo,
    is_default: Boolean(row.is_default),
    status: inferStatus(row),
    smtp_host: (row.smtp_host as string | null) ?? null,
    smtp_port: (row.smtp_port as number | null) ?? 465,
    smtp_secure: row.smtp_secure !== false,
    smtp_user: (row.smtp_user as string | null) ?? null,
    has_smtp_password: Boolean(row.smtp_password_encrypted),
    has_oauth_tokens: Boolean(row.oauth_refresh_token_encrypted || row.oauth_access_token_encrypted),
    imap_sync_enabled: Boolean(row.imap_sync_enabled),
    imap_host: (row.imap_host as string | null) ?? null,
    imap_port: (row.imap_port as number | null) ?? 993,
    imap_secure: row.imap_secure !== false,
    custom_domain: (row.custom_domain as string | null) ?? null,
    domain_status: (row.domain_status as EmailConnectionPublicRow['domain_status']) ?? 'PENDING',
    dns_records_json: Array.isArray(row.dns_records_json) ? (row.dns_records_json as DnsRecordSpec[]) : [],
    is_active: row.is_active !== false,
    last_tested_at: (row.last_tested_at as string | null) ?? null,
    last_error: (row.last_error as string | null) ?? null,
  };
}

export async function loadWorkspaceEmailConnections(
  supabase: SupabaseClient,
  workspace: { id: string; company_name: string; sender_name: string | null; reply_to_email: string }
): Promise<EmailConnectionPublicRow[]> {
  try {
    const { data, error } = await supabase
      .from('email_connections')
      .select('*')
      .eq('workspace_id', workspace.id)
      .order('created_at', { ascending: true });

    if (error) {
      console.warn('[email/connections] load failed:', error.message);
      return [];
    }

    const fallbackName = workspace.sender_name || workspace.company_name;
    return (data ?? [])
      .map((row) =>
        toPublicEmailConnection(workspace.id, row as Record<string, unknown>, fallbackName, workspace.reply_to_email)
      )
      .sort((a, b) => Number(Boolean(b.is_default)) - Number(Boolean(a.is_default)));
  } catch {
    return [];
  }
}
