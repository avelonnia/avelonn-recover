import { AppShell } from '@/components/layout/AppShell';
import { GuideClient } from '@/components/guide/GuideClient';
import { requireWorkspaceContext } from '@/lib/supabase/workspace-loader';

export const dynamic = 'force-dynamic';

export default async function GuidePage() {
  const { workspace, userEmail, isDemo, hasUsedTrialForDemoEmail } = await requireWorkspaceContext();

  return (
    <AppShell
      workspace={workspace}
      userEmail={userEmail}
      isDemoMode={isDemo}
      hasUsedTrialForDemoEmail={hasUsedTrialForDemoEmail}
    >
      <GuideClient
        checklistDismissed={Boolean(workspace.onboarding_checklist_dismissed)}
        isDemoMode={isDemo}
      />
    </AppShell>
  );
}
