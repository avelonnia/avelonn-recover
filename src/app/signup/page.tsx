'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Zap, ArrowRight, Loader2, Sparkles, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { createClient, isSupabaseClientConfigured } from '@/lib/supabase/client';
import { PLAN_LIMITS } from '@/lib/plans';

export default function SignupPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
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
    toast.success('Essai gratuit 14\u00A0jours activé\u00A0!');
    router.push('/dashboard?demo=1');
    router.refresh();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (password.length < 8) {
      setError('Le mot de passe doit contenir au moins 8 caractères.');
      return;
    }

    setLoading(true);
    try {
      if (!isSupabaseClientConfigured()) {
        await enterDiscoveryTrial(email.trim());
        return;
      }

      const supabase = createClient();
      const { data, error: signUpErr } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/onboarding`,
        },
      });
      if (signUpErr) {
        setError('Le service d’inscription est momentanément indisponible. Réessayez dans quelques instants.');
        return;
      }
      if (data.session) {
        router.push('/onboarding');
        router.refresh();
      } else {
        setInfo('Vérifiez votre boîte mail pour confirmer votre compte et démarrer vos 14\u00A0jours gratuits.');
      }
    } catch {
      setError('Le service d’inscription est momentanément indisponible. Réessayez dans quelques instants.');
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
          <span className="rounded-full bg-status-paid-bg px-2.5 py-1 text-xs font-bold text-status-paid">
            14&nbsp;j gratuits
          </span>
        </div>

        <h1 className="mt-5 text-2xl font-bold text-text-primary">Démarrez votre essai gratuit</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Testez librement pendant 14&nbsp;jours sans carte bancaire, puis choisissez Solo ({PLAN_LIMITS.SOLO.monthlyHtEur}&nbsp;€&nbsp;HT/mois) ou Pro ({PLAN_LIMITS.PRO.monthlyHtEur}&nbsp;€&nbsp;HT/mois).
        </p>

        <div className="mt-4 space-y-1.5 rounded-2xl border border-avelonn-violet/25 bg-avelonn-violet-soft/50 p-3.5 text-xs text-avelonn-violet-deep">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-status-paid" />
            {PLAN_LIMITS.TRIAL.visionExtractionsPerMonth} extractions PDF IA Vision + mode Co-pilote inclus
          </div>
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-status-paid" />
            Sans engagement · 1 facture récupérée rentabilise l’année
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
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
            Démarrer mes 14&nbsp;jours gratuits
          </button>
        </form>

        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-border-subtle" />
          <span className="text-xs font-medium text-text-secondary">ou</span>
          <div className="h-px flex-1 bg-border-subtle" />
        </div>

        <button
          type="button"
          disabled={demoLoading}
          onClick={handleDemoAccess}
          className="flex w-full items-center justify-center gap-2 rounded-full border border-avelonn-violet/40 bg-avelonn-violet-soft/60 px-5 py-2.5 text-xs font-bold text-avelonn-violet-deep transition hover:bg-avelonn-violet-soft"
        >
          {demoLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
          Essayer librement en 1 clic (Démo interactive)
        </button>

        <div className="mt-5 flex items-center justify-between text-xs text-text-secondary">
          <span>
            Déjà inscrit&nbsp;?{' '}
            <Link href="/login" className="font-semibold text-avelonn-violet hover:underline">
              Se connecter
            </Link>
          </span>
          <Link href="/checkout?plan=SOLO" className="font-semibold text-text-primary hover:underline">
            Voir les abonnements →
          </Link>
        </div>
      </div>
    </div>
  );
}
