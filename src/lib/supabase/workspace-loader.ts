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
  isDemoMode: boolean;
  isDemo: boolean;
  hasUsedTrialForDemoEmail: boolean;
}> {
  const cookieStore = await cookies();
  const headerStore = await headers();
  const isDemoSession =
    cookieStore.get('avelonn_demo')?.value === '1' ||
    headerStore.get('x-avelonn-demo') === '1';
  const demoEmail = cookieStore.get('avelonn_demo_email')?.value || 'demo@exemple-avelonn.fr';
  const rawDemoCompany = cookieStore.get('avelonn_demo_company')?.value;
  const demoCompany = rawDemoCompany ? `${rawDemoCompany} · DÉMO` : 'Atelier Horizon · DÉMO';

  if (!isSupabaseConfigured()) {
    if (isDemoSession) {
      const demo = buildDemoDataset(demoEmail, demoCompany);
      return {
        userId: demo.workspace.owner_id,
        userEmail: demoEmail,
        workspace: demo.workspace,
        isDemoMode: true,
        isDemo: true,
        hasUsedTrialForDemoEmail: false,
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
      let hasUsedTrialForDemoEmail = false;
      if (process.env.SUPABASE_SERVICE_ROLE_KEY && demoEmail !== 'demo@exemple-avelonn.fr') {
        try {
          const { createSupabaseAdmin } = await import('./admin');
          const admin = createSupabaseAdmin();
          const { data: claim } = await admin
            .from('trial_claims')
            .select('email_normalized')
            .eq('email_normalized', demoEmail.trim().toLowerCase())
            .maybeSingle();
          hasUsedTrialForDemoEmail = Boolean(claim);
        } catch {
          hasUsedTrialForDemoEmail = false;
        }
      }
      return {
        userId: demo.workspace.owner_id,
        userEmail: demoEmail,
        workspace: demo.workspace,
        isDemoMode: true,
        isDemo: true,
        hasUsedTrialForDemoEmail,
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
    isDemoMode: false,
    isDemo: false,
    hasUsedTrialForDemoEmail: Boolean(workspace.trial_used_at),
  };
}
