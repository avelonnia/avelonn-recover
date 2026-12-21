'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Sparkles, ArrowRight, X } from 'lucide-react';

interface TrialBannerProps {
  planTier: 'TRIAL' | 'SOLO' | 'PRO';
  isDemo?: boolean;
  recoverableAmountLabel?: string;
}

export function TrialBanner({ planTier, isDemo = false, recoverableAmountLabel }: TrialBannerProps) {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed || (planTier !== 'TRIAL' && !isDemo)) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-avelonn-violet/30 bg-gradient-to-r from-avelonn-violet-soft/80 via-white to-avelonn-amber-soft/50 px-4 py-3">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-avelonn-violet text-white">
          <Sparkles className="h-4 w-4" />
        </div>
        <div>
          <div className="text-xs font-bold text-text-primary sm:text-sm">
            {isDemo
              ? 'Essai Découverte actif — Explorez librement Avelonn Recover'
              : 'Essai gratuit 14 jours actif · Mode Co-pilote inclus'}
          </div>
          <p className="mt-0.5 text-xs text-text-secondary">
            {recoverableAmountLabel
              ? `${recoverableAmountLabel} déjà suivis ici — passez à Solo (29 €/mois) ou Pro (79 €/mois) pour envoyer vos relances en illimité après l’essai.`
              : 'Testez l’import IA Vision et vos relances, puis choisissez Solo (29 €/mois) ou Pro (79 €/mois) sans engagement.'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Link
          href="/checkout?plan=SOLO"
          className="inline-flex items-center gap-1.5 rounded-full bg-avelonn-ink px-4 py-2 text-xs font-semibold text-white transition hover:bg-avelonn-violet"
        >
          Activer mon abonnement
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Masquer"
          className="rounded-lg p-1.5 text-text-secondary hover:bg-white/70"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
