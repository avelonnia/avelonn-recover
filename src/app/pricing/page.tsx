import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Zap } from 'lucide-react';

export default function PricingPage() {
  const plans = [
    { name: 'Essai', price: '0 €', period: '14 jours', tier: 'TRIAL', perks: ['15 extractions IA Vision', '5 Playbooks', 'Co-pilote 1 clic'] },
    { name: 'Solo', price: '29 €', period: '/ mois', tier: 'SOLO', perks: ['PDF & CSV illimités', 'Transfert email BCC', 'Modes Co-pilote & Auto'] },
    { name: 'Pro', price: '79 €', period: '/ mois', tier: 'PRO', perks: ['Tout Solo', 'Webhook Make / Zapier', 'Cap 500 envois / jour'] },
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
        <h1 className="mt-8 text-center text-3xl font-bold text-text-primary">Tarifs transparents</h1>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {plans.map((p) => (
            <div key={p.name} className="flex flex-col justify-between rounded-3xl border border-border-subtle p-6">
              <div>
                <h2 className="text-lg font-bold text-text-primary">{p.name}</h2>
                <div className="mt-3 font-mono text-3xl font-bold tabular-nums">{p.price} <span className="text-xs font-normal text-text-secondary">{p.period}</span></div>
                <ul className="mt-5 space-y-2">
                  {p.perks.map((perk) => (
                    <li key={perk} className="flex items-center gap-2 text-xs font-medium text-text-primary">
                      <CheckCircle2 className="h-3.5 w-3.5 text-status-paid" /> {perk}
                    </li>
                  ))}
                </ul>
              </div>
              <Link
                href={`/signup?plan=${p.tier}`}
                className="mt-6 block rounded-full bg-avelonn-ink px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-avelonn-violet"
              >
                Choisir {p.name}
              </Link>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
