import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Zap, ShieldCheck } from 'lucide-react';

export default function PricingPage() {
  const plans = [
    {
      name: 'Essai gratuit',
      price: '0 €',
      period: '14 jours',
      href: '/signup',
      cta: 'Commencer l’essai gratuit',
      highlight: false,
      perks: ['15 extractions IA Vision', '5 Playbooks configurables', 'Validation Co-pilote en 1 clic'],
    },
    {
      name: 'Solo',
      price: '29 €',
      period: '/ mois',
      href: '/checkout?plan=SOLO',
      cta: 'Choisir Solo via Stripe',
      highlight: true,
      perks: ['PDF IA Vision & CSV illimités', 'Adresse email BCC dédiée', 'Modes Co-pilote & Auto', 'Rentabilisé dès 1 facture'],
    },
    {
      name: 'Pro',
      price: '79 €',
      period: '/ mois',
      href: '/checkout?plan=PRO',
      cta: 'Choisir Pro via Stripe',
      highlight: false,
      perks: ['Tout le plan Solo', 'Webhook Make / Zapier', 'Cap 500 envois / jour', 'Support prioritaire'],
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
            14 jours gratuits · puis sans engagement
          </span>
          <h1 className="mt-3 text-3xl font-bold text-text-primary">Tarifs simples et rentables</h1>
          <p className="mt-2 text-sm text-text-secondary">
            Commencez librement, puis choisissez Solo ou Pro uniquement si Avelonn Recover vous fait récupérer du cash.
          </p>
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
                <div className="mt-3 font-mono text-3xl font-bold tabular-nums">
                  {p.price} <span className="text-xs font-normal text-text-secondary">{p.period}</span>
                </div>
                <ul className="mt-5 space-y-2">
                  {p.perks.map((perk) => (
                    <li key={perk} className="flex items-center gap-2 text-xs font-medium text-text-primary">
                      <CheckCircle2 className="h-3.5 w-3.5 text-status-paid" /> {perk}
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

        <div className="mt-8 flex items-center justify-center gap-2 text-xs text-text-secondary">
          <ShieldCheck className="h-4 w-4 text-status-paid" />
          Paiement sécurisé par Stripe · Annulation en 1 clic
        </div>
      </div>
    </div>
  );
}
