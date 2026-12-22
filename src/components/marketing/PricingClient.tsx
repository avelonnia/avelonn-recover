'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, ShieldCheck } from 'lucide-react';
import { PLAN_LIMITS, TRIAL_DURATION_DAYS } from '@/lib/plans';
import { BrandMark } from '@/components/ui/BrandLogo';

interface PricingClientProps {
  annualEnabled: boolean;
  hasUsedTrial?: boolean;
}

export function PricingClient({ annualEnabled, hasUsedTrial = false }: PricingClientProps) {
  const [interval, setInterval] = useState<'month' | 'year'>('month');
  const activeInterval = annualEnabled ? interval : 'month';

  const soloPrice =
    activeInterval === 'year' ? PLAN_LIMITS.SOLO.annualMonthlyHtEur : PLAN_LIMITS.SOLO.monthlyHtEur;
  const proPrice =
    activeInterval === 'year' ? PLAN_LIMITS.PRO.annualMonthlyHtEur : PLAN_LIMITS.PRO.monthlyHtEur;

  const plans = [
    {
      name: PLAN_LIMITS.TRIAL.name,
      price: '0\u00A0€',
      period: `${TRIAL_DURATION_DAYS}\u00A0jours`,
      href: '/signup',
      cta: 'Commencer l’essai gratuit',
      subNote: `1 seul essai de ${TRIAL_DURATION_DAYS}\u00A0jours par entreprise`,
      hideCta: hasUsedTrial,
      highlight: false,
      perks: [
        `${PLAN_LIMITS.TRIAL.maxExtractions} extractions IA Vision`,
        `${PLAN_LIMITS.TRIAL.maxSentEmails} emails réels envoyés`,
        `${PLAN_LIMITS.TRIAL.maxActiveDocs} dossiers suivis en simultané`,
        `${PLAN_LIMITS.TRIAL.playbooksMax} Playbooks en découverte`,
      ],
    },
    {
      name: PLAN_LIMITS.SOLO.name,
      price: `${soloPrice}\u00A0€`,
      period: 'HT\u00A0/\u00A0mois',
      href: `/checkout?plan=SOLO&interval=${activeInterval}`,
      cta: 'Choisir Solo',
      subNote: 'Facturé dès aujourd’hui — sans engagement',
      hideCta: false,
      highlight: true,
      perks: [
        `${PLAN_LIMITS.SOLO.maxExtractions} extractions IA Vision / mois + CSV illimité`,
        `Jusqu’à ${PLAN_LIMITS.SOLO.dailySendCapTotal} envois / jour`,
        'Adresse email BCC dédiée + canal SMTP / domaine',
        'Bilingue FR / EN + IBAN / QR SEPA',
      ],
    },
    {
      name: PLAN_LIMITS.PRO.name,
      price: `${proPrice}\u00A0€`,
      period: 'HT\u00A0/\u00A0mois',
      href: `/checkout?plan=PRO&interval=${activeInterval}`,
      cta: 'Choisir Pro',
      subNote: 'Facturé dès aujourd’hui — sans engagement',
      hideCta: false,
      highlight: false,
      perks: [
        `${PLAN_LIMITS.PRO.maxExtractions} extractions IA Vision / mois`,
        `Cap d’envoi étendu (${PLAN_LIMITS.PRO.dailySendCapTotal} / jour)`,
        'Webhook Make / Zapier inclus',
        'Support prioritaire',
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] p-4 sm:p-8">
      <div className="mx-auto max-w-5xl rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-10">
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-4">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]">
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} /> Retour
          </Link>
          <div className="flex items-center gap-2 font-bold text-[var(--ink-primary)]">
            <BrandMark size={28} />
            Avelonn Recover
          </div>
        </div>

        <div className="mt-8 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--brand-accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--brand-accent-text)]">
            Essai gratuit {TRIAL_DURATION_DAYS}&nbsp;jours · puis sans engagement
          </span>
          <h1 className="mt-3 text-3xl font-bold text-[var(--ink-primary)]">Tarifs simples et rentables</h1>
          <p className="mt-2 text-sm text-[var(--ink-secondary)]">
            1 seul essai de {TRIAL_DURATION_DAYS}&nbsp;jours par entreprise, puis choisissez Solo ou Pro uniquement si Avelonn Recover vous fait récupérer du cash.
          </p>

          {annualEnabled && (
            <div className="mt-5 inline-flex items-center gap-1 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-1">
              <button
                type="button"
                onClick={() => setInterval('month')}
                className={`rounded-[5px] px-4 py-1.5 text-xs font-semibold transition-colors ${
                  activeInterval === 'month' ? 'bg-[#111018] text-white' : 'text-[var(--ink-secondary)]'
                }`}
              >
                Mensuel
              </button>
              <button
                type="button"
                onClick={() => setInterval('year')}
                className={`inline-flex items-center gap-1.5 rounded-[5px] px-4 py-1.5 text-xs font-semibold transition-colors ${
                  activeInterval === 'year' ? 'bg-[#111018] text-white' : 'text-[var(--ink-secondary)]'
                }`}
              >
                Annuel
                <span className="rounded-[5px] bg-[#ECF6F1] px-2 py-0.5 text-xs font-bold text-[#1F5E42]">
                  2&nbsp;mois offerts
                </span>
              </button>
            </div>
          )}
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {plans.map((p) => (
            <div
              key={p.name}
              className={`flex flex-col justify-between rounded-[6px] border bg-[var(--bg-surface)] p-6 ${
                p.highlight ? 'border-[var(--brand-accent)] border-l-2' : 'border-[var(--border-hairline)]'
              }`}
            >
              <div>
                <h2 className="text-lg font-bold text-[var(--ink-primary)]">{p.name}</h2>
                <div className="mt-3 flex flex-wrap items-baseline gap-1.5">
                  <span className="font-mono text-3xl font-bold tabular-nums text-[var(--ink-primary)]">{p.price}</span>
                  <span className="whitespace-nowrap text-xs text-[var(--ink-secondary)]">{p.period}</span>
                </div>
                <ul className="mt-5 space-y-2.5">
                  {p.perks.map((perk) => (
                    <li key={perk} className="flex items-start gap-2 text-xs text-[var(--ink-primary)]">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1F5E42]" strokeWidth={1.5} />
                      <span>{perk}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-6 space-y-1.5">
                {!p.hideCta ? (
                  <Link
                    href={p.href}
                    className={`flex items-center justify-center rounded-[6px] px-4 py-2.5 text-xs font-semibold transition-colors ${
                      p.highlight
                        ? 'bg-[var(--brand-accent)] text-white hover:bg-[var(--brand-accent-hover)]'
                        : 'border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {p.cta}
                  </Link>
                ) : (
                  <div className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-2 text-center text-xs font-semibold text-[var(--ink-secondary)]">
                    Essai déjà utilisé
                  </div>
                )}
                <p className="text-center text-xs text-[var(--ink-secondary)]">{p.subNote}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-4 text-xs text-[var(--ink-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-[#1F5E42]" strokeWidth={1.5} />
            Paiement SaaS sécurisé Stripe (Solo / Pro) · Zéro commission sur vos factures
          </span>
          <span>·</span>
          <span>Paiement annuel par virement SEPA disponible sur demande.</span>
        </div>
      </div>
    </div>
  );
}
