import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { PLAN_LIMITS, TRIAL_DURATION_DAYS } from '@/lib/plans';
import { BrandMark } from '@/components/ui/BrandLogo';

export default function CguCgvPage() {
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] p-4 sm:p-8">
      <div className="mx-auto max-w-3xl rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-10">
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-4">
          <Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]">
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} /> Retour à l’accueil
          </Link>
          <div className="flex items-center gap-2 font-bold text-[var(--ink-primary)]">
            <BrandMark size={24} /> Avelonn Recover
          </div>
        </div>

        <h1 className="mt-6 text-2xl font-extrabold text-[var(--ink-primary)]">Conditions Générales d’Utilisation &amp; de Vente (CGU / CGV)</h1>
        <div className="mt-6 space-y-5 text-sm leading-relaxed text-[var(--ink-secondary)]">
          <section>
            <h2 className="font-bold text-[var(--ink-primary)]">1. Objet du service</h2>
            <p className="mt-1">
              Avelonn Recover est un logiciel B2B d’assistance au suivi commercial, à l’édition de devis/factures et aux relances de créances.
              Avelonn Recover n’est ni un établissement de paiement ni une société de recouvrement judiciaire : aucun flux financier des clients finaux ne transite par la plateforme.
            </p>
          </section>

          <section>
            <h2 className="font-bold text-text-primary">2. Période d’essai &amp; abonnements</h2>
            <p className="mt-1">
              L’essai gratuit dure {TRIAL_DURATION_DAYS} jours sans obligation d’achat (1 seul essai par entreprise). À l’issue de la période d’essai, l’utilisateur peut souscrire aux formules Standard ({PLAN_LIMITS.SOLO.monthlyHtEur}&nbsp;€&nbsp;HT/mois) ou Pro ({PLAN_LIMITS.PRO.monthlyHtEur}&nbsp;€&nbsp;HT/mois), sans essai supplémentaire sur l’abonnement payant.
              Les abonnements SaaS sont facturés par carte bancaire via Stripe (ou par virement SEPA annuel sur demande à [EMAIL FACTURATION]) et sont résiliables à tout moment en un clic depuis le portail client.
            </p>
          </section>

          <section>
            <h2 className="font-bold text-text-primary">3. Responsabilité de l’utilisateur</h2>
            <p className="mt-1">
              L’utilisateur reste seul responsable de la vérification des données extraites par IA Vision, de la conformité fiscale de ses devis/factures et de la validité de ses coordonnées bancaires (IBAN/BIC) transmises à ses propres clients.
            </p>
          </section>

          <section>
            <h2 className="font-bold text-text-primary">4. Droit applicable</h2>
            <p className="mt-1">
              Les présentes conditions sont régies par le droit français. Tout litige relève des tribunaux compétents de [VILLE DU TRIBUNAL].
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
