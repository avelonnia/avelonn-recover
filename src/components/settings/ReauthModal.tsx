'use client';

import { useState } from 'react';
import { Loader2, Lock, Mail, ShieldCheck, X } from 'lucide-react';
import { toast } from 'sonner';
import { createClient, isSupabaseClientConfigured } from '@/lib/supabase/client';
import { OtpInput } from '@/components/auth/OtpInput';

interface ReauthModalProps {
  open: boolean;
  actionLabel: string;
  userEmail?: string;
  hasTotp?: boolean;
  onClose: () => void;
  onVerified: () => Promise<void> | void;
}

export function ReauthModal({
  open,
  actionLabel,
  userEmail = '',
  hasTotp = false,
  onClose,
  onVerified,
}: ReauthModalProps) {
  const [method, setMethod] = useState<'password' | 'totp' | 'otp_email'>(hasTotp ? 'totp' : 'password');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const sendEmailCode = async () => {
    if (!isSupabaseClientConfigured() || !userEmail) return;
    setError(null);
    const supabase = createClient();
    const { error: otpErr } = await supabase.auth.signInWithOtp({
      email: userEmail,
      options: { shouldCreateUser: false },
    });
    if (otpErr) {
      setError('Impossible d’envoyer le code de vérification pour le moment.');
      return;
    }
    setOtpSent(true);
    toast.success('Code à 6 chiffres envoyé par email.');
  };

  const handleVerify = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const payload =
        method === 'password'
          ? { method: 'password', password }
          : method === 'totp'
          ? { method: 'totp', code }
          : { method: 'otp_email', code };

      const res = await fetch('/api/security/reauth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message || 'Vérification refusée.');
        return;
      }

      toast.success('Identité confirmée\u00A0!');
      setPassword('');
      setCode('');
      onClose();
      await onVerified();
    } catch {
      setError('Le service de vérification est momentanément indisponible.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111018]/35 p-4">
      <div className="w-full max-w-md rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]">
              <ShieldCheck className="h-4 w-4" strokeWidth={1.5} />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--ink-primary)]">Confirmation de sécurité</h3>
              <p className="text-xs text-[var(--ink-secondary)]">{actionLabel}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="rounded-[5px] border border-transparent p-1.5 text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-hairline)] hover:bg-[var(--bg-hover)]"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setMethod('password');
              setError(null);
            }}
            className={`rounded-[5px] py-1.5 transition-colors ${
              method === 'password' ? 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)]' : 'text-[var(--ink-secondary)]'
            }`}
          >
            Mot de passe
          </button>
          <button
            type="button"
            onClick={() => {
              setMethod('otp_email');
              setError(null);
              if (!otpSent) void sendEmailCode();
            }}
            className={`rounded-[5px] py-1.5 transition-colors ${
              method === 'otp_email' ? 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)]' : 'text-[var(--ink-secondary)]'
            }`}
          >
            Code email
          </button>
          <button
            type="button"
            disabled={!hasTotp}
            onClick={() => {
              setMethod('totp');
              setError(null);
            }}
            className={`rounded-[5px] py-1.5 transition-colors disabled:opacity-45 ${
              method === 'totp' ? 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)]' : 'text-[var(--ink-secondary)]'
            }`}
          >
            Code 2FA
          </button>
        </div>

        <form onSubmit={handleVerify} className="space-y-4">
          {method === 'password' && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--ink-secondary)]">
                Mot de passe actuel
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--ink-muted)]" strokeWidth={1.5} />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] pl-9 pr-3 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
                />
              </div>
            </div>
          )}

          {method === 'otp_email' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--ink-secondary)]">
                <Mail className="h-4 w-4 shrink-0 text-[var(--brand-accent-text)]" strokeWidth={1.5} />
                <span>Code envoyé à {userEmail || 'votre adresse'}.</span>
              </div>
              <OtpInput value={code} onChange={setCode} onResend={sendEmailCode} disabled={loading} />
            </div>
          )}

          {method === 'totp' && (
            <div className="space-y-2">
              <p className="text-xs text-[var(--ink-secondary)]">
                Saisissez le code à 6 chiffres de votre application d’authentification.
              </p>
              <OtpInput value={code} onChange={setCode} disabled={loading} />
            </div>
          )}

          {error && (
            <p className="rounded-[6px] border border-[#C24136]/30 bg-[#FCEEEA] px-3 py-2 text-xs font-medium text-[#9B2C2C]">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={loading || (method !== 'password' && code.length !== 6)}
              className="inline-flex items-center gap-1.5 rounded-[6px] bg-[var(--brand-accent)] px-4 py-2 text-xs font-semibold text-[var(--brand-accent-ink)] transition-opacity hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
            >
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Confirmer
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
