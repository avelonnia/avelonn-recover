'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, CheckCircle2, KeyRound, Loader2, Mail, ShieldCheck, Smartphone, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { createClient, isSupabaseClientConfigured } from '@/lib/supabase/client';
import { clearPublishedBrandTheme } from '@/lib/branding/workspace-theme';
import { PLAN_LIMITS, TRIAL_DURATION_DAYS } from '@/config/plans';
import { DemoLeadModal } from '@/components/marketing/DemoLeadForm';
import { OtpInput } from '@/components/auth/OtpInput';
import { BrandLockup } from '@/components/ui/BrandLogo';

interface AuthClientProps {
  mode: 'login' | 'signup';
  initialEmail?: string;
  initialAuthError?: string | null;
  intent?: 'trial' | 'checkout';
  plan?: 'SOLO' | 'PRO';
  interval?: 'month' | 'year';
  nextPath?: string | null;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
}

function normalizePhoneNumber(raw: string): string | null {
  const cleaned = raw.replace(/[\s().-]/g, '');
  if (!cleaned) return null;
  if (/^0[67]\d{8}$/.test(cleaned)) {
    return `+33${cleaned.slice(1)}`;
  }
  if (/^00\d{8,15}$/.test(cleaned)) {
    return `+${cleaned.slice(2)}`;
  }
  if (/^\+[1-9]\d{7,14}$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}

function getClientRedirectOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured && /^https?:\/\//.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

function GoogleLogo() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

function MicrosoftLogo() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 21 21" aria-hidden="true">
      <rect x="1" y="1" width="9" height="9" fill="#F25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
      <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
      <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
    </svg>
  );
}

export function AuthClient({
  mode,
  initialEmail = '',
  initialAuthError = null,
  intent = 'trial',
  plan,
  interval = 'month',
  nextPath = null,
  supabaseUrl,
  supabaseAnonKey,
}: AuthClientProps) {
  const router = useRouter();
  const isSignup = mode === 'signup';
  const [authMethod, setAuthMethod] = useState<'password' | 'otp' | 'phone'>('password');
  const [step, setStep] = useState<'form' | 'otp_verify' | 'mfa_verify'>('form');
  const [otpPurpose, setOtpPurpose] = useState<'signup' | 'login_code' | 'new_device' | 'phone_code'>('login_code');
  const [otpCode, setOtpCode] = useState('');
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');

  const [email, setEmail] = useState(initialEmail);
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(initialAuthError);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<'google' | 'azure' | null>(null);
  const [demoModalOpen, setDemoModalOpen] = useState(false);

  const supabaseReady = isSupabaseClientConfigured(supabaseUrl, supabaseAnonKey);
  const isCheckoutFlow = intent === 'checkout' && Boolean(plan);
  const selectedPlanDef =
    plan === 'PRO' ? PLAN_LIMITS.PRO : plan === 'SOLO' ? PLAN_LIMITS.SOLO : null;

  const buildAuthSwitchHref = (targetPath: '/login' | '/signup') => {
    const qs = new URLSearchParams();
    if (isCheckoutFlow && plan) {
      qs.set('intent', 'checkout');
      qs.set('plan', plan.toLowerCase());
      qs.set('interval', interval);
    }
    if (nextPath) qs.set('next', nextPath);
    const trimmedEmail = email.trim();
    if (trimmedEmail && trimmedEmail.includes('@')) {
      qs.set('email', trimmedEmail);
    }
    const query = qs.toString();
    return query ? `${targetPath}?${query}` : targetPath;
  };

  useEffect(() => {
    void fetch('/api/demo/exit', { method: 'POST' }).catch(() => undefined);
    clearPublishedBrandTheme(true);
  }, []);

  const finishAuthenticatedSession = async () => {
    if (!supabaseReady) return;
    const supabase = createClient(supabaseUrl, supabaseAnonKey);

    // Check if TOTP 2FA challenge is required (AAL2)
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

    // Check if workspace requires OTP on unrecognized device
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user?.email) {
        const { data: ws } = await supabase
          .from('workspaces')
          .select('id, require_otp_new_device')
          .eq('owner_id', user.id)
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
      // Fallback straight to destination
    }

    if (intent === 'checkout' && plan) {
      try {
        const res = await fetch('/api/stripe/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ plan: plan.toLowerCase(), interval }),
        });
        const json = await res.json();
        if (res.ok && json.url) {
          window.location.href = json.url;
          return;
        }
        setError(
          json.error === 'STRIPE_NOT_CONFIGURED'
            ? 'Le paiement n’est pas encore disponible sur cet environnement.'
            : json.message || 'Le paiement en ligne est momentanément indisponible. Réessayez dans un instant.'
        );
        return;
      } catch {
        setError('Le paiement n’est pas encore disponible sur cet environnement.');
        return;
      }
    }

    const target = nextPath || (isSignup ? '/onboarding' : '/dashboard');
    router.push(target);
    router.refresh();
  };

  const handleOAuth = async (provider: 'google' | 'azure') => {
    setError(null);
    setInfo(null);

    if (!supabaseReady) {
      setError('La connexion Google / Microsoft n’est pas encore activée sur cet environnement.');
      return;
    }

    setOauthLoading(provider);
    try {
      const supabase = createClient(supabaseUrl, supabaseAnonKey);
      const nextTarget =
        intent === 'checkout' && plan
          ? `/checkout?plan=${plan}&interval=${interval}&auto=1`
          : nextPath || (isSignup ? '/onboarding' : '/dashboard');
      const redirectTo = `${getClientRedirectOrigin()}/auth/callback?next=${encodeURIComponent(nextTarget)}`;

      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo,
          scopes: provider === 'azure' ? 'email' : undefined,
        },
      });

      if (oauthErr) {
        console.error('[auth/oauth] signInWithOAuth error:', oauthErr);
        setError('La connexion externe est momentanément indisponible. Utilisez votre email professionnel.');
        setOauthLoading(null);
      }
    } catch (err) {
      console.error('[auth/oauth] unexpected error:', err);
      setError('La connexion externe est momentanément indisponible. Réessayez dans quelques instants.');
      setOauthLoading(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
        const { error: smsErr } = await supabase.auth.signInWithOtp({ phone: normalized });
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

    if (authMethod === 'password' && isSignup && password.length < 8) {
      setError('Le mot de passe doit contenir au moins 8 caractères.');
      return;
    }

    if (!supabaseReady) {
      setError(
        isSignup
          ? 'Le service d’inscription est momentanément indisponible sur cet environnement.'
          : 'Le service de connexion est momentanément indisponible sur cet environnement.'
      );
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient(supabaseUrl, supabaseAnonKey);
      const nextTarget =
        intent === 'checkout' && plan
          ? `/checkout?plan=${plan}&interval=${interval}&auto=1`
          : nextPath || (isSignup ? '/onboarding' : '/dashboard');
      const redirectUrl = `${getClientRedirectOrigin()}/auth/callback?next=${encodeURIComponent(nextTarget)}`;

      if (authMethod === 'otp') {
        const { error: otpErr } = await supabase.auth.signInWithOtp({
          email: cleanEmail,
          options: { emailRedirectTo: redirectUrl },
        });
        if (otpErr) {
          setError('Impossible d’envoyer le code par email pour le moment. Réessayez dans quelques instants.');
          return;
        }
        setOtpPurpose('login_code');
        setOtpCode('');
        setStep('otp_verify');
        toast.success('Code à 6 chiffres envoyé par email\u00A0!');
        return;
      }

      if (isSignup) {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: { emailRedirectTo: redirectUrl },
        });
        if (signUpErr) {
          setError('Le service d’inscription est momentanément indisponible. Réessayez dans quelques instants.');
          return;
        }
        if (data.session) {
          await finishAuthenticatedSession();
        } else {
          setOtpPurpose('signup');
          setOtpCode('');
          setStep('otp_verify');
          setInfo(
            `Saisissez le code à 6 chiffres envoyé à ${cleanEmail} pour confirmer votre compte.`
          );
        }
      } else {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (signInErr) {
          setError('Identifiants invalides ou service de connexion momentanément indisponible.');
          return;
        }
        await finishAuthenticatedSession();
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

  const handleVerifyOtp = async (codeOverride?: string) => {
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
              type: otpPurpose === 'signup' ? 'signup' : 'email',
            });
      if (verErr) {
        setError('Code invalide ou expiré. Vérifiez les 6 chiffres ou demandez un nouveau code.');
        return;
      }

      if (otpPurpose === 'new_device') {
        await fetch('/api/security/trusted-device', { method: 'POST' });
        if (isCheckoutFlow && plan) {
          await finishAuthenticatedSession();
          return;
        }
        router.push(nextPath || '/dashboard');
        router.refresh();
        return;
      }

      await finishAuthenticatedSession();
    } catch {
      setError('Impossible de vérifier ce code pour le moment.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!supabaseReady) return;
    const supabase = createClient(supabaseUrl, supabaseAnonKey);
    if (otpPurpose === 'phone_code') {
      const normalized = normalizePhoneNumber(phone) ?? phone;
      await supabase.auth.signInWithOtp({ phone: normalized });
      toast.success('Nouveau SMS envoyé\u00A0!');
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (otpPurpose === 'signup') {
      await supabase.auth.resend({ type: 'signup', email: cleanEmail });
    } else {
      await supabase.auth.signInWithOtp({ email: cleanEmail });
    }
    toast.success('Nouveau code envoyé\u00A0!');
  };

  const handleVerifyMfa = async (codeOverride?: string) => {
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
      if (isCheckoutFlow && plan) {
        router.push(`/checkout?plan=${plan}&interval=${interval}&auto=1`);
        router.refresh();
        return;
      }
      router.push(nextPath || '/dashboard');
      router.refresh();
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
        </div>

        {step === 'otp_verify' && (
          <div className="mt-6 space-y-5">
            <div className="text-center space-y-1.5">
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
            <div className="text-center space-y-1.5">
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
            {isCheckoutFlow && selectedPlanDef && (
              <div className="mt-4 flex flex-wrap items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-[11px] font-semibold">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#ECF6F1] px-2 py-0.5 text-[#1F5E42]">
                  <CheckCircle2 className="h-3 w-3" strokeWidth={2} />
                  1. Formule
                </span>
                <span className="text-[var(--ink-muted)]">→</span>
                <span className="rounded-full bg-[var(--brand-accent)] px-2 py-0.5 text-white">
                  2. Compte
                </span>
                <span className="text-[var(--ink-muted)]">→</span>
                <span className="text-[var(--ink-muted)]">3. Paiement</span>
                <span className="text-[var(--ink-muted)]">→</span>
                <span className="text-[var(--ink-muted)]">4. Espace</span>
              </div>
            )}

            <h1 className="mt-5 text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
              {isCheckoutFlow && selectedPlanDef
                ? isSignup
                  ? 'Créez votre compte'
                  : 'Connectez-vous pour continuer'
                : isSignup
                ? 'Je me lance'
                : 'Connexion'}
            </h1>
            <p className="mt-1 text-sm text-[var(--ink-secondary)]">
              {isCheckoutFlow && selectedPlanDef
                ? `Offre ${selectedPlanDef.name} sélectionnée (${
                    interval === 'year'
                      ? selectedPlanDef.annualMonthlyHtEur
                      : selectedPlanDef.monthlyHtEur
                  }\u00A0€\u00A0HT/mois) — étape suivante\u00A0: paiement sécurisé Stripe.`
                : isSignup
                ? `Formule Standard (${PLAN_LIMITS.SOLO.monthlyHtEur}\u00A0€\u00A0HT/mois) ou Pro (${PLAN_LIMITS.PRO.monthlyHtEur}\u00A0€\u00A0HT/mois).`
                : 'Accédez à votre cockpit par email ou téléphone.'}
            </p>

            {isSignup && (
              <div className="mt-4 space-y-1.5 rounded-[6px] border border-[var(--border-hairline)] border-l-2 border-l-[var(--brand-accent)] bg-[var(--brand-accent-soft)] p-3.5 text-xs text-[var(--ink-primary)]">
                <div className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#0F1E3A]" strokeWidth={1.5} />
                  {TRIAL_DURATION_DAYS} jours inclus avant facturation · résiliable à tout moment.
                </div>
              </div>
            )}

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
                      {isSignup ? 'Mot de passe (8 caractères min.)' : 'Mot de passe'}
                    </label>
                    {!isSignup && (
                      <Link href="/forgot-password" className="text-xs font-medium text-[var(--brand-accent-text)] hover:underline">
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
                  : isCheckoutFlow && selectedPlanDef
                  ? 'Continuer vers le paiement Stripe'
                  : isSignup
                  ? 'Je me lance'
                  : 'Se connecter'}
              </button>
            </form>

            <div className="my-4 flex items-center gap-3">
              <div className="h-px flex-1 bg-[var(--border-hairline)]" />
              <span className="text-xs font-medium text-[var(--ink-muted)]">ou</span>
              <div className="h-px flex-1 bg-[var(--border-hairline)]" />
            </div>

            <button
              type="button"
              onClick={() => setDemoModalOpen(true)}
              className="flex w-full items-center justify-center gap-2 rounded-[6px] border border-[var(--brand-accent)]/40 bg-[var(--brand-accent-soft)] px-5 py-2.5 text-xs font-bold text-[var(--brand-accent-text)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.5} />
              Tester la démo
            </button>

            <div className="mt-5 flex items-center justify-between text-xs text-[var(--ink-secondary)]">
              <span>
                {isSignup ? 'Déjà inscrit\u00A0?' : 'Nouveau\u00A0?'}{' '}
                <Link
                  href={
                    isSignup
                      ? buildAuthSwitchHref('/login')
                      : isCheckoutFlow
                      ? buildAuthSwitchHref('/signup')
                      : '/pricing'
                  }
                  className="font-semibold text-[var(--brand-accent-text)] hover:underline"
                >
                  {isSignup
                    ? 'Se connecter'
                    : isCheckoutFlow
                    ? 'Créer mon compte'
                    : 'Je me lance'}
                </Link>
              </span>
              <Link href="/pricing" className="font-semibold text-[var(--ink-primary)] hover:underline">
                Voir les tarifs →
              </Link>
            </div>
          </>
        )}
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
