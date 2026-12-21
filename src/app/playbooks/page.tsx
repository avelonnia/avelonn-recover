import { AppShell } from '@/components/layout/AppShell';
import { PlaybooksClient } from '@/components/playbooks/PlaybooksClient';
import { createClient } from '@/lib/supabase/server';
import { requireWorkspaceContext } from '@/lib/supabase/workspace-loader';
import type { PlaybookRow } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function PlaybooksPage() {
  const { workspace, userEmail } = await requireWorkspaceContext();
  const supabase = await createClient();

  const { data: playbooks } = await supabase
    .from('playbooks')
    .select('*')
    .eq('workspace_id', workspace.id)
    .order('created_at', { ascending: true });

  return (
    <AppShell workspace={workspace} userEmail={userEmail}>
      <PlaybooksClient initialPlaybooks={(playbooks ?? []) as PlaybookRow[]} />
    </AppShell>
  );
}
