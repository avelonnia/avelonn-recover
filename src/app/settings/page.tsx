import { AppShell } from '@/components/layout/AppShell';
import { SettingsClient } from '@/components/settings/SettingsClient';
import { createClient } from '@/lib/supabase/server';
import { requireWorkspaceContext } from '@/lib/supabase/workspace-loader';
import type { EmailConnectionPublicRow } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const { workspace, userEmail, isDemo } = await requireWorkspaceContext();
  const enableEmailOAuth = process.env.NEXT_PUBLIC_ENABLE_EMAIL_OAUTH === 'true';

  let initialEmailConnection: EmailConnectionPublicRow = {
    workspace_id: workspace.id,
    channel_type: 'PLATFORM',
    sender_email: null,
    sender_name: workspace.sender_name || workspace.company_name,
    reply_to_email: workspace.reply_to_email,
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

  if (!isDemo) {
    const supabase = await createClient();
    const { data: conn } = await supabase
      .from('email_connections')
      .select('*')
      .eq('workspace_id', workspace.id)
      .maybeSingle();

    if (conn) {
      initialEmailConnection = {
        id: String(conn.id),
        workspace_id: workspace.id,
        channel_type: (conn.channel_type as EmailConnectionPublicRow['channel_type']) ?? 'PLATFORM',
        sender_email: conn.sender_email ?? null,
        sender_name: conn.sender_name ?? workspace.sender_name ?? workspace.company_name,
        reply_to_email: conn.reply_to_email ?? workspace.reply_to_email,
        smtp_host: conn.smtp_host ?? null,
        smtp_port: conn.smtp_port ?? 465,
        smtp_secure: conn.smtp_secure !== false,
        smtp_user: conn.smtp_user ?? null,
        has_smtp_password: Boolean(conn.smtp_password_encrypted),
        has_oauth_tokens: Boolean(conn.oauth_refresh_token_encrypted || conn.oauth_access_token_encrypted),
        custom_domain: conn.custom_domain ?? null,
        domain_status: (conn.domain_status as EmailConnectionPublicRow['domain_status']) ?? 'PENDING',
        dns_records_json: Array.isArray(conn.dns_records_json) ? conn.dns_records_json : [],
        is_active: conn.is_active !== false,
        last_tested_at: conn.last_tested_at ?? null,
        last_error: conn.last_error ?? null,
      };
    }
  }

  return (
    <AppShell workspace={workspace} userEmail={userEmail} isDemoMode={isDemo}>
      <SettingsClient
        initialWorkspace={workspace}
        initialEmailConnection={initialEmailConnection}
        enableEmailOAuth={enableEmailOAuth}
        userEmail={userEmail}
        isDemo={isDemo}
      />
    </AppShell>
  );
}
