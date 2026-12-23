'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Loader2, Minus, ShieldCheck } from 'lucide-react';
import { PLAN_LIMITS } from '@/lib/plans';
import { BrandMark } from '@/components/ui/BrandLogo';

export type PricingAuthState = 'guest' | 'authenticated_no_sub' | 'authenticated_active';
export type PricingNotice =
  | 'subscription_required'
  | 'checkout_canceled'
  | 'checkout_unavailable'
  | null;

interface PricingClientProps {
  annualEnabled: boolean;
  authState?: PricingAuthState;
  notice?: PricingNotice;
}

export function PricingClient({
  annualEnabled,
  authState = 'guest',
  notice = null,
}: PricingClientProps) {
  const [interval, setInterval] = useState<'month' | 'year'>('month');
  const [loadingPlan, setLoadingPlan] = useState<'standard' | 'pro' | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const activeInterval = annualEnabled ? interval : 'month';

  const standardPrice =
    activeInterval === 'year' ? PLAN_LIMITS.SOLO.annualMonthlyHtEur : PLAN_LIMITS.SOLO.monthlyHtEur;
  const proPrice =
    activeInterval === 'year' ? PLAN_LIMITS.PRO.annualMonthlyHtEur : PLAN_LIMITS.PRO.monthlyHtEur;

  const handleStartCheckout = async (planSlug: 'standard' | 'pro') => {
    setCheckoutError(null);
    setLoadingPlan(planSlug);
    try {
      const res = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: planSlug, interval: activeInterval }),
      });
      const json = (await res.json().catch(() => ({}))) as { url?: string; message?: string };
      if (res.ok && json.url) {
        window.location.assign(json.url);
        return;
      }
      setCheckoutError(
        json.message || 'Le paiement en ligne est momentanément indisponible. Réessayez dans un instant.'
      );
    } catch {
      setCheckoutError('Impossible de joindre le service de paiement. Réessayez dans un instant.');
    } finally {
      setLoadingPlan(null);
    }
  };

  const plans = [
    {
      key: 'SOLO' as const,
      slug: 'standard' as const,
      name: PLAN_LIMITS.SOLO.name,
      tagline:
        'Pour les indépendants et TPE qui veulent encaisser plus vite et automatiser l’essentiel.',
      price: `${standardPrice}\u00A0€`,
      period: 'HT\u00A0/\u00A0mois',
      annualNote:
        activeInterval === 'year'
          ? `Facturé ${PLAN_LIMITS.SOLO.annualTotalHtEur}\u00A0€ HT/an`
          : null,
      guestHref: `/inscription?plan=standard${activeInterval === 'year' ? '&interval=year' : ''}`,
      cta: authState === 'authenticated_active' ? 'Accéder à mon espace' : 'Choisir Standard',
      subNote: '7 jours inclus avant facturation · résiliable à tout moment.',
      recommended: false,
      perks: [
        `${PLAN_LIMITS.SOLO.maxActiveDocsMonthly} devis, factures et dossiers suivis / mois`,
        `${PLAN_LIMITS.SOLO.maxContacts} clients / contacts`,
        'Relances automatisées : séquences email standards',
        `IA Vision : ${PLAN_LIMITS.SOLO.visionExtractionsPerMonth} analyses PDF / mois`,
        `Assistant IA : ${PLAN_LIMITS.SOLO.aiChatMonthlyLimit} requêtes / mois`,
        'Page de rendez-vous /rdv/[slug] : 1 type de RDV',
        '1 boîte mail (SMTP) · Exports CSV simples',
        '1 utilisateur · Support email standard',
      ],
    },
    {
      key: 'PRO' as const,
      slug: 'pro' as const,
      name: PLAN_LIMITS.PRO.name,
      tagline: 'Le cockpit commercial et recouvrement complet propulsé par l’IA.',
      price: `${proPrice}\u00A0€`,
      period: 'HT\u00A0/\u00A0mois',
      annualNote:
        activeInterval === 'year'
          ? `Facturé ${PLAN_LIMITS.PRO.annualTotalHtEur}\u00A0€ HT/an`
          : null,
      guestHref: `/inscription?plan=pro${activeInterval === 'year' ? '&interval=year' : ''}`,
      cta: authState === 'authenticated_active' ? 'Accéder à mon espace' : 'Choisir Pro',
      subNote: '7 jours inclus avant facturation · résiliable à tout moment.',
      recommended: true,
      perks: [
        'Devis, factures et dossiers suivis : illimités (usage raisonnable)',
        'Clients / contacts : illimités',
        'Relances automatisées : scénarios illimités et personnalisés par client',
        `IA Vision : ${PLAN_LIMITS.PRO.visionExtractionsPerMonth} analyses PDF / mois`,
        `Assistant IA : usage élevé (${PLAN_LIMITS.PRO.aiChatMonthlyLimit} requêtes / mois)`,
        `Notes post-réunion IA incluses (${PLAN_LIMITS.PRO.maxMeetingNotesMonthly} / mois)`,
        'Page de RDV /rdv/[slug] : types multiples et règles avancées',
        `Jusqu’à ${PLAN_LIMITS.PRO.maxInboxes} boîtes mail · Webhooks Make / Zapier & exports complets`,
        'Tableaux de bord & suivi de trésorerie avancés',
        'Support prioritaire · Multi-utilisateurs (jusqu’à 3 — Bientôt)',
      ],
    },
  ];

  const comparisonRows: Array<{
    feature: string;
    standard: string;
    pro: string;
  }> = [
    {
      feature: 'Devis, factures & dossiers suivis',
      standard: '50 / mois',
      pro: 'Illimités (usage raisonnable)',
    },
    {
      feature: 'Clients / contacts',
      standard: '150',
      pro: 'Illimités',
    },
    {
      feature: 'Relances automatisées',
      standard: 'Séquences email standards',
      pro: 'Scénarios illimités & personnalisés',
    },
    {
      feature: 'IA Vision (extraction PDF)',
      standard: '15 / mois',
      pro: '150 / mois',
    },
    {
      feature: 'Assistant IA (rédaction & stratégie)',
      standard: '20 requêtes / mois',
      pro: '300 requêtes / mois',
    },
    {
      feature: 'Notes post-réunion IA',
      standard: 'Non inclus',
      pro: 'Inclus (50 / mois)',
    },
    {
      feature: 'Page de rendez-vous /rdv/[slug]',
      standard: '1 type de RDV',
      pro: 'Multiples & règles avancées',
    },
    {
      feature: 'Connexions boîte mail',
      standard: '1 boîte mail (SMTP)',
      pro: 'Jusqu’à 3 boîtes mail',
    },
    {
      feature: 'Exports & Webhooks (Make / Zapier)',
      standard: 'Export CSV simple',
      pro: 'Webhooks & exports complets',
    },
    {
      feature: 'Utilisateurs',
      standard: '1 utilisateur',
      pro: 'Jusqu’à 3 (Bientôt)',
    },
    {
      feature: 'Support',
      standard: 'Email standard',
      pro: 'Prioritaire',
    },
  ];

  return (
    <div className="min-h-screen bg-[#F8F8FC] p-4 sm:p-8">
      <div className="mx-auto max-w-5xl rounded-[10px] border border-[#E6E6F0] bg-white p-6 shadow-[0_12px_40px_rgba(17,16,24,0.05)] sm:p-10">
        <div className="flex items-center justify-between border-b border-[#E6E6F0] pb-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#525166] hover:text-[#111018]"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} /> Retour
          </Link>
          <div className="flex items-center gap-2 font-bold text-[#111018]">
            <BrandMark size={28} />
            Avelonn Recover
          </div>
          {authState !== 'guest' ? (
            <Link
              href={authState === 'authenticated_active' ? '/dashboard' : '/connexion'}
              className="text-xs font-semibold text-[#635BFF] hover:underline"
            >
              {authState === 'authenticated_active' ? 'Mon espace →' : 'Compte connecté'}
            </Link>
          ) : (
            <Link
              href="/connexion"
              className="text-xs font-semibold text-[#635BFF] hover:underline"
            >
              Se connecter
            </Link>
          )}
        </div>

        {notice && (
          <div className="mt-6 rounded-[8px] border border-[#E6E6F0] border-l-2 border-l-[#635BFF] bg-[#F4F3FF] px-4 py-3 text-xs font-medium text-[#111018]">
            {notice === 'subscription_required' &&
              'Choisissez une formule (Standard ou Pro) pour activer votre espace et accéder au tableau de bord.'}
            {notice === 'checkout_canceled' &&
              'Le paiement Stripe a été annulé. Vous pouvez sélectionner votre formule ci-dessous à tout moment.'}
            {notice === 'checkout_unavailable' &&
              'Le service de paiement est momentanément indisponible. Réessayez dans un instant.'}
          </div>
        )}

        {checkoutError && (
          <div className="mt-4 rounded-[8px] border border-[#C24136]/30 bg-[#FCEEEA] px-4 py-3 text-xs font-medium text-[#9B2C2C]">
            {checkoutError}
          </div>
        )}

        <div className="mt-8 text-center">
          <h1 className="text-3xl font-bold tracking-tight text-[#111018]">
            Encaissez plus vite, gardez la maîtrise
          </h1>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-[#525166]">
            Des formules claires orientées trésorerie récupérée, temps gagné et puissance IA. Zéro commission sur vos factures.
          </p>

          {annualEnabled && (
            <div className="mt-5 inline-flex items-center gap-1 rounded-[6px] border border-[#E6E6F0] bg-[#F8F8FC] p-1">
              <button
                type="button"
                onClick={() => setInterval('month')}
                className={`rounded-[5px] px-4 py-1.5 text-xs font-semibold transition-colors ${
                  activeInterval === 'month' ? 'bg-[#111018] text-white' : 'text-[#525166]'
                }`}
              >
                Mensuel
              </button>
              <button
                type="button"
                onClick={() => setInterval('year')}
                className={`inline-flex items-center gap-1.5 rounded-[5px] px-4 py-1.5 text-xs font-semibold transition-colors ${
                  activeInterval === 'year' ? 'bg-[#111018] text-white' : 'text-[#525166]'
                }`}
              >
                Annuel
                <span className="rounded-[4px] bg-[#ECF6F1] px-2 py-0.5 text-xs font-bold text-[#1F5E42]">
                  2&nbsp;mois offerts
                </span>
              </button>
            </div>
          )}
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {plans.map((p) => (
            <div
              key={p.key}
              className={`flex flex-col justify-between rounded-[10px] border bg-white p-6 sm:p-7 ${
                p.recommended
                  ? 'border-[#635BFF] ring-1 ring-[#635BFF]/30 shadow-[0_14px_40px_rgba(99,91,255,0.12)]'
                  : 'border-[#E6E6F0]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xl font-bold text-[#111018]">{p.name}</h2>
                  {p.recommended && (
                    <span className="rounded-full bg-[#EEF0FF] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#5249EA]">
                      Recommandé
                    </span>
                  )}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#525166]">{p.tagline}</p>

                <div className="mt-4 flex flex-wrap items-baseline gap-1.5">
                  <span className="font-mono text-4xl font-bold tabular-nums text-[#111018]">
                    {p.price}
                  </span>
                  <span className="whitespace-nowrap text-xs font-medium text-[#525166]">
                    {p.period}
                  </span>
                </div>
                {p.annualNote && (
                  <p className="mt-1 text-xs text-[#6E7891]">{p.annualNote}</p>
                )}

                <ul className="mt-6 space-y-2.5 border-t border-[#E6E6F0] pt-5">
                  {p.perks.map((perk) => (
                    <li key={perk} className="flex items-start gap-2 text-xs text-[#111018]">
                      <CheckCircle2
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#635BFF]"
                        strokeWidth={1.75}
                      />
                      <span>{perk}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-7 space-y-2">
                {authState === 'authenticated_no_sub' ? (
                  <button
                    type="button"
                    disabled={loadingPlan !== null}
                    onClick={() => void handleStartCheckout(p.slug)}
                    className={`flex w-full items-center justify-center gap-2 rounded-[7px] px-4 py-3 text-xs font-semibold transition-all disabled:opacity-60 ${
                      p.recommended
                        ? 'bg-gradient-to-b from-[#7870FF] to-[#635BFF] text-white shadow-[0_8px_24px_rgba(99,91,255,0.28)] hover:brightness-110'
                        : 'border border-[#111018] bg-white text-[#111018] hover:bg-[#F3F3F8]'
                    }`}
                  >
                    {loadingPlan === p.slug && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {p.cta}
                  </button>
                ) : (
                  <Link
                    href={authState === 'authenticated_active' ? '/dashboard' : p.guestHref}
                    className={`flex items-center justify-center rounded-[7px] px-4 py-3 text-xs font-semibold transition-all ${
                      p.recommended
                        ? 'bg-gradient-to-b from-[#7870FF] to-[#635BFF] text-white shadow-[0_8px_24px_rgba(99,91,255,0.28)] hover:brightness-110'
                        : 'border border-[#111018] bg-white text-[#111018] hover:bg-[#F3F3F8]'
                    }`}
                  >
                    {p.cta}
                  </Link>
                )}
                <p className="text-center text-[11px] text-[#6E7891]">{p.subNote}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Comparatif Standard vs Pro */}
        <div className="mt-10 overflow-hidden rounded-[8px] border border-[#E6E6F0]">
          <div className="bg-[#111018] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-white">
            Comparatif Standard vs Pro
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E6E6F0] bg-[#F8F8FC] text-[#525166]">
                <tr>
                  <th className="px-5 py-3 font-semibold">Fonctionnalité</th>
                  <th className="px-5 py-3 font-semibold">Standard</th>
                  <th className="px-5 py-3 font-semibold text-[#5249EA]">Pro</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E6F0] bg-white">
                {comparisonRows.map((row) => (
                  <tr key={row.feature} className="hover:bg-[#F8F8FC]">
                    <td className="px-5 py-3 font-medium text-[#111018]">{row.feature}</td>
                    <td className="px-5 py-3 text-[#525166]">
                      {row.standard === 'Non inclus' ? (
                        <span className="inline-flex items-center gap-1 text-[#9CA3AF]">
                          <Minus className="h-3.5 w-3.5" /> Non inclus
                        </span>
                      ) : (
                        row.standard
                      )}
                    </td>
                    <td className="px-5 py-3 font-semibold text-[#111018]">{row.pro}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-4 text-xs text-[#6E7891]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-[#635BFF]" strokeWidth={1.5} />
            Paiement SaaS sécurisé Stripe (Standard / Pro) · Zéro commission sur vos factures
          </span>
          <span>·</span>
          <span>Paiement annuel par virement SEPA disponible sur demande.</span>
        </div>
      </div>
    </div>
  );
}
