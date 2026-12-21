'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Zap, ArrowRight, Loader2 } from 'lucide-react';
import { createClient, isSupabaseClientConfigured } from '@/lib/supabase/client';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isSupabaseClientConfigured()) {
      setError('Variables Supabase manquantes dans .env.local.');
      return;
    }
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: signInErr } = await supabase.auth.signInWithPassword({ email, password });
      if (signInErr) {
        setError(signInErr.message);
        return;
      }
      router.push('/dashboard');
      router.refresh();
    } catch {
      setError('Erreur réseau lors de la connexion.');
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

        <h1 className="text-2xl font-bold text-text-primary">Connexion</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Accédez à votre cockpit de relances et recouvrement.
        </p>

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
              placeholder="vous@entreprise.fr"
              className="w-full rounded-xl border border-border-subtle bg-surface-frame px-3.5 py-2.5 text-sm outline-none focus:border-avelonn-violet focus:bg-white"
            />
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-text-secondary">Mot de passe</label>
              <Link href="/forgot-password" className="text-xs font-medium text-avelonn-violet hover:underline">
                Oublié ?
              </Link>
            </div>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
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
            className="flex w-full items-center justify-center gap-2 rounded-full bg-avelonn-ink px-5 py-3 text-sm font-semibold text-white transition hover:bg-avelonn-violet disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
            Se connecter
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-text-secondary">
          Pas encore de compte ?{' '}
          <Link href="/signup" className="font-semibold text-avelonn-violet hover:underline">
            Créer un espace gratuit
          </Link>
        </p>
      </div>
    </div>
  );
}
