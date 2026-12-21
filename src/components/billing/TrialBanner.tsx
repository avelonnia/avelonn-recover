'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Sparkles, ArrowRight, X, AlertTriangle } from 'lucide-react';
import {
  PLAN_LIMITS,
  TRIAL_DURATION_DAYS,
  formatTrialEndDateFR,
  getTrialDaysRemaining,
  isTrialExpired,
} from '@/config/plans';

interface TrialBannerProps {
  planTier: 'TRIAL' | 'SOLO' | 'PRO';
  stripeStatus?: string | null;
  trialStartedAt?: string | null;
  trialEndsAt?: string | null;
  isDemoMode?: boolean;
  isDemo?: boolean;
}

export function TrialBanner({
  planTier,
  stripeStatus,
  trialStartedAt,
  trialEndsAt,
  isDemoMode = false,
  isDemo = false,
}: TrialBannerProps) {
  const [dismissed, setDismissed] = useState(false);
  const demoActive = Boolean(isDemoMode || isDemo);

  // Never show trial banner in Demo mode (AppShell renders the permanent Demo banner)
  if (demoActive || dismissed || planTier !== 'TRIAL') {
    return null;
  }

  const expired = isTrialExpired({
    plan_tier: planTier,
    stripe_subscription_status: stripeStatus,
    trial_ends_at: trialEndsAt,
    trial_started_at: trialStartedAt,
  });
  const daysLeft = getTrialDaysRemaining(trialEndsAt, trialStartedAt);
  const endDateFR = formatTrialEndDateFR(trialEndsAt, trialStartedAt);

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${
        expired
          ? 'border-status-overdue/30 bg-status-overdue-bg/70'
          : 'border-avelonn-violet/30 bg-gradient-to-r from-avelonn-violet-soft/80 via-white to-avelonn-amber-soft/50'
      }`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white ${
            expired ? 'bg-status-overdue' : 'bg-avelonn-violet'
          }`}
        >
          {expired ? <AlertTriangle className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
        </div>
        <div>
          <div className="text-xs font-bold text-text-primary sm:text-sm">
            {expired
              ? `Essai gratuit ${TRIAL_DURATION_DAYS}\u00A0jours terminé — Nouveaux envois et extractions IA mis en pause`
              : `Essai gratuit ${TRIAL_DURATION_DAYS}\u00A0jours — ${daysLeft}\u00A0${
                  daysLeft > 1 ? 'jours restants' : 'jour restant'
                } (fin le ${endDateFR})`}
          </div>
          <p className="mt-0.5 text-xs text-text-secondary">
            {expired
              ? 'Vos dossiers restent accessibles en lecture seule et exportables (RGPD). Activez Solo ou Pro pour reprendre vos envois.'
              : `1 seul essai de ${TRIAL_DURATION_DAYS}\u00A0jours par entreprise : ${PLAN_LIMITS.TRIAL.maxExtractions} extractions IA, ${PLAN_LIMITS.TRIAL.maxSentEmails} emails, ${PLAN_LIMITS.TRIAL.maxActiveDocs} dossiers suivis.`}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Link
          href="/checkout?plan=SOLO"
          className="inline-flex items-center gap-1.5 rounded-full bg-avelonn-ink px-4 py-2 text-xs font-semibold text-white transition hover:bg-avelonn-violet"
        >
          Choisir Solo / Pro
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
        {!expired && (
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Masquer"
            className="rounded-lg p-1.5 text-text-secondary hover:bg-white/70"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
