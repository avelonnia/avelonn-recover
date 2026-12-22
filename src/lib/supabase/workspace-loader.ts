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

  const { isOwnerAdminEmail } = await import('@/lib/auth/owner');
  const isOwner = isOwnerAdminEmail(user.email);

  if (!workspace) {
    if (isOwner) {
      try {
        const { data: wsId } = await supabase.rpc('bootstrap_workspace', {
          p_company_name: 'Avelonn',
          p_country_code: 'FR',
          p_default_locale: 'fr',
          p_currency: 'EUR',
          p_reply_to_email: user.email ?? 'avelonnia.bf@gmail.com',
          p_timezone: 'Europe/Paris',
        });
        if (wsId) {
          if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
            const { createSupabaseAdmin } = await import('./admin');
            const admin = createSupabaseAdmin();
            await admin
              .from('workspaces')
              .update({
                plan_tier: 'PRO',
                stripe_subscription_status: 'active',
                trial_ends_at: null,
              })
              .eq('id', wsId);
          }
          const { data: createdWs } = await supabase
            .from('workspaces')
            .select('*')
            .eq('id', wsId)
            .maybeSingle();
          if (createdWs) {
            return {
              userId: user.id,
              userEmail: user.email ?? createdWs.reply_to_email,
              workspace: {
                ...(createdWs as WorkspaceRow),
                plan_tier: 'PRO',
                stripe_subscription_status: 'active',
                trial_ends_at: null,
              },
              isDemoMode: false,
              isDemo: false,
              hasUsedTrialForDemoEmail: false,
            };
          }
        }
      } catch {
        // Fallback to onboarding if RPC fails
      }
    }
    redirect('/onboarding');
  }

  let resolvedWorkspace = workspace as WorkspaceRow;
  if (isOwner && (resolvedWorkspace.plan_tier !== 'PRO' || resolvedWorkspace.stripe_subscription_status !== 'active')) {
    resolvedWorkspace = {
      ...resolvedWorkspace,
      plan_tier: 'PRO',
      stripe_subscription_status: 'active',
      trial_ends_at: null,
    };
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      try {
        const { createSupabaseAdmin } = await import('./admin');
        const admin = createSupabaseAdmin();
        await admin
          .from('workspaces')
          .update({
            plan_tier: 'PRO',
            stripe_subscription_status: 'active',
            trial_ends_at: null,
          })
          .eq('id', resolvedWorkspace.id);
      } catch {
        // Keep in-memory elevation
      }
    }
  }

  return {
    userId: user.id,
    userEmail: user.email ?? user.phone ?? resolvedWorkspace.reply_to_email,
    workspace: resolvedWorkspace,
    isDemoMode: false,
    isDemo: false,
    hasUsedTrialForDemoEmail: Boolean(resolvedWorkspace.trial_used_at),
  };
}
