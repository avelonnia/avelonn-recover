import { AppShell } from '@/components/layout/AppShell';
import { AssistantClient } from '@/components/assistant/AssistantClient';
import { getEffectivePlanLimits } from '@/config/plans';
import { requireWorkspaceContext } from '@/lib/supabase/workspace-loader';
import type { AiChatMessageRow, AiChatThreadRow } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function AssistantPage() {
  const { workspace, userEmail, isDemo, hasUsedTrialForDemoEmail, db } =
    await requireWorkspaceContext();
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

  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();

  let threadRows: AiChatThreadRow[] = [];
  let usedThisMonth = 0;
  let initialMessages: AiChatMessageRow[] = [];

  try {
    const [threadsRes, countRes] = await Promise.all([
      db
        .from('ai_chat_threads')
        .select('*')
        .eq('workspace_id', workspace.id)
        .order('updated_at', { ascending: false })
        .limit(30),
      db
        .from('ai_chat_messages')
        .select('id', { count: 'exact', head: true })
        .eq('workspace_id', workspace.id)
        .eq('role', 'user')
        .gte('created_at', monthStart),
    ]);

    if (!threadsRes.error && threadsRes.data) {
      threadRows = threadsRes.data as AiChatThreadRow[];
    }
    if (!countRes.error && typeof countRes.count === 'number') {
      usedThisMonth = countRes.count;
    }

    if (threadRows[0]) {
      const { data: msgs, error: msgErr } = await db
        .from('ai_chat_messages')
        .select('*')
        .eq('workspace_id', workspace.id)
        .eq('thread_id', threadRows[0].id)
        .order('created_at', { ascending: true })
        .limit(100);
      if (!msgErr && msgs) {
        initialMessages = msgs as AiChatMessageRow[];
      }
    }
  } catch {
    // Gracefully degrade when ai_chat_* tables are not yet migrated
  }

  return (
    <AppShell workspace={workspace} userEmail={userEmail} isDemoMode={false}>
      <AssistantClient
        planTier={workspace.plan_tier}
        monthlyLimit={limits.aiChatMonthlyLimit}
        initialUsedThisMonth={usedThisMonth}
        initialThreads={threadRows}
        initialMessages={initialMessages}
        isLocked={false}
        isDemoMode={false}
      />
    </AppShell>
  );
}
