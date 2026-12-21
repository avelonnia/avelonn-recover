'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Lock,
  ShieldCheck,
  Sparkles,
  Zap,
  Loader2,
  Clock,
} from 'lucide-react';
import { toast } from 'sonner';
import { PLAN_LIMITS } from '@/lib/plans';

interface CheckoutClientProps {
  initialPlan: 'SOLO' | 'PRO';
  initialInterval?: 'month' | 'year';
  isLoggedIn: boolean;
  isDemo: boolean;
  userEmail: string | null;
  canceled: boolean;
}

const PLANS = {
  SOLO: {
    name: 'Solo',
    monthlyEur: PLAN_LIMITS.SOLO.monthlyHtEur,
    annualMonthlyEur: PLAN_LIMITS.SOLO.annualMonthlyHtEur,
    annualTotalEur: PLAN_LIMITS.SOLO.annualTotalHtEur,
    tagline: 'Pour freelances, consultants et studios',
    features: [
      `${PLAN_LIMITS.SOLO.visionExtractionsPerMonth} extractions PDF IA Vision / mois + CSV illimité`,
      `Jusqu’à ${PLAN_LIMITS.SOLO.dailySendCapTotal} envois / jour`,
      'Adresse email BCC dédiée',
      'Modes Co-pilote & Automatique',
      'Emails bilingues FR / EN + IBAN & QR SEPA',
    ],
  },
  PRO: {
    name: 'Pro',
    monthlyEur: PLAN_LIMITS.PRO.monthlyHtEur,
    annualMonthlyEur: PLAN_LIMITS.PRO.annualMonthlyHtEur,
    annualTotalEur: PLAN_LIMITS.PRO.annualTotalHtEur,
    tagline: 'Pour agences, cabinets et PME en croissance',
    features: [
      `${PLAN_LIMITS.PRO.visionExtractionsPerMonth} extractions PDF IA Vision / mois`,
      `Cap d’envoi étendu jusqu’à ${PLAN_LIMITS.PRO.dailySendCapTotal} / jour`,
      'Webhook entrant Make / Zapier inclus',
      'Escalade auto & suivi multi-devises EUR/USD/GBP/CHF',
      'Support prioritaire sous 4\u00A0h ouvrées',
    ],
  },
} as const;

export function CheckoutClient({
  initialPlan,
  initialInterval = 'month',
  isLoggedIn,
  isDemo,
  userEmail,
  canceled,
}: CheckoutClientProps) {
  const [plan, setPlan] = useState<'SOLO' | 'PRO'>(initialPlan);
  const [interval, setInterval] = useState<'month' | 'year'>(initialInterval);
  const [email, setEmail] = useState(userEmail ?? '');
  const [loading, setLoading] = useState(false);
  const [simulatedSuccess, setSimulatedSuccess] = useState(false);

  const selected = PLANS[plan];
  const displayMonthly = interval === 'year' ? selected.annualMonthlyEur : selected.monthlyEur;

  const handlePayWithStripe = async () => {
    setLoading(true);
    try {
      if (!isLoggedIn || isDemo) {
        if (!email.trim() || !email.includes('@')) {
          toast.error('Renseignez votre email professionnel pour continuer.');
          return;
        }
        try {
          await fetch('/api/demo/enter', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: email.trim() }),
          });
        } catch {
          // Ignore network block
        }
        setSimulatedSuccess(true);
        toast.success(
          `Essai gratuit 14\u00A0jours activé pour ${selected.name} — aucun débit aujourd’hui.`
        );
        return;
      }

      const res = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: plan.toLowerCase(), interval, withTrial: true }),
      });
      const json = await res.json();
      if (res.ok && json.url) {
        window.location.href = json.url;
        return;
      }
      if (json.error === 'STRIPE_NOT_CONFIGURED') {
        setSimulatedSuccess(true);
        toast.info('Mode aperçu : l’espace d’essai reste actif sans débit.');
        return;
      }
      toast.error('Le paiement en ligne est momentanément indisponible. Réessayez dans un instant.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-avelonn-violet p-3 sm:p-6 lg:p-10">
      <div className="mx-auto max-w-5xl overflow-hidden rounded-[28px] bg-surface-card shadow-2xl">
        {/* Top bar */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border-subtle px-6 py-4 sm:px-10">
          <Link
            href={isLoggedIn || isDemo ? '/dashboard' : '/'}
            className="inline-flex items-center gap-2 text-xs font-semibold text-text-secondary hover:text-text-primary"
          >
            <ArrowLeft className="h-4 w-4" />
            {isLoggedIn || isDemo ? 'Retour au tableau de bord' : 'Retour à l’accueil'}
          </Link>
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-avelonn-violet text-white">
              <Zap className="h-4 w-4" />
            </div>
            <span className="text-sm font-bold text-text-primary">Avelonn Recover</span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-status-paid-bg px-3 py-1 text-xs font-semibold text-status-paid">
            <Lock className="h-3.5 w-3.5" />
            Paiement SaaS sécurisé Stripe
          </div>
        </header>

        <div className="grid gap-8 p-6 sm:p-10 lg:grid-cols-12">
          {/* Left: Plan Choice */}
          <div className="space-y-6 lg:col-span-7">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-avelonn-violet-soft px-3 py-1 text-xs font-semibold text-avelonn-violet">
                <Sparkles className="h-3.5 w-3.5" />
                14\u00A0jours d’essai gratuit · 0\u00A0€ débité aujourd’hui
              </span>
              <h1 className="mt-3 text-2xl font-extrabold text-text-primary sm:text-3xl">
                Choisissez votre abonnement Avelonn Recover
              </h1>
              <p className="mt-1.5 text-sm text-text-secondary">
                Une seule facture de 500\u00A0€ récupérée finance plus d’un an d’abonnement Solo.
              </p>
            </div>

            {canceled && (
              <div className="rounded-2xl border border-avelonn-amber/50 bg-avelonn-amber-soft px-4 py-3 text-xs font-medium text-status-warn">
                Le paiement Stripe a été annulé. Vous pouvez ajuster votre formule ci-dessous à tout moment.
              </div>
            )}

            {/* Billing interval toggle */}
            <div className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface-frame p-1">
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
                  -20\u00A0%
                </span>
              </button>
            </div>

            {/* Plan Cards */}
            <div className="grid gap-4 sm:grid-cols-2">
              {(['SOLO', 'PRO'] as const).map((tier) => {
                const p = PLANS[tier];
                const active = plan === tier;
                const price = interval === 'year' ? p.annualMonthlyEur : p.monthlyEur;
                return (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setPlan(tier)}
                    className={`rounded-3xl border p-5 text-left transition ${
                      active
                        ? 'border-avelonn-violet bg-avelonn-violet-soft/35 ring-2 ring-avelonn-violet/20'
                        : 'border-border-subtle bg-white hover:bg-surface-hover'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-base font-bold text-text-primary">{p.name}</span>
                      {tier === 'SOLO' && (
                        <span className="rounded-full bg-avelonn-violet px-2.5 py-0.5 text-[11px] font-semibold text-white">
                          Recommandé
                        </span>
                      )}
                    </div>
                    <div className="mt-3 flex flex-wrap items-baseline gap-1.5">
                      <span className="font-mono text-3xl font-bold tabular-nums text-text-primary">
                        {price}\u00A0€
                      </span>
                      <span className="whitespace-nowrap text-xs text-text-secondary">
                        HT\u00A0/\u00A0mois
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-text-secondary">{p.tagline}</p>
                    <ul className="mt-4 space-y-2">
                      {p.features.map((f) => (
                        <li key={f} className="flex items-start gap-2 text-xs text-text-primary">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-status-paid" />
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
            <div className="space-y-5 rounded-3xl border border-border-subtle bg-surface-frame p-6">
              <div className="flex items-center justify-between border-b border-border-subtle pb-4">
                <div>
                  <div className="text-xs font-semibold text-text-secondary">Récapitulatif</div>
                  <div className="text-lg font-bold text-text-primary">
                    Avelonn Recover {selected.name}
                  </div>
                </div>
                <span className="rounded-full bg-white px-3 py-1 font-mono text-xs font-semibold text-text-primary shadow-xs">
                  {interval === 'year' ? 'Annuel' : 'Mensuel'}
                </span>
              </div>

              {!isLoggedIn && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-text-secondary">
                    Votre email professionnel
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="vous@entreprise.fr"
                    className="w-full rounded-xl border border-border-subtle bg-white px-3.5 py-2.5 text-sm outline-none focus:border-avelonn-violet"
                  />
                </div>
              )}

              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between text-text-secondary">
                  <span>Période d’essai (14\u00A0jours)</span>
                  <span className="font-mono font-bold text-status-paid">0,00\u00A0€</span>
                </div>
                <div className="flex justify-between text-text-secondary">
                  <span>
                    Puis {interval === 'year' ? `${selected.annualTotalEur}\u00A0€\u00A0HT\u00A0/\u00A0an` : `${displayMonthly}\u00A0€\u00A0HT\u00A0/\u00A0mois`}
                  </span>
                  <span className="font-mono font-semibold text-text-primary">
                    {displayMonthly}\u00A0€\u00A0HT\u00A0/\u00A0mois
                  </span>
                </div>
                <div className="flex justify-between border-t border-border-subtle pt-3 text-sm font-bold text-text-primary">
                  <span>Total à payer aujourd’hui</span>
                  <span className="font-mono text-lg tabular-nums text-avelonn-violet">0,00\u00A0€</span>
                </div>
              </div>

              {simulatedSuccess ? (
                <div className="space-y-3 rounded-2xl border border-status-paid/30 bg-status-paid-bg p-4 text-xs text-status-paid">
                  <div className="font-bold">Essai {selected.name} activé\u00A0!</div>
                  <p>
                    Votre espace est prêt avec les avantages {selected.name} en mode découverte (aucun débit effectué).
                  </p>
                  <Link
                    href={isLoggedIn ? '/dashboard' : '/dashboard?demo=1'}
                    className="inline-flex w-full items-center justify-center rounded-full bg-avelonn-ink px-4 py-2.5 text-xs font-semibold text-white hover:bg-avelonn-violet"
                  >
                    Accéder au tableau de bord →
                  </Link>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={loading}
                  onClick={handlePayWithStripe}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-avelonn-ink px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-avelonn-violet disabled:opacity-60"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CreditCard className="h-4 w-4" />
                  )}
                  Démarrer les 14\u00A0jours gratuits via Stripe
                </button>
              )}

              <div className="space-y-2 pt-1 text-xs text-text-secondary">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-status-paid" />
                  <span>Annulation en 1 clic depuis Paramètres avant le 14ᵉ\u00A0jour</span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 shrink-0 text-avelonn-violet" />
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
