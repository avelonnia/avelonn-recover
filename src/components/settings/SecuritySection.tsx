'use client';

import { useEffect, useState } from 'react';
import { KeyRound, Loader2, LogOut, QrCode, ShieldCheck, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { createClient, isSupabaseClientConfigured } from '@/lib/supabase/client';
import { OtpInput } from '@/components/auth/OtpInput';

interface SecuritySectionProps {
  userEmail: string;
  requireOtpNewDevice: boolean;
  onToggleOtpNewDevice: (nextVal: boolean) => Promise<void> | void;
  isDemoMode?: boolean;
}

export function SecuritySection({
  userEmail,
  requireOtpNewDevice,
  onToggleOtpNewDevice,
  isDemoMode = false,
}: SecuritySectionProps) {
  const [providers, setProviders] = useState<string[]>(['email']);
  const [emailVerified, setEmailVerified] = useState(true);
  const [totpFactorId, setTotpFactorId] = useState<string | null>(null);
  const [enrolling, setEnrolling] = useState(false);
  const [qrCodeUri, setQrCodeUri] = useState<string | null>(null);
  const [totpSecret, setTotpSecret] = useState<string | null>(null);
  const [pendingFactorId, setPendingFactorId] = useState<string | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [revokingSessions, setRevokingSessions] = useState(false);
  const [disabling2fa, setDisabling2fa] = useState(false);

  useEffect(() => {
    if (isDemoMode || !isSupabaseClientConfigured()) return;
    let active = true;
    const loadSecurityInfo = async () => {
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!active || !user) return;
        const appProviders = Array.isArray(user.app_metadata?.providers)
          ? (user.app_metadata.providers as string[])
          : user.app_metadata?.provider
          ? [String(user.app_metadata.provider)]
          : ['email'];
        setProviders(appProviders);
        setEmailVerified(Boolean(user.email_confirmed_at));

        const { data: factors } = await supabase.auth.mfa.listFactors();
        const verifiedTotp = factors?.totp?.find((f) => f.status === 'verified');
        setTotpFactorId(verifiedTotp?.id ?? null);
      } catch {
        // Ignore read error quietly
      }
    };
    void loadSecurityInfo();
    return () => {
      active = false;
    };
  }, [isDemoMode]);

  const handleStartEnroll = async () => {
    if (isDemoMode) {
      toast.info('Action simulée en mode Démo — passez à Solo / Pro pour l’activer sur vos vrais clients.');
      return;
    }
    if (!isSupabaseClientConfigured()) return;
    setEnrolling(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'Avelonn Recover TOTP',
      });
      if (error || !data) {
        toast.error('Impossible d’initialiser la 2FA pour le moment.');
        return;
      }
      setPendingFactorId(data.id);
      setQrCodeUri(data.totp.qr_code);
      setTotpSecret(data.totp.secret);
    } finally {
      setEnrolling(false);
    }
  };

  const handleVerifyEnroll = async (codeOverride?: string) => {
    const codeToUse = codeOverride ?? verifyCode;
    if (!pendingFactorId || codeToUse.length !== 6) return;
    setVerifying(true);
    try {
      const supabase = createClient();
      const { data: challenge, error: chErr } = await supabase.auth.mfa.challenge({
        factorId: pendingFactorId,
      });
      if (chErr || !challenge) {
        toast.error('Code invalide. Réessayez.');
        return;
      }
      const { error: verErr } = await supabase.auth.mfa.verify({
        factorId: pendingFactorId,
        challengeId: challenge.id,
        code: codeToUse,
      });
      if (verErr) {
        toast.error('Code à 6 chiffres incorrect.');
        return;
      }
      setTotpFactorId(pendingFactorId);
      setPendingFactorId(null);
      setQrCodeUri(null);
      setTotpSecret(null);
      setVerifyCode('');
      toast.success('Double authentification 2FA activée\u00A0!');
    } finally {
      setVerifying(false);
    }
  };

  const handleDisable2fa = async () => {
    if (!totpFactorId || isDemoMode || !isSupabaseClientConfigured()) return;
    setDisabling2fa(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.mfa.unenroll({ factorId: totpFactorId });
      if (error) {
        toast.error('Vérifiez votre code 2FA ou reconnectez-vous récemment avant de désactiver la 2FA.');
        return;
      }
      setTotpFactorId(null);
      toast.success('2FA désactivée.');
    } finally {
      setDisabling2fa(false);
    }
  };

  const handleRevokeOtherSessions = async () => {
    if (isDemoMode) {
      toast.info('Action simulée en mode Démo — passez à Solo / Pro pour l’activer sur vos vrais clients.');
      return;
    }
    if (!isSupabaseClientConfigured()) return;
    setRevokingSessions(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signOut({ scope: 'others' });
      if (error) {
        toast.error('Impossible de déconnecter les autres sessions pour le moment.');
        return;
      }
      toast.success('Toutes les autres sessions ont été déconnectées.');
    } finally {
      setRevokingSessions(false);
    }
  };

  const formatProvider = (p: string) => {
    if (p === 'google') return 'Google';
    if (p === 'azure') return 'Microsoft';
    return 'Email & Mot de passe';
  };

  return (
    <div className="rounded-3xl border border-border-subtle bg-surface-card p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-status-paid" />
          <h2 className="text-base font-bold text-text-primary">Sécurité, 2FA &amp; Sessions</h2>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold ${
            totpFactorId ? 'bg-status-paid-bg text-status-paid' : 'bg-surface-frame text-text-secondary'
          }`}
        >
          {totpFactorId ? '2FA activée' : 'Non activée'}
        </span>
      </div>

      {/* Email & linked providers */}
      <div className="grid gap-3 rounded-2xl border border-border-subtle bg-surface-frame/60 p-4 text-xs sm:grid-cols-2">
        <div>
          <span className="font-semibold text-text-secondary">Adresse vérifiée :</span>{' '}
          <span className="font-semibold text-text-primary">{userEmail}</span>{' '}
          {emailVerified && (
            <span className="ml-1 rounded-full bg-status-paid-bg px-2 py-0.5 text-[10px] font-bold text-status-paid">
              Vérifiée
            </span>
          )}
        </div>
        <div>
          <span className="font-semibold text-text-secondary">Méthodes liées :</span>{' '}
          <span className="font-semibold text-text-primary">
            {providers.map(formatProvider).join(', ')}
          </span>
        </div>
      </div>

      {/* New device OTP option */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-subtle p-4">
        <div className="flex items-start gap-2.5">
          <Smartphone className="mt-0.5 h-4 w-4 text-avelonn-violet shrink-0" />
          <div>
            <div className="text-xs font-bold text-text-primary">
              Demander un code email à chaque nouvelle connexion / nouvel appareil
            </div>
            <p className="text-[11px] text-text-secondary">
              Un appareil vérifié reste mémorisé 30 jours via cookie sécurisé.
            </p>
          </div>
        </div>
        <input
          type="checkbox"
          checked={requireOtpNewDevice}
          onChange={(e) => onToggleOtpNewDevice(e.target.checked)}
          className="h-4 w-4 rounded accent-avelonn-violet cursor-pointer"
        />
      </div>

      {/* TOTP 2FA enrollment / status */}
      <div className="rounded-2xl border border-border-subtle p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <KeyRound className="mt-0.5 h-4 w-4 text-avelonn-violet shrink-0" />
            <div>
              <div className="text-xs font-bold text-text-primary">
                Double authentification 2FA (Google Authenticator, 1Password, Apple Mots de passe…)
              </div>
              <p className="text-[11px] text-text-secondary">
                Protège vos coordonnées IBAN, secrets webhooks et la suppression du compte.
              </p>
            </div>
          </div>

          {!totpFactorId && !qrCodeUri && (
            <button
              type="button"
              disabled={enrolling}
              onClick={handleStartEnroll}
              className="inline-flex items-center gap-1.5 rounded-full bg-avelonn-ink px-4 py-2 text-xs font-semibold text-white hover:bg-avelonn-violet disabled:opacity-60"
            >
              {enrolling ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <QrCode className="h-3.5 w-3.5" />}
              Activer la 2FA
            </button>
          )}

          {totpFactorId && (
            <button
              type="button"
              disabled={disabling2fa}
              onClick={handleDisable2fa}
              className="rounded-full border border-status-overdue/30 bg-status-overdue-bg px-4 py-2 text-xs font-semibold text-status-overdue"
            >
              {disabling2fa ? 'Désactivation…' : 'Désactiver la 2FA'}
            </button>
          )}
        </div>

        {qrCodeUri && (
          <div className="mt-3 grid gap-4 rounded-2xl border border-border-subtle bg-surface-frame p-4 sm:grid-cols-12">
            <div className="flex flex-col items-center justify-center sm:col-span-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrCodeUri}
                alt="QR Code 2FA TOTP"
                className="h-36 w-36 rounded-xl border border-border-subtle bg-white p-2"
              />
              {totpSecret && (
                <code className="mt-2 break-all text-center text-[10px] text-text-secondary">
                  Clé manuelle : {totpSecret}
                </code>
              )}
            </div>
            <div className="flex flex-col justify-center space-y-3 sm:col-span-8">
              <p className="text-xs font-medium text-text-primary">
                1. Scannez ce QR code avec votre application d’authentification.
                <br />
                2. Saisissez le code à 6 chiffres généré pour confirmer l’activation :
              </p>
              <OtpInput
                value={verifyCode}
                onChange={setVerifyCode}
                onComplete={(c) => void handleVerifyEnroll(c)}
                disabled={verifying}
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setQrCodeUri(null);
                    setPendingFactorId(null);
                    setVerifyCode('');
                  }}
                  className="rounded-full border border-border-subtle px-3 py-1.5 text-xs font-semibold text-text-secondary"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={verifying || verifyCode.length !== 6}
                  onClick={() => void handleVerifyEnroll()}
                  className="rounded-full bg-avelonn-violet px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                >
                  {verifying ? 'Vérification…' : 'Valider la 2FA'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Revoke other sessions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <span className="text-xs text-text-secondary">
          Fermer toutes les sessions actives sur d’autres navigateurs ou téléphones.
        </span>
        <button
          type="button"
          disabled={revokingSessions}
          onClick={handleRevokeOtherSessions}
          className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle px-4 py-2 text-xs font-semibold text-text-primary hover:bg-surface-hover"
        >
          {revokingSessions ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LogOut className="h-3.5 w-3.5" />}
          Déconnecter toutes les autres sessions
        </button>
      </div>
    </div>
  );
}
