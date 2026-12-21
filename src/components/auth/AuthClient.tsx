'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, CheckCircle2, Loader2, Mail, Sparkles, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { createClient, isSupabaseClientConfigured } from '@/lib/supabase/client';
import { PLAN_LIMITS, TRIAL_DURATION_DAYS } from '@/lib/plans';
import { DemoLeadModal } from '@/components/marketing/DemoLeadForm';

interface AuthClientProps {
  mode: 'login' | 'signup';
  initialEmail?: string;
  initialAuthError?: string | null;
}

function getClientRedirectOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured && /^https?:\/\//.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    return window.location.origin;
  }
  return 'http://localhost:3000';
}

export function AuthClient({ mode, initialEmail = '', initialAuthError = null }: AuthClientProps) {
  const router = useRouter();
  const isSignup = mode === 'signup';
  const [authMethod, setAuthMethod] = useState<'password' | 'magic'>('password');
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(initialAuthError);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<'google' | 'azure' | null>(null);
  const [demoModalOpen, setDemoModalOpen] = useState(false);

  const handleOAuth = async (provider: 'google' | 'azure') => {
    setError(null);
    setInfo(null);

    if (!isSupabaseClientConfigured()) {
      setDemoModalOpen(true);
      return;
    }

    setOauthLoading(provider);
    try {
      const supabase = createClient();
      const nextTarget = isSignup ? '/onboarding' : '/dashboard';
      const redirectTo = `${getClientRedirectOrigin()}/auth/callback?next=${encodeURIComponent(nextTarget)}`;

      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo,
          scopes: provider === 'azure' ? 'email' : undefined,
        },
      });

      if (oauthErr) {
        setError('La connexion externe est momentanément indisponible. Utilisez votre email professionnel.');
      }
    } catch {
      setError('La connexion externe est momentanément indisponible. Réessayez dans quelques instants.');
    } finally {
      setOauthLoading(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (!email.trim() || !email.includes('@')) {
      setError('Renseignez une adresse email professionnelle valide.');
      return;
    }

    if (authMethod === 'password' && isSignup && password.length < 8) {
      setError('Le mot de passe doit contenir au moins 8 caractères.');
      return;
    }

    setLoading(true);
    try {
      if (!isSupabaseClientConfigured()) {
        setDemoModalOpen(true);
        return;
      }

      const supabase = createClient();
      const nextTarget = isSignup ? '/onboarding' : '/dashboard';
      const redirectUrl = `${getClientRedirectOrigin()}/auth/callback?next=${encodeURIComponent(nextTarget)}`;

      if (authMethod === 'magic') {
        const { error: otpErr } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: { emailRedirectTo: redirectUrl },
        });
        if (otpErr) {
          setError('Impossible d’envoyer le lien de connexion pour le moment. Réessayez dans quelques instants.');
          return;
        }
        toast.success('Lien magique envoyé\u00A0!');
        setInfo('Un lien de connexion unique vient d’être envoyé à votre adresse email.');
        return;
      }

      if (isSignup) {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: redirectUrl },
        });
        if (signUpErr) {
          setError('Le service d’inscription est momentanément indisponible. Réessayez dans quelques instants.');
          return;
        }
        if (data.session) {
          router.push('/onboarding');
          router.refresh();
        } else {
          setInfo(
            `Vérifiez votre boîte mail pour confirmer votre compte et démarrer votre essai gratuit de ${TRIAL_DURATION_DAYS}\u00A0jours.`
          );
        }
      } else {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInErr) {
          setError('Identifiants invalides ou service de connexion momentanément indisponible.');
          return;
        }
        router.push('/dashboard');
        router.refresh();
      }
    } catch {
      setError(
        isSignup
          ? 'Le service d’inscription est momentanément indisponible. Réessayez dans quelques instants.'
          : 'Le service de connexion est momentanément indisponible. Réessayez dans quelques instants.'
      );
    } finally {
      setLoading(false);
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
            Essai {TRIAL_DURATION_DAYS}&nbsp;j
          </span>
        </div>

        <h1 className="mt-5 text-2xl font-bold text-text-primary">
          {isSignup ? 'Créer votre espace' : 'Connexion'}
        </h1>
        <p className="mt-1 text-sm text-text-secondary">
          {isSignup
            ? `1 seul essai gratuit de ${TRIAL_DURATION_DAYS}\u00A0jours par entreprise, puis Solo (${PLAN_LIMITS.SOLO.monthlyHtEur}\u00A0€\u00A0HT/mois) ou Pro (${PLAN_LIMITS.PRO.monthlyHtEur}\u00A0€\u00A0HT/mois).`
            : `Accédez à votre cockpit ou démarrez votre essai gratuit de ${TRIAL_DURATION_DAYS}\u00A0jours.`}
        </p>

        {isSignup && (
          <div className="mt-4 space-y-1.5 rounded-2xl border border-avelonn-violet/25 bg-avelonn-violet-soft/50 p-3.5 text-xs text-avelonn-violet-deep">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-status-paid" />
              {PLAN_LIMITS.TRIAL.maxExtractions} extractions IA Vision · {PLAN_LIMITS.TRIAL.maxSentEmails} emails · {PLAN_LIMITS.TRIAL.maxActiveDocs} dossiers suivis
            </div>
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-status-paid" />
              Sans carte bancaire · Sans engagement
            </div>
          </div>
        )}

        {/* OAuth Providers */}
        <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            disabled={oauthLoading !== null}
            onClick={() => handleOAuth('google')}
            className="flex items-center justify-center gap-2 rounded-xl border border-border-subtle bg-white px-3.5 py-2.5 text-xs font-semibold text-text-primary transition hover:bg-surface-frame disabled:opacity-60"
          >
            {oauthLoading === 'google' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <span className="font-bold text-[#4285F4]">G</span>
            )}
            Continuer avec Google
          </button>

          <button
            type="button"
            disabled={oauthLoading !== null}
            onClick={() => handleOAuth('azure')}
            className="flex items-center justify-center gap-2 rounded-xl border border-border-subtle bg-white px-3.5 py-2.5 text-xs font-semibold text-text-primary transition hover:bg-surface-frame disabled:opacity-60"
          >
            {oauthLoading === 'azure' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <span className="font-bold text-[#00A4EF]">M</span>
            )}
            Continuer avec Microsoft
          </button>
        </div>

        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-border-subtle" />
          <span className="text-[11px] font-medium text-text-secondary">ou par email</span>
          <div className="h-px flex-1 bg-border-subtle" />
        </div>

        {/* Auth mode tabs */}
        <div className="mb-4 grid grid-cols-2 rounded-xl bg-surface-frame p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setAuthMethod('password')}
            className={`rounded-lg py-1.5 transition ${
              authMethod === 'password' ? 'bg-white text-text-primary shadow-xs' : 'text-text-secondary'
            }`}
          >
            Mot de passe
          </button>
          <button
            type="button"
            onClick={() => setAuthMethod('magic')}
            className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 transition ${
              authMethod === 'magic' ? 'bg-white text-text-primary shadow-xs' : 'text-text-secondary'
            }`}
          >
            <Mail className="h-3 w-3" />
            Lien magique
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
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

          {authMethod === 'password' && (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-semibold text-text-secondary">
                  {isSignup ? 'Mot de passe (8 caractères min.)' : 'Mot de passe'}
                </label>
                {!isSignup && (
                  <Link href="/forgot-password" className="text-xs font-medium text-avelonn-violet hover:underline">
                    Oublié&nbsp;?
                  </Link>
                )}
              </div>
              <input
                type="password"
                required
                minLength={isSignup ? 8 : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-border-subtle bg-surface-frame px-3.5 py-2.5 text-sm outline-none focus:border-avelonn-violet focus:bg-white"
              />
            </div>
          )}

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
            {authMethod === 'magic'
              ? 'Recevoir mon lien de connexion'
              : isSignup
              ? `Démarrer mon essai ${TRIAL_DURATION_DAYS}\u00A0jours`
              : 'Se connecter'}
          </button>
        </form>

        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-border-subtle" />
          <span className="text-xs font-medium text-text-secondary">ou</span>
          <div className="h-px flex-1 bg-border-subtle" />
        </div>

        <button
          type="button"
          onClick={() => setDemoModalOpen(true)}
          className="flex w-full items-center justify-center gap-2 rounded-full border border-avelonn-violet/40 bg-avelonn-violet-soft/60 px-5 py-2.5 text-xs font-bold text-avelonn-violet-deep transition hover:bg-avelonn-violet-soft"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Accéder à la démo interactive
        </button>

        <div className="mt-5 flex items-center justify-between text-xs text-text-secondary">
          <span>
            {isSignup ? 'Déjà inscrit\u00A0?' : 'Nouveau\u00A0?'}{' '}
            <Link
              href={isSignup ? '/login' : '/signup'}
              className="font-semibold text-avelonn-violet hover:underline"
            >
              {isSignup ? 'Se connecter' : 'Créer un espace'}
            </Link>
          </span>
          <Link href="/pricing" className="font-semibold text-text-primary hover:underline">
            Voir les tarifs →
          </Link>
        </div>
      </div>

      <DemoLeadModal
        open={demoModalOpen}
        onClose={() => setDemoModalOpen(false)}
        source={`auth_${mode}`}
        initialEmail={email}
      />
    </div>
  );
}
