'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, MailX, Loader2 } from 'lucide-react';

function UnsubscribeContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get('t') ?? '';
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/unsubscribe?t=${encodeURIComponent(token)}`, {
        method: 'POST',
      });
      if (!res.ok) {
        setError('Lien invalide ou expiré.');
        return;
      }
      setDone(true);
    } catch {
      setError('Impossible de traiter votre demande.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] p-4">
      <div className="w-full max-w-md rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center">
        {done ? (
          <>
            <CheckCircle2 className="mx-auto h-10 w-10 text-[#34D399]" strokeWidth={1.5} />
            <h1 className="mt-4 text-xl font-bold text-[var(--ink-primary)]">Désinscription confirmée</h1>
            <p className="mt-2 text-sm text-[var(--ink-secondary)]">
              Vous ne recevrez plus de messages de prospection ou de réactivation de cet expéditeur.
            </p>
          </>
        ) : (
          <>
            <MailX className="mx-auto h-10 w-10 text-[var(--brand-accent-text)]" strokeWidth={1.5} />
            <h1 className="mt-4 text-xl font-bold text-[var(--ink-primary)]">Se désinscrire des suivis</h1>
            <p className="mt-2 text-sm text-[var(--ink-secondary)]">
              Cliquez ci-dessous pour confirmer l’arrêt des messages de suivi commercial.
            </p>
            {error && (
              <p className="mt-4 rounded-[6px] border border-[#5C242C] bg-[#2A1419] px-3 py-2 text-xs font-medium text-[#F87171]">
                {error}
              </p>
            )}
            <button
              type="button"
              disabled={!token || loading}
              onClick={handleConfirm}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-[6px] bg-[#F8FAFC] px-5 py-3 text-sm font-semibold text-[#090A14] transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirmer ma désinscription
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export default function UnsubscribePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg-canvas)]" />}>
      <UnsubscribeContent />
    </Suspense>
  );
}
