'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Zap, Mail, Loader2 } from 'lucide-react';
import { createClient, isSupabaseClientConfigured } from '@/lib/supabase/client';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isSupabaseClientConfigured()) {
      setSent(true);
      return;
    }
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/callback?next=/settings`,
      });
      if (resetErr) {
        setError('Le service de réinitialisation est momentanément indisponible. Réessayez dans quelques instants.');
      } else {
        setSent(true);
      }
    } catch {
      setError('Le service de réinitialisation est momentanément indisponible. Réessayez dans quelques instants.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-avelonn-violet p-4">
      <div className="w-full max-w-md rounded-3xl border border-border-subtle bg-surface-card p-8 shadow-2xl">
        <Link href="/" className="mb-6 inline-flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-avelonn-violet text-white">
            <Zap className="h-4 w-4" />
          </div>
          <span className="text-base font-bold text-text-primary">Avelonn Recover</span>
        </Link>

        <h1 className="text-2xl font-bold text-text-primary">Réinitialiser le mot de passe</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Recevez un lien de connexion sécurisé par email.
        </p>

        {sent ? (
          <div className="mt-6 rounded-2xl bg-status-paid-bg p-4 text-sm text-status-paid">
            Si un compte correspond à <strong>{email}</strong>, un lien vient d’être envoyé.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-text-secondary">
                Email professionnel
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-border-subtle bg-surface-frame px-3.5 py-2.5 text-sm outline-none focus:border-avelonn-violet focus:bg-white"
              />
            </div>
            {error && (
              <p className="rounded-xl bg-status-overdue-bg px-3.5 py-2.5 text-xs font-medium text-status-overdue">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-avelonn-ink px-5 py-3 text-sm font-semibold text-white hover:bg-avelonn-violet disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
              Envoyer le lien
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-xs text-text-secondary">
          <Link href="/login" className="font-semibold text-avelonn-violet hover:underline">
            Retour à la connexion
          </Link>
        </p>
      </div>
    </div>
  );
}
