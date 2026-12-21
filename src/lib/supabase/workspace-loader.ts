import 'server-only';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient, isSupabaseConfigured } from './server';
import { buildDemoDataset } from '@/lib/demo-data';
import type { WorkspaceRow } from '@/lib/types';

export async function requireWorkspaceContext(): Promise<{
  userId: string;
  userEmail: string;
  workspace: WorkspaceRow;
  isDemo: boolean;
}> {
  const cookieStore = await cookies();
  const headerStore = await headers();
  const isDemoSession =
    cookieStore.get('avelonn_demo')?.value === '1' ||
    headerStore.get('x-avelonn-demo') === '1';
  const demoEmail = cookieStore.get('avelonn_demo_email')?.value || 'camille@atelier-horizon.fr';
  const demoCompany = cookieStore.get('avelonn_demo_company')?.value || 'Atelier Horizon (Essai)';

  if (!isSupabaseConfigured()) {
    if (isDemoSession) {
      const demo = buildDemoDataset(demoEmail, demoCompany);
      return {
        userId: demo.workspace.owner_id,
        userEmail: demoEmail,
        workspace: demo.workspace,
        isDemo: true,
      };
    }
    redirect('/signup');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    if (isDemoSession) {
      const demo = buildDemoDataset(demoEmail, demoCompany);
      return {
        userId: demo.workspace.owner_id,
        userEmail: demoEmail,
        workspace: demo.workspace,
        isDemo: true,
      };
    }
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
    isDemo: false,
  };
}
