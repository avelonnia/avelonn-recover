import { AppShell } from '@/components/layout/AppShell';
import { IntegrationsClient } from '@/components/integrations/IntegrationsClient';
import { createClient } from '@/lib/supabase/server';
import { requireWorkspaceContext } from '@/lib/supabase/workspace-loader';
import { buildDemoDataset } from '@/lib/demo-data';
import { getAppUrl } from '@/lib/app-url';
import type { IntegrationRow } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function IntegrationsPage() {
  const { workspace, userEmail, isDemo, hasUsedTrialForDemoEmail } = await requireWorkspaceContext();
  const appUrl = getAppUrl();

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
          initialIntegrations={demo.integrations}
          appUrl={appUrl}
          initialInboundSecret={workspace.inbound_webhook_secret ?? 'whsec_demo_a7f3c918e2b4d601'}
          planTier={workspace.plan_tier}
          isDemo
        />
      </AppShell>
    );
  }

  const supabase = await createClient();
  const { data: integrations } = await supabase
    .from('integrations')
    .select('*')
    .eq('workspace_id', workspace.id)
    .order('created_at', { ascending: true });

  return (
    <AppShell workspace={workspace} userEmail={userEmail} isDemoMode={false}>
      <IntegrationsClient
        initialIntegrations={(integrations ?? []) as IntegrationRow[]}
        appUrl={appUrl}
        initialInboundSecret={workspace.inbound_webhook_secret ?? ''}
        planTier={workspace.plan_tier}
      />
    </AppShell>
  );
}
