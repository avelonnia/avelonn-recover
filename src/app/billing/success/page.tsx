import Link from 'next/link';
import { CheckCircle2, ArrowRight, Sparkles } from 'lucide-react';
import { BrandLockup } from '@/components/ui/BrandLogo';
import { BillingSuccessEffect } from '@/components/billing/BillingSuccessEffect';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { ensureWorkspaceBootstrapped } from '@/lib/supabase/bootstrap';

export const dynamic = 'force-dynamic';

export default async function BillingSuccessPage() {
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        await ensureWorkspaceBootstrapped({
          userId: user.id,
          userEmail: user.email,
          companyName:
            (user.user_metadata?.company_name as string | undefined) ||
            (user.user_metadata?.full_name as string | undefined) ||
            user.email?.split('@')[0] ||
            'Mon Entreprise',
          replyToEmail: user.email ?? 'contact@entreprise.fr',
          markOnboardingCompleted: true,
          client: supabase,
        });
      }
    } catch {
      // Non-blocking bootstrap on billing success
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] p-4">
      <BillingSuccessEffect />
      <div className="w-full max-w-md rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center">
        <div className="mx-auto flex justify-center">
          <BrandLockup className="h-9 w-auto" />
        </div>

        <div className="mx-auto mt-6 flex h-12 w-12 items-center justify-center rounded-full border border-[#1F7A54]/30 bg-[#ECF6F1] text-[#1F5E42]">
          <CheckCircle2 className="h-6 w-6" strokeWidth={1.75} />
        </div>

        <h1 className="mt-4 text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
          Abonnement activé&nbsp;!
        </h1>
        <p className="mt-2 text-sm text-[var(--ink-secondary)]">
          Votre espace vierge Avelonn Recover est prêt. Un guide de démarrage vous accompagne dès votre arrivée pour saisir vos informations et importer vos premiers documents.
        </p>

        <div className="mt-6 space-y-2.5">
          <Link
            href="/dashboard"
            className="flex w-full items-center justify-center gap-2 rounded-[6px] bg-[var(--brand-accent)] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-accent-hover)]"
          >
            <Sparkles className="h-4 w-4" strokeWidth={1.5} />
            Accéder à mon espace
            <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
          </Link>
        </div>
      </div>
    </div>
  );
}
