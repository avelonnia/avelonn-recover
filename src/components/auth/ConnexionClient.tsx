'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, KeyRound, Loader2, LogOut, Mail, ShieldCheck, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { createClient, isSupabaseClientConfigured } from '@/lib/supabase/client';
import { clearPublishedBrandTheme } from '@/lib/branding/workspace-theme';
import { OtpInput } from '@/components/auth/OtpInput';
import { BrandLockup } from '@/components/ui/BrandLogo';
import {
  GoogleLogo,
  MicrosoftLogo,
  PRIMARY_PROD_ORIGIN,
  clearPendingPlanBrowserCookie,
  getClientRedirectOrigin,
  isVercelPreviewHashHost,
  normalizePhoneNumber,
  setAuthOriginBrowserCookie,
} from '@/components/auth/auth-helpers';

interface ConnexionClientProps {
  initialEmail?: string;
  initialAuthError?: string | null;
  currentSessionEmail?: string | null;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
}

export function ConnexionClient({
  initialEmail = '',
  initialAuthError = null,
  currentSessionEmail = null,
  supabaseUrl,
  supabaseAnonKey,
}: ConnexionClientProps) {
  const router = useRouter();
  const [authMethod, setAuthMethod] = useState<'password' | 'otp' | 'phone'>('password');
  const [step, setStep] = useState<'form' | 'otp_verify' | 'mfa_verify'>('form');
  const [otpPurpose, setOtpPurpose] = useState<'login_code' | 'new_device' | 'phone_code'>('login_code');
  const [otpCode, setOtpCode] = useState('');
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');

  const [sessionEmail, setSessionEmail] = useState<string | null>(currentSessionEmail);
  const [signingOut, setSigningOut] = useState(false);

  const [email, setEmail] = useState(initialEmail);
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(initialAuthError);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<'google' | 'azure' | null>(null);

  const supabaseReady = isSupabaseClientConfigured(supabaseUrl, supabaseAnonKey);

  useEffect(() => {
    clearPendingPlanBrowserCookie();
    setAuthOriginBrowserCookie('login');
    clearPublishedBrandTheme(true);
    if (typeof document !== 'undefined' && document.cookie.includes('avelonn_demo=')) {
      void fetch('/api/demo/exit', { method: 'POST' }).catch(() => undefined);
    }

    let cancelled = false;
    if (
      typeof window !== 'undefined' &&
      supabaseReady &&
      !isVercelPreviewHashHost(window.location.hostname)
    ) {
      const qs = new URLSearchParams(window.location.search);
      if (qs.get('auto_oauth') === 'google') {
        void Promise.resolve().then(async () => {
          if (cancelled) return;
          const cleanUrl = new URL(window.location.href);
          cleanUrl.searchParams.delete('auto_oauth');
          window.history.replaceState({}, '', cleanUrl.pathname + cleanUrl.search);
          setOauthLoading('google');
          try {
            const supabase = createClient(supabaseUrl, supabaseAnonKey);
            const { error: oauthErr } = await supabase.auth.signInWithOAuth({
              provider: 'google',
              options: { redirectTo: `${getClientRedirectOrigin()}/auth/callback` },
            });
            if (!cancelled && oauthErr) {
              setError('La connexion externe est momentanément indisponible. Utilisez votre email professionnel.');
              setOauthLoading(null);
            }
          } catch {
            if (!cancelled) {
              setError('La connexion externe est momentanément indisponible. Réessayez dans quelques instants.');
              setOauthLoading(null);
            }
          }
        });
      }
    }
    return () => {
      cancelled = true;
    };
  }, [supabaseReady, supabaseUrl, supabaseAnonKey]);

  const handleSignOutCurrent = async () => {
    clearPendingPlanBrowserCookie();
    setAuthOriginBrowserCookie('login');
    setSigningOut(true);
    try {
      if (supabaseReady) {
        const supabase = createClient(supabaseUrl, supabaseAnonKey);
        await supabase.auth.signOut();
      }
      await fetch('/api/auth/signout', { method: 'POST' }).catch(() => undefined);
      setSessionEmail(null);
      setError(null);
      setInfo('Vous êtes déconnecté. Connectez-vous avec le compte souhaité.');
      router.refresh();
    } catch {
      setError('Impossible de fermer la session en cours. Réessayez.');
    } finally {
      setSigningOut(false);
    }
  };

  const finishLoginSession = async () => {
    clearPendingPlanBrowserCookie();
    setAuthOriginBrowserCookie('login');
    if (!supabaseReady) return;
    const supabase = createClient(supabaseUrl, supabaseAnonKey);

    try {
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal?.nextLevel === 'aal2' && aal.currentLevel !== 'aal2') {
        const { data: factors } = await supabase.auth.mfa.listFactors();
        const totp = factors?.totp?.find((f) => f.status === 'verified');
        if (totp) {
          setMfaFactorId(totp.id);
          setStep('mfa_verify');
          return;
        }
      }
    } catch {
      // Ignore MFA probe error
    }

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user?.email) {
        const { data: ws } = await supabase
          .from('workspaces')
          .select('id, require_otp_new_device')
          .eq('owner_id', user.id)
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle();

        if (ws?.require_otp_new_device) {
          const tdRes = await fetch('/api/security/trusted-device');
          const tdJson = tdRes.ok ? await tdRes.json() : { trusted: false };
          if (!tdJson.trusted) {
            await supabase.auth.signInWithOtp({
              email: user.email,
              options: { shouldCreateUser: false },
            });
            setEmail(user.email);
            setOtpPurpose('new_device');
            setOtpCode('');
            setStep('otp_verify');
            setInfo('Nouvel appareil détecté : saisissez le code à 6 chiffres envoyé à votre email.');
            return;
          }
        }
      }
    } catch {
      // Fallback straight to post-login dispatcher
    }

    try {
      const res = await fetch('/api/auth/post-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: 'login',
          clearPendingPlan: true,
          pendingPlan: null,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { redirectTo?: string };
      if (res.ok && json.redirectTo && !json.redirectTo.startsWith('/checkout/start')) {
        window.location.assign(json.redirectTo);
        return;
      }
    } catch {
      // Fallback to /dashboard (never checkout)
    }

    window.location.assign('/dashboard');
  };

  const handleOAuth = async (provider: 'google' | 'azure') => {
    clearPendingPlanBrowserCookie();
    setAuthOriginBrowserCookie('login');
    setError(null);
    setInfo(null);

    if (
      provider === 'google' &&
      typeof window !== 'undefined' &&
      isVercelPreviewHashHost(window.location.hostname)
    ) {
      setOauthLoading('google');
      window.location.assign(`${PRIMARY_PROD_ORIGIN}/connexion?auto_oauth=google`);
      return;
    }

    if (!supabaseReady) {
      setError('La connexion Google / Microsoft n’est pas encore activée sur cet environnement.');
      return;
    }

    setOauthLoading(provider);
    try {
      const supabase = createClient(supabaseUrl, supabaseAnonKey);
      const redirectTo = `${getClientRedirectOrigin()}/auth/callback`;

      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo,
          scopes: provider === 'azure' ? 'email' : undefined,
        },
      });

      if (oauthErr) {
        console.error('[auth/connexion/oauth] signInWithOAuth error:', oauthErr);
        setError('La connexion externe est momentanément indisponible. Utilisez votre email professionnel.');
        setOauthLoading(null);
      }
    } catch (err) {
      console.error('[auth/connexion/oauth] unexpected error:', err);
      setError('La connexion externe est momentanément indisponible. Réessayez dans quelques instants.');
      setOauthLoading(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearPendingPlanBrowserCookie();
    setAuthOriginBrowserCookie('login');
    setError(null);
    setInfo(null);

    if (authMethod === 'phone') {
      const normalized = normalizePhoneNumber(phone);
      if (!normalized) {
        setError('Renseignez un numéro valide (ex. 06 12 34 56 78 ou +33 6 12 34 56 78).');
        return;
      }
      if (!supabaseReady) {
        setError('Le service d’authentification par téléphone n’est pas disponible sur cet environnement.');
        return;
      }
      setLoading(true);
      try {
        const supabase = createClient(supabaseUrl, supabaseAnonKey);
        const { error: smsErr } = await supabase.auth.signInWithOtp({
          phone: normalized,
          options: { shouldCreateUser: false },
        });
        if (smsErr) {
          setError('Impossible d’envoyer le SMS pour le moment. Utilisez l’email ou réessayez.');
          return;
        }
        setPhone(normalized);
        setOtpPurpose('phone_code');
        setOtpCode('');
        setStep('otp_verify');
        toast.success('Code à 6 chiffres envoyé par SMS\u00A0!');
      } catch {
        setError('Le service d’authentification par téléphone est momentanément indisponible.');
      } finally {
        setLoading(false);
      }
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Renseignez une adresse email professionnelle valide.');
      return;
    }

    if (!supabaseReady) {
      setError('Le service de connexion est momentanément indisponible sur cet environnement.');
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient(supabaseUrl, supabaseAnonKey);
      const redirectUrl = `${getClientRedirectOrigin()}/auth/callback`;

      if (authMethod === 'otp') {
        const { error: otpErr } = await supabase.auth.signInWithOtp({
          email: cleanEmail,
          options: {
            emailRedirectTo: redirectUrl,
            shouldCreateUser: false,
          },
        });
        if (otpErr) {
          setError('Impossible d’envoyer le code par email pour le moment. Vérifiez votre adresse ou réessayez.');
          return;
        }
        setOtpPurpose('login_code');
        setOtpCode('');
        setStep('otp_verify');
        toast.success('Code à 6 chiffres envoyé par email\u00A0!');
        return;
      }

      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (signInErr) {
        setError(
          'Identifiants invalides. Si vous avez créé votre compte via Google, cliquez sur « Continuer avec Google » ou utilisez « Code email ».'
        );
        setLoading(false);
        return;
      }
      await finishLoginSession();
    } catch {
      setError('Le service de connexion est momentanément indisponible. Réessayez dans quelques instants.');
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (codeOverride?: string) => {
    clearPendingPlanBrowserCookie();
    setAuthOriginBrowserCookie('login');
    const code = codeOverride ?? otpCode;
    if (code.length !== 6 || !supabaseReady) return;
    setError(null);
    setLoading(true);
    try {
      const supabase = createClient(supabaseUrl, supabaseAnonKey);
      const { error: verErr } =
        otpPurpose === 'phone_code'
          ? await supabase.auth.verifyOtp({
              phone: normalizePhoneNumber(phone) ?? phone,
              token: code,
              type: 'sms',
            })
          : await supabase.auth.verifyOtp({
              email: email.trim().toLowerCase(),
              token: code,
              type: 'email',
            });
      if (verErr) {
        setError('Code invalide ou expiré. Vérifiez les 6 chiffres ou demandez un nouveau code.');
        return;
      }

      if (otpPurpose === 'new_device') {
        await fetch('/api/security/trusted-device', { method: 'POST' });
      }

      await finishLoginSession();
    } catch {
      setError('Impossible de vérifier ce code pour le moment.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    clearPendingPlanBrowserCookie();
    setAuthOriginBrowserCookie('login');
    if (!supabaseReady) return;
    const supabase = createClient(supabaseUrl, supabaseAnonKey);
    if (otpPurpose === 'phone_code') {
      const normalized = normalizePhoneNumber(phone) ?? phone;
      await supabase.auth.signInWithOtp({ phone: normalized, options: { shouldCreateUser: false } });
      toast.success('Nouveau SMS envoyé\u00A0!');
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    await supabase.auth.signInWithOtp({ email: cleanEmail, options: { shouldCreateUser: false } });
    toast.success('Nouveau code envoyé\u00A0!');
  };

  const handleVerifyMfa = async (codeOverride?: string) => {
    clearPendingPlanBrowserCookie();
    setAuthOriginBrowserCookie('login');
    const code = codeOverride ?? mfaCode;
    if (!mfaFactorId || code.length !== 6 || !supabaseReady) return;
    setError(null);
    setLoading(true);
    try {
      const supabase = createClient(supabaseUrl, supabaseAnonKey);
      const { data: challenge, error: chErr } = await supabase.auth.mfa.challenge({
        factorId: mfaFactorId,
      });
      if (chErr || !challenge) {
        setError('Impossible d’initialiser la vérification 2FA.');
        return;
      }
      const { error: verErr } = await supabase.auth.mfa.verify({
        factorId: mfaFactorId,
        challengeId: challenge.id,
        code,
      });
      if (verErr) {
        setError('Code d’authentification à 6 chiffres incorrect.');
        return;
      }
      await finishLoginSession();
    } finally {
      setLoading(false);
    }
  };

  const microsoftAuthEnabled = process.env.NEXT_PUBLIC_ENABLE_MICROSOFT_OAUTH === 'true';

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[var(--bg-canvas)] p-4">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 h-[380px] w-[680px] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(99,91,255,0.12)_0%,transparent_65%)] blur-2xl"
      />
      <div className="relative w-full max-w-md rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8">
        <div className="flex items-center justify-between">
          <Link href="/" className="inline-flex items-center">
            <BrandLockup className="h-9 w-auto" />
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
            Retour à l’accueil
          </Link>
        </div>

        {step === 'otp_verify' && (
          <div className="mt-6 space-y-5">
            <div className="space-y-1.5 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]">
                {otpPurpose === 'phone_code' ? (
                  <Smartphone className="h-5 w-5" strokeWidth={1.5} />
                ) : (
                  <Mail className="h-5 w-5" strokeWidth={1.5} />
                )}
              </div>
              <h1 className="text-xl font-bold text-[var(--ink-primary)]">
                {otpPurpose === 'phone_code' ? 'Vérifiez votre téléphone' : 'Vérifiez votre email'}
              </h1>
              <p className="text-xs text-[var(--ink-secondary)]">
                {otpPurpose === 'phone_code' ? (
                  <>
                    Saisissez le code à 6 chiffres envoyé par SMS au <strong>{phone}</strong>.
                  </>
                ) : (
                  <>
                    Saisissez le code à 6 chiffres envoyé à <strong>{email}</strong>.
                  </>
                )}
              </p>
            </div>

            <OtpInput
              value={otpCode}
              onChange={setOtpCode}
              onComplete={(c) => void handleVerifyOtp(c)}
              onResend={handleResendOtp}
              disabled={loading}
            />

            {error && (
              <p className="rounded-[6px] border border-[#C24136]/30 bg-[#FCEEEA] px-3.5 py-2.5 text-xs font-medium text-[#9B2C2C]">
                {error}
              </p>
            )}
            {info && !error && (
              <p className="rounded-[6px] border border-[#1F7A54]/30 bg-[#ECF6F1] px-3.5 py-2.5 text-xs font-medium text-[#1F5E42]">
                {info}
              </p>
            )}

            <button
              type="button"
              disabled={loading || otpCode.length !== 6}
              onClick={() => void handleVerifyOtp()}
              className="flex w-full items-center justify-center gap-2 rounded-[6px] bg-[var(--brand-accent)] px-5 py-3 text-sm font-semibold text-white transition-opacity hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" strokeWidth={1.5} />}
              Valider le code
            </button>

            <button
              type="button"
              onClick={() => {
                setStep('form');
                setOtpCode('');
                setError(null);
              }}
              className="w-full text-center text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              {otpPurpose === 'phone_code' ? '← Modifier mon numéro' : '← Modifier mon adresse email'}
            </button>
          </div>
        )}

        {step === 'mfa_verify' && (
          <div className="mt-6 space-y-5">
            <div className="space-y-1.5 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]">
                <KeyRound className="h-5 w-5" strokeWidth={1.5} />
              </div>
              <h1 className="text-xl font-bold text-[var(--ink-primary)]">Validation 2FA requise</h1>
              <p className="text-xs text-[var(--ink-secondary)]">
                Saisissez le code à 6 chiffres généré par votre application d’authentification.
              </p>
            </div>

            <OtpInput
              value={mfaCode}
              onChange={setMfaCode}
              onComplete={(c) => void handleVerifyMfa(c)}
              disabled={loading}
            />

            {error && (
              <p className="rounded-[6px] border border-[#C24136]/30 bg-[#FCEEEA] px-3.5 py-2.5 text-xs font-medium text-[#9B2C2C]">
                {error}
              </p>
            )}

            <button
              type="button"
              disabled={loading || mfaCode.length !== 6}
              onClick={() => void handleVerifyMfa()}
              className="flex w-full items-center justify-center gap-2 rounded-[6px] bg-[var(--brand-accent)] px-5 py-3 text-sm font-semibold text-white transition-opacity hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              Accéder à mon espace
            </button>
          </div>
        )}

        {step === 'form' && (
          <>
            {sessionEmail && (
              <div className="mt-4 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs text-[var(--ink-secondary)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Session active sans abonnement :{' '}
                    <strong className="text-[var(--ink-primary)]">{sessionEmail}</strong>
                  </span>
                  <button
                    type="button"
                    disabled={signingOut}
                    onClick={() => void handleSignOutCurrent()}
                    className="inline-flex items-center gap-1 font-semibold text-[var(--brand-accent-text)] hover:underline disabled:opacity-60"
                  >
                    {signingOut ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <LogOut className="h-3 w-3" strokeWidth={1.5} />
                    )}
                    Changer de compte
                  </button>
                </div>
                <p className="mt-1">
                  Connectez-vous ci-dessous avec votre compte client actif, ou{' '}
                  <Link href="/tarifs" className="font-semibold text-[var(--brand-accent-text)] hover:underline">
                    choisissez une formule
                  </Link>
                  .
                </p>
              </div>
            )}

            <h1 className="mt-5 text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
              Connexion
            </h1>
            <p className="mt-1 text-sm text-[var(--ink-secondary)]">
              Accédez à votre espace client Avelonn Recover.
            </p>

            {/* OAuth Providers */}
            <div className={`mt-5 grid grid-cols-1 gap-2.5 ${microsoftAuthEnabled ? 'sm:grid-cols-2' : ''}`}>
              <button
                type="button"
                disabled={oauthLoading !== null}
                onClick={() => void handleOAuth('google')}
                className="flex items-center justify-center gap-2 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] disabled:opacity-60"
              >
                {oauthLoading === 'google' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <GoogleLogo />
                )}
                Continuer avec Google
              </button>

              {microsoftAuthEnabled && (
                <button
                  type="button"
                  disabled={oauthLoading !== null}
                  onClick={() => void handleOAuth('azure')}
                  className="flex items-center justify-center gap-2 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] disabled:opacity-60"
                >
                  {oauthLoading === 'azure' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <MicrosoftLogo />
                  )}
                  Microsoft
                </button>
              )}
            </div>

            <div className="my-4 flex items-center gap-3">
              <div className="h-px flex-1 bg-[var(--border-hairline)]" />
              <span className="text-xs font-medium text-[var(--ink-muted)]">ou par email / téléphone</span>
              <div className="h-px flex-1 bg-[var(--border-hairline)]" />
            </div>

            {/* Auth mode tabs */}
            <div className="mb-4 grid grid-cols-3 gap-1 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setAuthMethod('password');
                  setError(null);
                }}
                className={`rounded-[5px] py-1.5 transition-colors ${
                  authMethod === 'password'
                    ? 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                Mot de passe
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMethod('otp');
                  setError(null);
                }}
                className={`inline-flex items-center justify-center gap-1 rounded-[5px] py-1.5 transition-colors ${
                  authMethod === 'otp'
                    ? 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <Mail className="h-3 w-3" strokeWidth={1.5} />
                Code email
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMethod('phone');
                  setError(null);
                }}
                className={`inline-flex items-center justify-center gap-1 rounded-[5px] py-1.5 transition-colors ${
                  authMethod === 'phone'
                    ? 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <Smartphone className="h-3 w-3" strokeWidth={1.5} />
                Téléphone
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {authMethod === 'phone' ? (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[var(--ink-secondary)]">
                    Numéro de téléphone mobile
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="06 12 34 56 78 ou +33 6 12 34 56 78"
                    className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
                  />
                </div>
              ) : (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[var(--ink-secondary)]">
                    Email professionnel
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="vous@entreprise.fr"
                    className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
                  />
                </div>
              )}

              {authMethod === 'password' && (
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-semibold text-[var(--ink-secondary)]">
                      Mot de passe
                    </label>
                    <Link href="/forgot-password" className="text-xs font-medium text-[var(--brand-accent-text)] hover:underline">
                      Oublié&nbsp;?
                    </Link>
                  </div>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
                  />
                </div>
              )}

              {error && (
                <p className="rounded-[6px] border border-[#C24136]/30 bg-[#FCEEEA] px-3.5 py-2.5 text-xs font-medium text-[#9B2C2C]">
                  {error}
                </p>
              )}
              {info && (
                <p className="rounded-[6px] border border-[#1F7A54]/30 bg-[#ECF6F1] px-3.5 py-2.5 text-xs font-medium text-[#1F5E42]">
                  {info}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-[6px] bg-[var(--brand-accent)] px-5 py-3 text-sm font-semibold text-white transition-all hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" strokeWidth={1.5} />}
                {authMethod === 'phone'
                  ? 'Recevoir le code SMS'
                  : authMethod === 'otp'
                  ? 'Recevoir un code à 6 chiffres'
                  : 'Se connecter'}
              </button>
            </form>

            <div className="mt-5 flex items-center justify-between border-t border-[var(--border-hairline)] pt-4 text-xs text-[var(--ink-secondary)]">
              <span>
                Pas encore de compte&nbsp;?{' '}
                <Link
                  href="/tarifs"
                  className="font-semibold text-[var(--brand-accent-text)] hover:underline"
                >
                  Je me lance
                </Link>
              </span>
              <Link href="/tarifs" className="font-semibold text-[var(--ink-primary)] hover:underline">
                Voir les tarifs →
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
