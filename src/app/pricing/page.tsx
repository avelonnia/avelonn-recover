'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Zap, ShieldCheck } from 'lucide-react';
import { PLAN_LIMITS } from '@/lib/plans';

export default function PricingPage() {
  const [interval, setInterval] = useState<'month' | 'year'>('month');

  const soloPrice =
    interval === 'year' ? PLAN_LIMITS.SOLO.annualMonthlyHtEur : PLAN_LIMITS.SOLO.monthlyHtEur;
  const proPrice =
    interval === 'year' ? PLAN_LIMITS.PRO.annualMonthlyHtEur : PLAN_LIMITS.PRO.monthlyHtEur;

  const plans = [
    {
      name: 'Essai gratuit',
      price: '0\u00A0€',
      period: '14\u00A0jours',
      href: '/signup',
      cta: 'Commencer l’essai gratuit',
      highlight: false,
      perks: [
        `${PLAN_LIMITS.TRIAL.visionExtractionsPerMonth} extractions IA Vision`,
        `Plafond ${PLAN_LIMITS.TRIAL.dailySendCapTotal} envois / jour`,
        '5 Playbooks configurables (Co-pilote)',
      ],
    },
    {
      name: 'Solo',
      price: `${soloPrice}\u00A0€`,
      period: 'HT\u00A0/\u00A0mois',
      href: `/checkout?plan=SOLO&interval=${interval}`,
      cta: 'Choisir Solo via Stripe',
      highlight: true,
      perks: [
        `${PLAN_LIMITS.SOLO.visionExtractionsPerMonth} extractions IA Vision / mois + CSV illimité`,
        `Jusqu’à ${PLAN_LIMITS.SOLO.dailySendCapTotal} envois / jour`,
        'Adresse email BCC dédiée',
        'Bilingue FR / EN + IBAN / QR SEPA',
      ],
    },
    {
      name: 'Pro',
      price: `${proPrice}\u00A0€`,
      period: 'HT\u00A0/\u00A0mois',
      href: `/checkout?plan=PRO&interval=${interval}`,
      cta: 'Choisir Pro via Stripe',
      highlight: false,
      perks: [
        `${PLAN_LIMITS.PRO.visionExtractionsPerMonth} extractions IA Vision / mois`,
        `Cap d’envoi étendu (${PLAN_LIMITS.PRO.dailySendCapTotal} / jour)`,
        'Webhook Make / Zapier inclus',
        'Support prioritaire',
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-avelonn-violet p-4 sm:p-8">
      <div className="mx-auto max-w-5xl rounded-[28px] bg-white p-6 shadow-2xl sm:p-10">
        <div className="flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-text-secondary hover:text-text-primary">
            <ArrowLeft className="h-4 w-4" /> Retour
          </Link>
          <div className="flex items-center gap-2 font-bold text-text-primary">
            <Zap className="h-4 w-4 text-avelonn-violet" /> Avelonn Recover
          </div>
        </div>

        <div className="mt-8 text-center">
          <span className="rounded-full bg-avelonn-violet-soft px-3.5 py-1 text-xs font-semibold text-avelonn-violet">
            14&nbsp;jours gratuits · puis sans engagement
          </span>
          <h1 className="mt-3 text-3xl font-bold text-text-primary">Tarifs simples et rentables</h1>
          <p className="mt-2 text-sm text-text-secondary">
            Commencez librement, puis choisissez Solo ou Pro uniquement si Avelonn Recover vous fait récupérer du cash.
          </p>

          <div className="mt-5 inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface-frame p-1">
            <button
              type="button"
              onClick={() => setInterval('month')}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                interval === 'month' ? 'bg-avelonn-ink text-white' : 'text-text-secondary'
              }`}
            >
              Mensuel
            </button>
            <button
              type="button"
              onClick={() => setInterval('year')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                interval === 'year' ? 'bg-avelonn-ink text-white' : 'text-text-secondary'
              }`}
            >
              Annuel
              <span className="rounded-full bg-status-paid-bg px-2 py-0.5 text-[11px] font-bold text-status-paid">
                -20&nbsp;%
              </span>
            </button>
          </div>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {plans.map((p) => (
            <div
              key={p.name}
              className={`flex flex-col justify-between rounded-3xl border p-6 ${
                p.highlight ? 'border-avelonn-violet shadow-lg' : 'border-border-subtle'
              }`}
            >
              <div>
                <h2 className="text-lg font-bold text-text-primary">{p.name}</h2>
                <div className="mt-3 flex flex-wrap items-baseline gap-1.5 font-mono">
                  <span className="text-3xl font-bold tabular-nums">{p.price}</span>
                  <span className="whitespace-nowrap font-sans text-xs font-medium text-text-secondary">
                    {p.period}
                  </span>
                </div>
                <ul className="mt-5 space-y-2">
                  {p.perks.map((perk) => (
                    <li key={perk} className="flex items-center gap-2 text-xs font-medium text-text-primary">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-status-paid" /> {perk}
                    </li>
                  ))}
                </ul>
              </div>
              <Link
                href={p.href}
                className={`mt-6 block rounded-full px-4 py-2.5 text-center text-sm font-semibold text-white transition ${
                  p.highlight ? 'bg-avelonn-ink hover:bg-avelonn-violet' : 'bg-avelonn-violet hover:bg-avelonn-violet-deep'
                }`}
              >
                {p.cta}
              </Link>
            </div>
          ))}
        </div>

        <div className="mt-8 flex flex-col items-center gap-2 text-xs text-text-secondary">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-status-paid" />
            Paiement de l’abonnement sécurisé par Stripe · Annulation en 1 clic
          </div>
          <div>Paiement annuel par virement SEPA disponible sur demande.</div>
          <div className="mt-2 flex gap-4">
            <Link href="/mentions-legales" className="hover:underline">Mentions légales</Link>
            <Link href="/cgu-cgv" className="hover:underline">CGU / CGV</Link>
            <Link href="/confidentialite" className="hover:underline">Confidentialité</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
