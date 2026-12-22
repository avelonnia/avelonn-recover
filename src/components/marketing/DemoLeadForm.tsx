'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Loader2, Sparkles, X } from 'lucide-react';
import { toast } from 'sonner';

interface DemoLeadFormProps {
  source?: string;
  nextPath?: string;
  initialEmail?: string;
  onClose?: () => void;
}

export function DemoLeadForm({
  source = 'web',
  nextPath = '/dashboard',
  initialEmail = '',
  onClose,
}: DemoLeadFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState(initialEmail);
  const [companyName, setCompanyName] = useState('');
  const [gdprConsent, setGdprConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !email.includes('@')) {
      setError('Veuillez saisir un email professionnel valide.');
      return;
    }
    if (!gdprConsent) {
      setError('Merci de cocher la case pour recevoir votre accès à la démo.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/demo/enter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          companyName: companyName.trim(),
          gdprConsent: true,
          source,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message || 'Impossible d’ouvrir la démo pour le moment.');
        return;
      }
      toast.success('Démo interactive prête\u00A0!');
      onClose?.();
      router.push(nextPath.startsWith('/') ? nextPath : '/dashboard');
      router.refresh();
    } catch {
      setError('Le service est momentanément indisponible. Réessayez dans quelques instants.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full rounded-[6px] border border-[#E6E6EE] bg-white p-6 sm:p-8">
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-[5px] border border-[#E6E6EE] bg-[#F2EEFF] px-2.5 py-1 text-xs font-semibold text-[#6E52F5]">
            <Sparkles className="h-3.5 w-3.5" strokeWidth={1.5} />
            Bac à sable interactif
          </span>
          <h2 className="mt-3 text-xl font-bold text-[#111018]">Accéder à la démo interactive</h2>
          <p className="mt-1 text-xs text-[#555466]">
            Explorez immédiatement le cockpit complet avec données de test (factures, devis, relances, PDF &amp; QR SEPA).
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="rounded-[5px] border border-transparent p-1.5 text-[#555466] transition-colors hover:border-[#E6E6EE] hover:bg-[#F3F3F7]"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#555466]">
            Email professionnel *
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="prenom@entreprise.fr"
            className="w-full rounded-[6px] border border-[#E6E6EE] bg-[#F8F8FB] px-3.5 py-2.5 text-sm text-[#111018] outline-none focus:border-[#6E52F5] focus:bg-white"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#555466]">
            Nom d’entreprise (optionnel)
          </label>
          <input
            type="text"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder="Atelier Horizon SAS"
            className="w-full rounded-[6px] border border-[#E6E6EE] bg-[#F8F8FB] px-3.5 py-2.5 text-sm text-[#111018] outline-none focus:border-[#6E52F5] focus:bg-white"
          />
        </div>

        <label className="flex items-start gap-2.5 rounded-[6px] border border-[#E6E6EE] bg-[#F8F8FB] p-3 text-xs text-[#555466] cursor-pointer">
          <input
            type="checkbox"
            checked={gdprConsent}
            onChange={(e) => setGdprConsent(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded accent-[#6E52F5]"
          />
          <span>
            J’accepte de recevoir un lien récapitulatif vers cette démo et la création de compte. Voir la{' '}
            <Link href="/confidentialite" className="font-semibold text-[#6E52F5] underline">
              politique de confidentialité
            </Link>
            .
          </span>
        </label>

        {error && (
          <p className="rounded-[6px] border border-[#C24136]/30 bg-[#FCEEEA] px-3.5 py-2.5 text-xs font-medium text-[#9B2C2C]">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-[6px] bg-[#6E52F5] px-5 py-3 text-sm font-semibold text-white transition-opacity hover:bg-[#5B3EE0] disabled:opacity-60"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" strokeWidth={1.5} />}
          Ouvrir la démo interactive
        </button>
      </form>
    </div>
  );
}

export function DemoLeadModal({
  open,
  onClose,
  source,
  initialEmail,
}: {
  open: boolean;
  onClose: () => void;
  source?: string;
  initialEmail?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111018]/45 p-4">
      <div className="w-full max-w-md">
        <DemoLeadForm source={source} initialEmail={initialEmail} onClose={onClose} />
      </div>
    </div>
  );
}
