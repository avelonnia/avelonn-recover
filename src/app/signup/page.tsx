'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Zap, ArrowRight, Loader2 } from 'lucide-react';
import { createClient, isSupabaseClientConfigured } from '@/lib/supabase/client';

export default function SignupPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!isSupabaseClientConfigured()) {
      setError('Variables Supabase manquantes dans .env.local.');
      return;
    }
    if (password.length < 8) {
      setError('Le mot de passe doit contenir au moins 8 caractères.');
      return;
    }
    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error: signUpErr } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/onboarding`,
        },
      });
      if (signUpErr) {
        setError(signUpErr.message);
        return;
      }
      if (data.session) {
        router.push('/onboarding');
        router.refresh();
      } else {
        setInfo('Vérifiez votre boîte mail pour confirmer votre compte et démarrer l’onboarding.');
      }
    } catch {
      setError('Erreur réseau lors de l’inscription.');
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

        <h1 className="text-2xl font-bold text-text-primary">Créer un espace</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Configurez vos relances intelligentes en 2 minutes sans changer de logiciel.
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
            <label className="mb-1.5 block text-xs font-semibold text-text-secondary">
              Mot de passe (8 caractères min.)
            </label>
            <input
              type="password"
              required
              minLength={8}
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
          {info && (
            <p className="rounded-xl bg-status-paid-bg px-3.5 py-2.5 text-xs font-medium text-status-paid">
              {info}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-avelonn-ink px-5 py-3 text-sm font-semibold text-white transition hover:bg-avelonn-violet disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
            Démarrer gratuitement
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-text-secondary">
          Déjà inscrit ?{' '}
          <Link href="/login" className="font-semibold text-avelonn-violet hover:underline">
            Se connecter
          </Link>
        </p>
      </div>
    </div>
  );
}
