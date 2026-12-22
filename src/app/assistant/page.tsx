import { AppShell } from '@/components/layout/AppShell';
import { AssistantClient } from '@/components/assistant/AssistantClient';
import { getEffectivePlanLimits } from '@/config/plans';
import { createClient } from '@/lib/supabase/server';
import { requireWorkspaceContext } from '@/lib/supabase/workspace-loader';
import type { AiChatMessageRow, AiChatThreadRow } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function AssistantPage() {
  const { workspace, userEmail, isDemo, hasUsedTrialForDemoEmail } = await requireWorkspaceContext();
  const limits = getEffectivePlanLimits(workspace.plan_tier, userEmail);

  if (isDemo || !limits.aiChatEnabled) {
    return (
      <AppShell
        workspace={workspace}
        userEmail={userEmail}
        isDemoMode={isDemo}
        hasUsedTrialForDemoEmail={hasUsedTrialForDemoEmail}
      >
        <AssistantClient
          planTier={workspace.plan_tier}
          monthlyLimit={limits.aiChatMonthlyLimit}
          initialUsedThisMonth={0}
          initialThreads={[]}
          initialMessages={[]}
          isLocked
          isDemoMode={isDemo}
        />
      </AppShell>
    );
  }

  const supabase = await createClient();
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();

  const [{ data: threads }, { count: usedThisMonth }] = await Promise.all([
    supabase
      .from('ai_chat_threads')
      .select('*')
      .eq('workspace_id', workspace.id)
      .order('updated_at', { ascending: false })
      .limit(30),
    supabase
      .from('ai_chat_messages')
      .select('id', { count: 'exact', head: true })
      .eq('workspace_id', workspace.id)
      .eq('role', 'user')
      .gte('created_at', monthStart),
  ]);

  const threadRows = (threads ?? []) as AiChatThreadRow[];
  let initialMessages: AiChatMessageRow[] = [];
  if (threadRows[0]) {
    const { data: msgs } = await supabase
      .from('ai_chat_messages')
      .select('*')
      .eq('workspace_id', workspace.id)
      .eq('thread_id', threadRows[0].id)
      .order('created_at', { ascending: true })
      .limit(100);
    initialMessages = (msgs ?? []) as AiChatMessageRow[];
  }

  return (
    <AppShell workspace={workspace} userEmail={userEmail} isDemoMode={false}>
      <AssistantClient
        planTier={workspace.plan_tier}
        monthlyLimit={limits.aiChatMonthlyLimit}
        initialUsedThisMonth={usedThisMonth ?? 0}
        initialThreads={threadRows}
        initialMessages={initialMessages}
        isLocked={false}
        isDemoMode={false}
      />
    </AppShell>
  );
}
