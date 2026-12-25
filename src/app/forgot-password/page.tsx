'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Mail, Loader2 } from 'lucide-react';
import { createClient, isSupabaseClientConfigured } from '@/lib/supabase/client';
import { BrandLockup } from '@/components/ui/BrandLogo';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isSupabaseClientConfigured()) {
      setError('Le service de réinitialisation est momentanément indisponible sur cet environnement.');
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
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] p-4">
      <div className="w-full max-w-md rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8">
        <Link href="/" className="mb-6 inline-flex items-center">
          <BrandLockup className="h-9 w-auto" />
        </Link>

        <h1 className="text-2xl font-bold text-[var(--ink-primary)]">Réinitialiser le mot de passe</h1>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          Recevez un lien de connexion sécurisé par email.
        </p>

        {sent ? (
          <div className="mt-6 rounded-[6px] border border-[#1F7A54]/30 bg-[#ECF6F1] p-4 text-sm text-[#1F5E42]">
            Si un compte correspond à <strong>{email}</strong>, un lien vient d’être envoyé.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--ink-secondary)]">
                Email professionnel
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
              />
            </div>
            {error && (
              <p className="rounded-[6px] border border-[#C24136]/30 bg-[#FCEEEA] px-3.5 py-2.5 text-xs font-medium text-[#9B2C2C]">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-[6px] bg-[var(--brand-accent)] px-5 py-3 text-sm font-semibold text-white transition-opacity hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" strokeWidth={1.5} />}
              Envoyer le lien
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-xs text-[var(--ink-secondary)]">
          <Link href="/connexion" className="font-semibold text-[var(--brand-accent-text)] hover:underline">
            Retour à la connexion
          </Link>
        </p>
      </div>
    </div>
  );
}
