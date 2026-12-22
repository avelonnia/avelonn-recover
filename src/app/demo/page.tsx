import Link from 'next/link';
import { cookies } from 'next/headers';
import { ArrowLeft } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { DashboardClient } from '@/components/dashboard/DashboardClient';
import { DemoLeadForm } from '@/components/marketing/DemoLeadForm';
import { BrandMark } from '@/components/ui/BrandLogo';
import { buildDemoDataset } from '@/lib/demo-data';
import { getDemoWorkspaceContext } from '@/lib/supabase/workspace-loader';

export const dynamic = 'force-dynamic';

export default async function DemoPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>;
}) {
  const params = await searchParams;
  const cookieStore = await cookies();
  const isDemoActive = cookieStore.get('avelonn_demo')?.value === '1';

  if (isDemoActive) {
    const { workspace, userEmail, hasUsedTrialForDemoEmail } = await getDemoWorkspaceContext();
    const demo = buildDemoDataset(userEmail, workspace.company_name);

    return (
      <AppShell
        workspace={workspace}
        userEmail={userEmail}
        isDemoMode
        hasUsedTrialForDemoEmail={hasUsedTrialForDemoEmail}
      >
        <DashboardClient
          workspace={workspace}
          todayISO={demo.todayISO}
          playbooks={demo.playbooks}
          initialReceivables={demo.receivables}
          initialDraftLogs={demo.draftLogs}
          problemLogsByReceivable={demo.problemLogsByReceivable}
          followupStatsByReceivable={demo.sentFollowupCountsByReceivable}
          emailConnections={demo.emailConnections}
          hasCustomEmailOrVerifiedReplyTo
          hasAnyDocument
          hasSentReminder
          initialHandledTodayCount={3}
          isDemoMode
          isDemo
        />
      </AppShell>
    );
  }

  const initialEmail = params.email || '';

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-canvas)] p-4">
      <div className="mb-5 flex w-full max-w-md items-center justify-between text-[var(--ink-primary)]">
        <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
          Retour à l’accueil
        </Link>
        <div className="inline-flex items-center gap-2 text-sm font-bold">
          <BrandMark size={24} />
          Avelonn Recover
        </div>
      </div>

      <div className="w-full max-w-md">
        <DemoLeadForm source="demo_page" nextPath="/demo" initialEmail={initialEmail} />
      </div>
    </div>
  );
}
