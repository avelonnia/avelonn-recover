import { AppShell } from '@/components/layout/AppShell';
import { SettingsClient } from '@/components/settings/SettingsClient';
import { requireWorkspaceContext } from '@/lib/supabase/workspace-loader';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const { workspace, userEmail } = await requireWorkspaceContext();

  return (
    <AppShell workspace={workspace} userEmail={userEmail}>
      <SettingsClient initialWorkspace={workspace} />
    </AppShell>
  );
}
