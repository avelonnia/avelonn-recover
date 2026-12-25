import { AppShell } from '@/components/layout/AppShell';
import { IntegrationsClient } from '@/components/integrations/IntegrationsClient';
import { requireWorkspaceContext } from '@/lib/supabase/workspace-loader';
import { ensureWorkspaceDefaultsSeeded } from '@/lib/supabase/bootstrap';
import { buildDemoDataset } from '@/lib/demo-data';
import { loadWorkspaceEmailConnections } from '@/lib/email/connections';
import { getAppUrl } from '@/lib/app-url';
import type { IntegrationRow } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function IntegrationsPage() {
  const { workspace, userEmail, isDemo, hasUsedTrialForDemoEmail, db } =
    await requireWorkspaceContext();
  const appUrl = getAppUrl();
  const enableEmailOAuth = process.env.NEXT_PUBLIC_ENABLE_EMAIL_OAUTH === 'true';
  const enableGmailOAuth = process.env.NEXT_PUBLIC_ENABLE_GMAIL_OAUTH === 'true' || enableEmailOAuth;
  const enableMicrosoftOAuth =
    process.env.NEXT_PUBLIC_ENABLE_MICROSOFT_OAUTH === 'true' || enableEmailOAuth;

  if (isDemo) {
    const demo = buildDemoDataset(userEmail, workspace.company_name);
    return (
      <AppShell
        workspace={workspace}
        userEmail={userEmail}
        isDemoMode
        hasUsedTrialForDemoEmail={hasUsedTrialForDemoEmail}
      >
        <IntegrationsClient
          workspace={workspace}
          initialIntegrations={demo.integrations}
          initialEmailConnections={demo.emailConnections}
          enableGmailOAuth={enableGmailOAuth}
          enableMicrosoftOAuth={enableMicrosoftOAuth}
          appUrl={appUrl}
          initialInboundSecret={workspace.inbound_webhook_secret ?? 'whsec_demo_a7f3c918e2b4d601'}
          planTier={workspace.plan_tier}
          isDemo
        />
      </AppShell>
    );
  }

  let [integrationsRes, emailConnections] = await Promise.all([
    db
      .from('integrations')
      .select('*')
      .eq('workspace_id', workspace.id)
      .order('created_at', { ascending: true }),
    loadWorkspaceEmailConnections(db, workspace),
  ]);

  if ((integrationsRes.data ?? []).length === 0) {
    await ensureWorkspaceDefaultsSeeded(
      db,
      workspace.id,
      workspace.company_name,
      workspace.reply_to_email
    );
    [integrationsRes, emailConnections] = await Promise.all([
      db
        .from('integrations')
        .select('*')
        .eq('workspace_id', workspace.id)
        .order('created_at', { ascending: true }),
      loadWorkspaceEmailConnections(db, workspace),
    ]);
  }

  return (
    <AppShell workspace={workspace} userEmail={userEmail} isDemoMode={false}>
      <IntegrationsClient
        workspace={workspace}
        initialIntegrations={(integrationsRes.data ?? []) as IntegrationRow[]}
        initialEmailConnections={emailConnections}
        enableGmailOAuth={enableGmailOAuth}
        enableMicrosoftOAuth={enableMicrosoftOAuth}
        appUrl={appUrl}
        initialInboundSecret={workspace.inbound_webhook_secret ?? ''}
        planTier={workspace.plan_tier}
      />
    </AppShell>
  );
}
