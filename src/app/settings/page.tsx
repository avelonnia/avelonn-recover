import { AppShell } from '@/components/layout/AppShell';
import { SettingsClient } from '@/components/settings/SettingsClient';
import { requireWorkspaceContext } from '@/lib/supabase/workspace-loader';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const { workspace, userEmail, isDemo } = await requireWorkspaceContext();

  return (
    <AppShell workspace={workspace} userEmail={userEmail} isDemo={isDemo}>
      <SettingsClient initialWorkspace={workspace} isDemo={isDemo} />
    </AppShell>
  );
}
