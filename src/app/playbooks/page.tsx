import { AppShell } from '@/components/layout/AppShell';
import { PlaybooksClient } from '@/components/playbooks/PlaybooksClient';
import { createClient } from '@/lib/supabase/server';
import { requireWorkspaceContext } from '@/lib/supabase/workspace-loader';
import { buildDemoDataset } from '@/lib/demo-data';
import { loadWorkspaceEmailConnections } from '@/lib/email/connections';
import type { PlaybookRow } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function PlaybooksPage() {
  const { workspace, userEmail, isDemo, hasUsedTrialForDemoEmail } = await requireWorkspaceContext();

  if (isDemo) {
    const demo = buildDemoDataset(userEmail, workspace.company_name);
    return (
      <AppShell
        workspace={workspace}
        userEmail={userEmail}
        isDemoMode
        hasUsedTrialForDemoEmail={hasUsedTrialForDemoEmail}
      >
        <PlaybooksClient
          initialPlaybooks={demo.playbooks}
          emailConnections={demo.emailConnections}
          hasValidFallbackSender
          planTier={workspace.plan_tier}
          isDemo
        />
      </AppShell>
    );
  }

  const supabase = await createClient();
  const [{ data: playbooks }, emailConnections] = await Promise.all([
    supabase
      .from('playbooks')
      .select('*')
      .eq('workspace_id', workspace.id)
      .order('created_at', { ascending: true }),
    loadWorkspaceEmailConnections(supabase, workspace),
  ]);

  const hasValidFallbackSender = Boolean(
    workspace.sender_name?.trim() && workspace.reply_to_email?.trim()
  );

  return (
    <AppShell workspace={workspace} userEmail={userEmail} isDemoMode={false}>
      <PlaybooksClient
        initialPlaybooks={(playbooks ?? []) as PlaybookRow[]}
        emailConnections={emailConnections}
        hasValidFallbackSender={hasValidFallbackSender}
        planTier={workspace.plan_tier}
      />
    </AppShell>
  );
}
