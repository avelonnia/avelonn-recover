import { AppShell } from '@/components/layout/AppShell';
import { IntegrationsClient } from '@/components/integrations/IntegrationsClient';
import { createClient } from '@/lib/supabase/server';
import { requireWorkspaceContext } from '@/lib/supabase/workspace-loader';
import type { IntegrationRow } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function IntegrationsPage() {
  const { workspace, userEmail } = await requireWorkspaceContext();
  const supabase = await createClient();

  const { data: integrations } = await supabase
    .from('integrations')
    .select('*')
    .eq('workspace_id', workspace.id)
    .order('created_at', { ascending: true });

  return (
    <AppShell workspace={workspace} userEmail={userEmail}>
      <IntegrationsClient initialIntegrations={(integrations ?? []) as IntegrationRow[]} />
    </AppShell>
  );
}
