'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Zap, ArrowRight, Loader2, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { createClient, isSupabaseClientConfigured } from '@/lib/supabase/client';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  const enterDiscoveryTrial = async (userEmail?: string) => {
    try {
      await fetch('/api/demo/enter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userEmail ? { email: userEmail } : {}),
      });
    } catch {
      // Fallback to query param activation below
    }
    toast.success('Accès essai 14\u00A0jours activé\u00A0!');
    router.push('/dashboard?demo=1');
    router.refresh();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (!isSupabaseClientConfigured()) {
        await enterDiscoveryTrial(email.trim());
        return;
      }
      const supabase = createClient();
      const { error: signInErr } = await supabase.auth.signInWithPassword({ email, password });
      if (signInErr) {
        setError('Identifiants invalides ou service de connexion momentanément indisponible.');
        return;
      }
      router.push('/dashboard');
      router.refresh();
    } catch {
      setError('Le service de connexion est momentanément indisponible. Réessayez dans quelques instants.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoAccess = async () => {
    setDemoLoading(true);
    try {
      await enterDiscoveryTrial(email.trim() || undefined);
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-avelonn-violet p-4">
      <div className="w-full max-w-md rounded-3xl border border-border-subtle bg-surface-card p-8 shadow-2xl">
        <div className="flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-avelonn-violet text-white">
              <Zap className="h-4 w-4" />
            </div>
            <span className="text-base font-bold text-text-primary">Avelonn Recover</span>
          </Link>
          <span className="rounded-full bg-avelonn-violet-soft px-2.5 py-1 text-xs font-bold text-avelonn-violet">
            Essai 14&nbsp;j offert
          </span>
        </div>

        <h1 className="mt-5 text-2xl font-bold text-text-primary">Connexion</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Accédez à votre cockpit ou testez librement l’essai gratuit de 14&nbsp;jours.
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
                Oublié&nbsp;?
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

        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-border-subtle" />
          <span className="text-xs font-medium text-text-secondary">ou accès libre</span>
          <div className="h-px flex-1 bg-border-subtle" />
        </div>

        <button
          type="button"
          disabled={demoLoading}
          onClick={handleDemoAccess}
          className="flex w-full items-center justify-center gap-2 rounded-full border border-avelonn-violet/40 bg-avelonn-violet-soft/60 px-5 py-2.5 text-xs font-bold text-avelonn-violet-deep transition hover:bg-avelonn-violet-soft"
        >
          {demoLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
          Tester l’essai gratuit sans carte bancaire
        </button>

        <div className="mt-5 flex items-center justify-between text-xs text-text-secondary">
          <span>
            Nouveau&nbsp;?{' '}
            <Link href="/signup" className="font-semibold text-avelonn-violet hover:underline">
              Créer un espace
            </Link>
          </span>
          <Link href="/checkout?plan=SOLO" className="font-semibold text-text-primary hover:underline">
            Abonnements Stripe →
          </Link>
        </div>
      </div>
    </div>
  );
}
