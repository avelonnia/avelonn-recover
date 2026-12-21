import { AppShell } from '@/components/layout/AppShell';
import { ImportClient } from '@/components/import/ImportClient';
import { createClient } from '@/lib/supabase/server';
import { requireWorkspaceContext } from '@/lib/supabase/workspace-loader';

export const dynamic = 'force-dynamic';

export default async function ImportPage() {
  const { workspace, userEmail } = await requireWorkspaceContext();
  const supabase = await createClient();

  const { data: csvProfile } = await supabase
    .from('integrations')
    .select('config_json')
    .eq('workspace_id', workspace.id)
    .eq('provider', 'CSV_PROFILE')
    .maybeSingle();

  const savedMapping =
    (csvProfile?.config_json as { mapping?: Record<string, string> } | null)?.mapping ?? null;

  return (
    <AppShell workspace={workspace} userEmail={userEmail}>
      <ImportClient
        defaultCurrency={workspace.reporting_currency}
        defaultLocale={workspace.default_locale}
        savedCsvMapping={savedMapping}
      />
    </AppShell>
  );
}
