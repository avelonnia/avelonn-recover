import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { BrandMark } from '@/components/ui/BrandLogo';

export default function MentionsLegalesPage() {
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

        <h1 className="mt-6 text-2xl font-extrabold text-[var(--ink-primary)]">Mentions légales</h1>
        <div className="mt-6 space-y-5 text-sm leading-relaxed text-[var(--ink-secondary)]">
          <section>
            <h2 className="font-bold text-[var(--ink-primary)]">1. Éditeur du service</h2>
            <p className="mt-1">
              Le service SaaS <strong>Avelonn Recover</strong> est édité par <strong>[RAISON SOCIALE / NOM DE L’ENTREPRISE]</strong>,
              [FORME JURIDIQUE] au capital de [CAPITAL SOCIAL], immatriculée au RCS de [VILLE] sous le numéro [SIREN / SIRET].
              <br />
              Siège social : [ADRESSE COMPLÈTE].
              <br />
              N° TVA intracommunautaire : [NUMÉRO TVA].
              <br />
              Directeur de publication : [NOM DU DIRIGEANT] — Contact : [EMAIL CONTACT].
            </p>
          </section>

          <section>
            <h2 className="font-bold text-text-primary">2. Hébergement</h2>
            <p className="mt-1">
              L’application web est hébergée sur l’infrastructure cloud de <strong>Vercel Inc.</strong> (440 N Barranca Ave #4133, Covina, CA 91723, États-Unis)
              et les données applicatives sont hébergées par <strong>Supabase</strong> (région Europe / UE).
            </p>
          </section>

          <section>
            <h2 className="font-bold text-text-primary">3. Propriété intellectuelle</h2>
            <p className="mt-1">
              L’ensemble des éléments graphiques, interfaces, textes et logiciels composant Avelonn Recover demeure la propriété exclusive de l’éditeur.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
