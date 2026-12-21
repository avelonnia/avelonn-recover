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
    <div className="w-full rounded-3xl border border-border-subtle bg-white p-6 sm:p-8 shadow-2xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-avelonn-violet-soft px-3 py-1 text-xs font-semibold text-avelonn-violet">
            <Sparkles className="h-3.5 w-3.5" />
            Bac à sable interactif
          </span>
          <h2 className="mt-3 text-xl font-bold text-text-primary">Accéder à la démo interactive</h2>
          <p className="mt-1 text-xs text-text-secondary">
            Explorez immédiatement le cockpit complet avec données de test (factures, devis, relances, PDF &amp; QR SEPA).
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="rounded-lg p-1.5 text-text-secondary hover:bg-surface-frame"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-text-secondary">
            Email professionnel *
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="prenom@entreprise.fr"
            className="w-full rounded-xl border border-border-subtle bg-surface-frame px-3.5 py-2.5 text-sm outline-none focus:border-avelonn-violet focus:bg-white"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-text-secondary">
            Nom d’entreprise (optionnel)
          </label>
          <input
            type="text"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder="Atelier Horizon SAS"
            className="w-full rounded-xl border border-border-subtle bg-surface-frame px-3.5 py-2.5 text-sm outline-none focus:border-avelonn-violet focus:bg-white"
          />
        </div>

        <label className="flex items-start gap-2.5 rounded-xl border border-border-subtle bg-surface-frame/60 p-3 text-xs text-text-secondary cursor-pointer">
          <input
            type="checkbox"
            checked={gdprConsent}
            onChange={(e) => setGdprConsent(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded accent-avelonn-violet"
          />
          <span>
            J’accepte de recevoir un lien récapitulatif vers cette démo et la création de compte. Voir la{' '}
            <Link href="/confidentialite" className="font-semibold text-avelonn-violet underline">
              politique de confidentialité
            </Link>
            .
          </span>
        </label>

        {error && (
          <p className="rounded-xl bg-status-overdue-bg px-3.5 py-2.5 text-xs font-medium text-status-overdue">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-full bg-avelonn-ink px-5 py-3 text-sm font-semibold text-white transition hover:bg-avelonn-violet disabled:opacity-60"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md">
        <DemoLeadForm source={source} initialEmail={initialEmail} onClose={onClose} />
      </div>
    </div>
  );
}
