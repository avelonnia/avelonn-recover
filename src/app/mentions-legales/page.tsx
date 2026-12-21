import Link from 'next/link';
import { ArrowLeft, Zap } from 'lucide-react';

export default function MentionsLegalesPage() {
  return (
    <div className="min-h-screen bg-avelonn-violet p-4 sm:p-8">
      <div className="mx-auto max-w-3xl rounded-[28px] bg-surface-card p-6 shadow-2xl sm:p-10">
        <div className="flex items-center justify-between border-b border-border-subtle pb-4">
          <Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold text-text-secondary hover:text-text-primary">
            <ArrowLeft className="h-4 w-4" /> Retour à l’accueil
          </Link>
          <div className="flex items-center gap-2 font-bold text-text-primary">
            <Zap className="h-4 w-4 text-avelonn-violet" /> Avelonn Recover
          </div>
        </div>

        <h1 className="mt-6 text-2xl font-extrabold text-text-primary">Mentions légales</h1>
        <div className="mt-6 space-y-5 text-sm leading-relaxed text-text-secondary">
          <section>
            <h2 className="font-bold text-text-primary">1. Éditeur du service</h2>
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
