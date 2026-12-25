'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RefreshCw, LayoutDashboard } from 'lucide-react';
import { BrandLockup } from '@/components/ui/BrandLogo';

export default function GlobalAppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[app/error]', error.digest ?? 'unknown');
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] p-4">
      <div className="w-full max-w-md rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center">
        <div className="mx-auto flex justify-center">
          <BrandLockup className="h-9 w-auto" />
        </div>

        <div className="mx-auto mt-6 flex h-12 w-12 items-center justify-center rounded-full border border-[#C24136]/30 bg-[#FCEEEA] text-[#9B2C2C]">
          <AlertTriangle className="h-6 w-6" strokeWidth={1.75} />
        </div>

        <h1 className="mt-4 text-xl font-bold tracking-tight text-[var(--ink-primary)]">
          Une erreur temporaire est survenue
        </h1>
        <p className="mt-2 text-sm text-[var(--ink-secondary)]">
          Impossible d’afficher cette page pour le moment. Vos données sont intactes — réessayez ou revenez au tableau de bord.
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-[6px] bg-[var(--brand-accent)] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-accent-hover)]"
          >
            <RefreshCw className="h-4 w-4" strokeWidth={1.5} />
            Réessayer
          </button>
          <Link
            href="/dashboard"
            className="inline-flex w-full items-center justify-center gap-2 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-2.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
          >
            <LayoutDashboard className="h-4 w-4" strokeWidth={1.5} />
            Retour au tableau de bord
          </Link>
        </div>
      </div>
    </div>
  );
}
