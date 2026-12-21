import { AppShell } from '@/components/layout/AppShell';
import { QuickDocsClient } from '@/components/quick-docs/QuickDocsClient';
import { createClient } from '@/lib/supabase/server';
import { requireWorkspaceContext } from '@/lib/supabase/workspace-loader';
import type { QuickDocumentRow } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function QuickDocsPage() {
  const { workspace, userEmail } = await requireWorkspaceContext();
  const supabase = await createClient();

  const { data: docs } = await supabase
    .from('quick_documents')
    .select('*')
    .eq('workspace_id', workspace.id)
    .order('created_at', { ascending: false })
    .limit(20);

  return (
    <AppShell workspace={workspace} userEmail={userEmail}>
      <QuickDocsClient
        defaultCurrency={workspace.reporting_currency}
        defaultLocale={workspace.default_locale}
        initialDocs={(docs ?? []) as QuickDocumentRow[]}
      />
    </AppShell>
  );
}
