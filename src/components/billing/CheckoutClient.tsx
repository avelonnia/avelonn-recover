'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Lock,
  ShieldCheck,
  Loader2,
  Clock,
  X,
} from 'lucide-react';
import { PLAN_LIMITS } from '@/lib/plans';
import { BrandMark } from '@/components/ui/BrandLogo';

interface CheckoutClientProps {
  initialPlan: 'SOLO' | 'PRO';
  initialInterval?: 'month' | 'year';
  annualEnabled?: boolean;
  isLoggedIn: boolean;
  isDemo: boolean;
  userEmail: string | null;
  canceled: boolean;
  autoStart?: boolean;
}

const PLANS = {
  SOLO: {
    name: PLAN_LIMITS.SOLO.name,
    monthlyEur: PLAN_LIMITS.SOLO.monthlyHtEur,
    annualMonthlyEur: PLAN_LIMITS.SOLO.annualMonthlyHtEur,
    annualTotalEur: PLAN_LIMITS.SOLO.annualTotalHtEur,
    tagline: 'Pour les indépendants et TPE qui veulent encaisser plus vite',
    features: [
      `${PLAN_LIMITS.SOLO.maxActiveDocsMonthly} devis, factures et dossiers suivis / mois`,
      `${PLAN_LIMITS.SOLO.maxContacts} clients / contacts`,
      `${PLAN_LIMITS.SOLO.maxExtractions} analyses IA Vision / mois · ${PLAN_LIMITS.SOLO.aiChatMonthlyLimit} requêtes Assistant IA / mois`,
      '1 boîte mail SMTP · 1 type de RDV /rdv/[slug]',
      'Emails bilingues FR / EN + IBAN & QR SEPA',
    ],
  },
  PRO: {
    name: PLAN_LIMITS.PRO.name,
    monthlyEur: PLAN_LIMITS.PRO.monthlyHtEur,
    annualMonthlyEur: PLAN_LIMITS.PRO.annualMonthlyHtEur,
    annualTotalEur: PLAN_LIMITS.PRO.annualTotalHtEur,
    tagline: 'Le cockpit commercial et recouvrement complet propulsé par l’IA',
    features: [
      'Devis, factures & contacts illimités (usage raisonnable)',
      `${PLAN_LIMITS.PRO.maxExtractions} analyses IA Vision / mois · ${PLAN_LIMITS.PRO.aiChatMonthlyLimit} requêtes Assistant IA`,
      `Notes post-réunion IA incluses (${PLAN_LIMITS.PRO.maxMeetingNotesMonthly} / mois)`,
      `Jusqu’à ${PLAN_LIMITS.PRO.maxInboxes} boîtes mail · Webhooks Make / Zapier`,
      'Support prioritaire & suivi de trésorerie avancé',
    ],
  },
} as const;

export function CheckoutClient({
  initialPlan,
  initialInterval = 'month',
  annualEnabled = false,
  isLoggedIn,
  isDemo,
  userEmail,
  canceled,
  autoStart = false,
}: CheckoutClientProps) {
  const router = useRouter();
  const autoStartedRef = useRef(false);
  const [plan, setPlan] = useState<'SOLO' | 'PRO'>(initialPlan);
  const [interval, setInterval] = useState<'month' | 'year'>(annualEnabled ? initialInterval : 'month');
  const [email, setEmail] = useState(userEmail ?? '');
  const [loading, setLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const activeInterval = annualEnabled ? interval : 'month';
  const selected = PLANS[plan];
  const displayMonthly = activeInterval === 'year' ? selected.annualMonthlyEur : selected.monthlyEur;
  const dueTodayEur = activeInterval === 'year' ? selected.annualTotalEur : selected.monthlyEur;

  const handlePayWithStripe = async () => {
    setCheckoutError(null);
    setLoading(true);
    try {
      await fetch('/api/demo/exit', { method: 'POST' }).catch(() => undefined);

      if (!isLoggedIn || isDemo) {
        const cleanEmail = email.trim();
        const emailParam =
          cleanEmail && cleanEmail.includes('@') ? `&email=${encodeURIComponent(cleanEmail)}` : '';
        router.push(
          `/signup?intent=checkout&plan=${plan.toLowerCase()}&interval=${activeInterval}${emailParam}`
        );
        return;
      }

      const res = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: plan.toLowerCase(), interval: activeInterval }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.url) {
        window.location.assign(json.url);
        return;
      }
      if (json.error === 'STRIPE_NOT_CONFIGURED') {
        setCheckoutError('Le paiement n’est pas encore disponible sur cet environnement.');
        return;
      }
      setCheckoutError(
        json.message || 'Le paiement en ligne est momentanément indisponible. Réessayez dans un instant.'
      );
    } catch {
      setCheckoutError('Impossible de joindre le service de paiement. Réessayez dans un instant.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (autoStart && isLoggedIn && !isDemo && !canceled && !autoStartedRef.current) {
      autoStartedRef.current = true;
      void handlePayWithStripe();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, isLoggedIn, isDemo, canceled]);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] p-3 sm:p-6 lg:p-10">
      <div className="mx-auto max-w-5xl overflow-hidden rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        {/* Top bar */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] px-6 py-4 sm:px-10">
          <Link
            href={isLoggedIn && !isDemo ? '/dashboard' : isDemo ? '/demo' : '/'}
            className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
            {isLoggedIn && !isDemo ? 'Retour au tableau de bord' : isDemo ? 'Retour à la démo' : 'Retour à l’accueil'}
          </Link>
          <div className="flex items-center gap-2">
            <BrandMark size={28} />
            <span className="text-sm font-bold text-[var(--ink-primary)]">Avelonn Recover</span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#ECF6F1] px-3 py-1 text-xs font-semibold text-[#1F5E42]">
            <Lock className="h-3.5 w-3.5" strokeWidth={1.5} />
            Paiement SaaS sécurisé Stripe
          </div>
        </header>

        {/* Funnel progress stepper */}
        <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-6 py-3 sm:px-10">
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-semibold sm:gap-3">
            {[
              { n: 1, label: '1. Formule', done: isLoggedIn && !isDemo, active: !isLoggedIn || isDemo },
              { n: 2, label: '2. Compte', done: isLoggedIn && !isDemo, active: false },
              { n: 3, label: '3. Paiement', done: false, active: isLoggedIn && !isDemo },
              { n: 4, label: '4. Votre espace', done: false, active: false },
            ].map((item, idx) => (
              <div key={item.n} className="flex items-center gap-2 sm:gap-3">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
                    item.active
                      ? 'bg-[var(--brand-accent)] text-white'
                      : item.done
                      ? 'bg-[#ECF6F1] text-[#1F5E42]'
                      : 'text-[var(--ink-muted)]'
                  }`}
                >
                  {item.done && <CheckCircle2 className="h-3 w-3" strokeWidth={2} />}
                  {item.label}
                </span>
                {idx < 3 && <span className="text-[var(--border-hairline)]">→</span>}
              </div>
            ))}
          </div>
        </div>

        <div className="grid gap-8 p-6 sm:p-10 lg:grid-cols-12">
          {/* Left: Plan Choice */}
          <div className="space-y-6 lg:col-span-7">
            <div>
              <h1 className="text-2xl font-extrabold text-[var(--ink-primary)] sm:text-3xl">
                Choisissez votre abonnement Avelonn Recover
              </h1>
              <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
                Une seule facture de 500&nbsp;€ récupérée finance plus d’un an d’abonnement Standard.
              </p>
            </div>

            {canceled && (
              <div className="rounded-[6px] border border-[var(--border-hairline)] border-l-2 border-l-[#D97706] bg-[#FDF6E9] px-4 py-3 text-xs font-medium text-[#8A5300]">
                Le paiement Stripe a été annulé. Vous pouvez ajuster votre formule ci-dessous à tout moment.
              </div>
            )}

            {annualEnabled && (
              <div className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-1">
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

            {/* Plan Cards */}
            <div className="grid gap-4 sm:grid-cols-2">
              {(['SOLO', 'PRO'] as const).map((tier) => {
                const p = PLANS[tier];
                const active = plan === tier;
                const price = activeInterval === 'year' ? p.annualMonthlyEur : p.monthlyEur;
                return (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setPlan(tier)}
                    className={`rounded-[6px] border p-5 text-left transition-colors ${
                      active
                        ? 'border-[var(--brand-accent)] border-l-2 bg-[var(--brand-accent-soft)]/40'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-base font-bold text-[var(--ink-primary)]">{p.name}</span>
                      {tier === 'PRO' && (
                        <span className="rounded-full bg-[var(--brand-accent-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand-accent-text)]">
                          Recommandé
                        </span>
                      )}
                    </div>
                    <div className="mt-3 flex flex-wrap items-baseline gap-1.5">
                      <span className="font-mono text-3xl font-bold tabular-nums text-[var(--ink-primary)]">
                        {price}&nbsp;€
                      </span>
                      <span className="whitespace-nowrap text-xs text-[var(--ink-secondary)]">
                        HT&nbsp;/&nbsp;mois
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-[var(--ink-secondary)]">{p.tagline}</p>
                    <ul className="mt-4 space-y-2">
                      {p.features.map((f) => (
                        <li key={f} className="flex items-start gap-2 text-xs text-[var(--ink-primary)]">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1F5E42]" strokeWidth={1.5} />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Stripe Checkout Summary */}
          <div className="lg:col-span-5">
            <div className="space-y-5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-6">
              <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-4">
                <div>
                  <div className="text-xs font-semibold text-[var(--ink-secondary)]">Récapitulatif</div>
                  <div className="text-lg font-bold text-[var(--ink-primary)]">
                    Avelonn Recover {selected.name}
                  </div>
                </div>
                <span className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1 font-mono text-xs font-semibold text-[var(--ink-primary)]">
                  {activeInterval === 'year' ? 'Annuel' : 'Mensuel'}
                </span>
              </div>

              {(!isLoggedIn || isDemo) && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[var(--ink-secondary)]">
                    Votre email professionnel
                  </label>
                  <div className="relative">
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="vous@entreprise.fr"
                      className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] py-2.5 pl-3.5 pr-9 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
                    />
                    {email.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setEmail('')}
                        aria-label="Effacer l’adresse email"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
                      >
                        <X className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between text-[var(--ink-secondary)]">
                  <span>Tarif {selected.name}</span>
                  <span className="font-mono font-semibold tabular-nums text-[var(--ink-primary)]">
                    {displayMonthly}&nbsp;€&nbsp;HT&nbsp;/&nbsp;mois
                  </span>
                </div>
                <div className="flex justify-between border-t border-[var(--border-hairline)] pt-3 text-sm font-bold text-[var(--ink-primary)]">
                  <span>Montant de l’abonnement</span>
                  <span className="font-mono text-lg tabular-nums text-[var(--brand-accent-text)]">
                    {dueTodayEur},00&nbsp;€&nbsp;HT&nbsp;/&nbsp;{activeInterval === 'year' ? 'an' : 'mois'}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                {checkoutError && (
                  <p className="rounded-[6px] border border-[#C24136]/30 bg-[#FCEEEA] px-3.5 py-2.5 text-xs font-medium text-[#9B2C2C]">
                    {checkoutError}
                  </p>
                )}
                <button
                  type="button"
                  disabled={loading}
                  onClick={handlePayWithStripe}
                  className="flex w-full items-center justify-center gap-2 rounded-[7px] bg-gradient-to-b from-[#7870FF] to-[#635BFF] px-5 py-3 text-sm font-semibold text-white shadow-[0_8px_24px_rgba(99,91,255,0.28)] transition-all hover:brightness-110 disabled:opacity-60"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CreditCard className="h-4 w-4" strokeWidth={1.5} />
                  )}
                  {isLoggedIn && !isDemo
                    ? `Choisir ${selected.name} via Stripe`
                    : `Créer mon espace & choisir ${selected.name}`}
                </button>
                <p className="text-center text-xs font-medium text-[var(--ink-secondary)]">
                  7 jours inclus avant facturation · résiliable à tout moment.
                </p>
              </div>

              <div className="space-y-2 pt-1 text-xs text-[var(--ink-secondary)]">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#1F5E42]" strokeWidth={1.5} />
                  <span>Résiliation en 1 clic depuis Paramètres &amp; Facturation</span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 shrink-0 text-[var(--brand-accent-text)]" strokeWidth={1.5} />
                  <span>Paiement annuel par virement SEPA disponible sur demande</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
