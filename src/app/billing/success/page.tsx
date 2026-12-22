import Link from 'next/link';
import { CheckCircle2, ArrowRight, Sparkles } from 'lucide-react';
import { BrandLockup } from '@/components/ui/BrandLogo';
import { BillingSuccessEffect } from '@/components/billing/BillingSuccessEffect';

export const dynamic = 'force-dynamic';

export default function BillingSuccessPage() {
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
          Votre espace Avelonn Recover est prêt. Les données d’exemple ont été nettoyées pour démarrer sur une base saine.
        </p>

        <div className="mt-6 space-y-2.5">
          <Link
            href="/onboarding"
            className="flex w-full items-center justify-center gap-2 rounded-[6px] bg-[var(--brand-accent)] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-accent-hover)]"
          >
            <Sparkles className="h-4 w-4" strokeWidth={1.5} />
            Configurer mon espace en 2&nbsp;min
            <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
          </Link>
          <Link
            href="/dashboard"
            className="flex w-full items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-2.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
          >
            Accéder directement au Tableau de bord
          </Link>
        </div>
      </div>
    </div>
  );
}
