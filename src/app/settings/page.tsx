import { AppShell } from '@/components/layout/AppShell';
import { SettingsClient } from '@/components/settings/SettingsClient';
import { createClient } from '@/lib/supabase/server';
import { requireWorkspaceContext } from '@/lib/supabase/workspace-loader';
import { buildDemoDataset } from '@/lib/demo-data';
import { loadWorkspaceEmailConnections } from '@/lib/email/connections';
import type { EmailConnectionPublicRow } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const { workspace, userEmail, isDemo, hasUsedTrialForDemoEmail } = await requireWorkspaceContext();
  const enableEmailOAuth = process.env.NEXT_PUBLIC_ENABLE_EMAIL_OAUTH === 'true';
  const enableGmailOAuth = process.env.NEXT_PUBLIC_ENABLE_GMAIL_OAUTH === 'true' || enableEmailOAuth;
  const enableMicrosoftOAuth =
    process.env.NEXT_PUBLIC_ENABLE_MICROSOFT_OAUTH === 'true' || enableEmailOAuth;

  let initialEmailConnections: EmailConnectionPublicRow[] = [];

  if (isDemo) {
    const demo = buildDemoDataset(userEmail, workspace.company_name);
    initialEmailConnections = demo.emailConnections;
  } else {
    const supabase = await createClient();
    initialEmailConnections = await loadWorkspaceEmailConnections(supabase, workspace);
  }

  return (
    <AppShell
      workspace={workspace}
      userEmail={userEmail}
      isDemoMode={isDemo}
      hasUsedTrialForDemoEmail={hasUsedTrialForDemoEmail}
    >
      <SettingsClient
        initialWorkspace={workspace}
        initialEmailConnections={initialEmailConnections}
        enableGmailOAuth={enableGmailOAuth}
        enableMicrosoftOAuth={enableMicrosoftOAuth}
        enableEmailOAuth={enableEmailOAuth}
        userEmail={userEmail}
        isDemo={isDemo}
      />
    </AppShell>
  );
}
