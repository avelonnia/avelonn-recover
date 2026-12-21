import 'server-only';
import { redirect } from 'next/navigation';
import { createClient, isSupabaseConfigured } from './server';
import type { WorkspaceRow } from '@/lib/types';

export async function requireWorkspaceContext(): Promise<{
  userId: string;
  userEmail: string;
  workspace: WorkspaceRow;
}> {
  if (!isSupabaseConfigured()) {
    redirect('/login');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('*')
    .eq('owner_id', user.id)
    .maybeSingle();

  if (!workspace) {
    redirect('/onboarding');
  }

  return {
    userId: user.id,
    userEmail: user.email ?? workspace.reply_to_email,
    workspace: workspace as WorkspaceRow,
  };
}
