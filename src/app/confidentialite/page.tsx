import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { BrandMark } from '@/components/ui/BrandLogo';

export default function ConfidentialitePage() {
  return (
    <div className="min-h-screen bg-[#F7F6F2] p-4 sm:p-8">
      <div className="mx-auto max-w-3xl rounded-[6px] border border-[#E4E2DC] bg-white p-6 sm:p-10">
        <div className="flex items-center justify-between border-b border-[#E4E2DC] pb-4">
          <Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold text-[#526071] hover:text-[#0B1320]">
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} /> Retour à l’accueil
          </Link>
          <div className="flex items-center gap-2 font-bold text-[#0B1320]">
            <BrandMark size={24} /> Avelonn Recover
          </div>
        </div>

        <h1 className="mt-6 text-2xl font-extrabold text-[#0B1320]">Politique de confidentialité (RGPD)</h1>
        <div className="mt-6 space-y-5 text-sm leading-relaxed text-[#526071]">
          <section>
            <h2 className="font-bold text-[#0B1320]">1. Responsable de traitement</h2>
            <p className="mt-1">
              Les données collectées sur Avelonn Recover sont traitées par <strong>[RAISON SOCIALE]</strong>, joignable à l’adresse [EMAIL DPO / CONTACT RGPD].
            </p>
          </section>

          <section>
            <h2 className="font-bold text-text-primary">2. Données collectées &amp; finalités</h2>
            <p className="mt-1">
              Nous traitons uniquement les données nécessaires à la gestion de votre compte, à l’extraction documentaire que vous déclenchez, à l’envoi des emails de suivi que vous configurez et à la facturation de votre abonnement SaaS via Stripe.
            </p>
          </section>

          <section>
            <h2 className="font-bold text-text-primary">3. Sous-traitants techniques</h2>
            <p className="mt-1">
              Authentification et base de données : Supabase · Hébergement applicatif : Vercel · Envoi d’emails : Resend · Abonnements SaaS : Stripe · Extraction IA Vision : Google Gemini / OpenAI (sans entraînement sur vos documents).
            </p>
          </section>

          <section>
            <h2 className="font-bold text-text-primary">4. Vos droits (accès, export, suppression)</h2>
            <p className="mt-1">
              Vous pouvez exporter l’intégralité de vos données au format JSON ou supprimer définitivement votre compte et vos pièces jointes à tout moment depuis <strong>Paramètres → Données &amp; Sécurité</strong>, ou en écrivant à [EMAIL DPO / CONTACT RGPD].
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
