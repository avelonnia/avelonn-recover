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
    <div className="flex min-h-screen items-center justify-center bg-surface-frame p-4">
      <div className="w-full max-w-md rounded-3xl border border-border-subtle bg-surface-card p-8 text-center shadow-sm">
        {done ? (
          <>
            <CheckCircle2 className="mx-auto h-10 w-10 text-status-paid" />
            <h1 className="mt-4 text-xl font-bold text-text-primary">Désinscription confirmée</h1>
            <p className="mt-2 text-sm text-text-secondary">
              Vous ne recevrez plus de messages de prospection ou de réactivation de cet expéditeur.
            </p>
          </>
        ) : (
          <>
            <MailX className="mx-auto h-10 w-10 text-avelonn-violet" />
            <h1 className="mt-4 text-xl font-bold text-text-primary">Se désinscrire des suivis</h1>
            <p className="mt-2 text-sm text-text-secondary">
              Cliquez ci-dessous pour confirmer l’arrêt des messages de suivi commercial.
            </p>
            {error && (
              <p className="mt-4 rounded-xl bg-status-overdue-bg px-3 py-2 text-xs font-medium text-status-overdue">
                {error}
              </p>
            )}
            <button
              type="button"
              disabled={!token || loading}
              onClick={handleConfirm}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-avelonn-ink px-5 py-3 text-sm font-semibold text-white hover:bg-avelonn-violet disabled:opacity-50"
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
    <Suspense fallback={<div className="min-h-screen bg-surface-frame" />}>
      <UnsubscribeContent />
    </Suspense>
  );
}
