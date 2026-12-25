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
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [updatingPassword, setUpdatingPassword] = useState(false);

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
      toast.info('Action simulée en mode Démo — passez à Standard / Pro pour l’activer sur vos vrais clients.');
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
      toast.info('Action simulée en mode Démo — passez à Standard / Pro pour l’activer sur vos vrais clients.');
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

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemoMode) {
      toast.info('Action simulée en mode Démo — passez à Standard / Pro pour modifier votre mot de passe.');
      return;
    }
    if (newPassword.length < 8) {
      toast.error('Le mot de passe doit contenir au moins 8 caractères.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Les deux mots de passe ne correspondent pas.');
      return;
    }
    if (!isSupabaseClientConfigured()) {
      toast.error('Service de sécurité momentanément indisponible.');
      return;
    }
    setUpdatingPassword(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        toast.error('Impossible de mettre à jour le mot de passe. Reconnectez-vous et réessayez.');
        return;
      }
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Mot de passe mis à jour avec succès\u00A0!');
    } catch {
      toast.error('Service de sécurité momentanément indisponible.');
    } finally {
      setUpdatingPassword(false);
    }
  };

  const formatProvider = (p: string) => {
    if (p === 'google') return 'Google';
    if (p === 'azure') return 'Microsoft';
    return 'Email & Mot de passe';
  };

  return (
    <div className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#1F5E42]" strokeWidth={1.5} />
          <h2 className="text-base font-bold text-[var(--ink-primary)]">Sécurité, 2FA &amp; Sessions</h2>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-[5px] px-2.5 py-1 text-xs font-semibold ${
            totpFactorId ? 'bg-[#ECF6F1] text-[#1F5E42]' : 'bg-[#F2F4F7] text-[var(--ink-secondary)]'
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${totpFactorId ? 'bg-[#1F7A54]' : 'bg-[#64748B]'}`} />
          {totpFactorId ? '2FA activée' : 'Non activée'}
        </span>
      </div>

      {/* Email & linked providers */}
      <div className="grid gap-3 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 text-xs sm:grid-cols-2">
        <div>
          <span className="font-semibold text-[var(--ink-secondary)]">Adresse vérifiée :</span>{' '}
          <span className="font-semibold text-[var(--ink-primary)]">{userEmail}</span>{' '}
          {emailVerified && (
            <span className="ml-1 inline-flex items-center gap-1 rounded-[5px] bg-[#ECF6F1] px-2 py-0.5 text-xs font-bold text-[#1F5E42]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#1F7A54]" />
              Vérifiée
            </span>
          )}
        </div>
        <div>
          <span className="font-semibold text-[var(--ink-secondary)]">Méthodes liées :</span>{' '}
          <span className="font-semibold text-[var(--ink-primary)]">
            {providers.map(formatProvider).join(', ')}
          </span>
        </div>
      </div>

      {/* New device OTP option */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[var(--border-hairline)] p-4">
        <div className="flex items-start gap-2.5">
          <Smartphone className="mt-0.5 h-4 w-4 text-[var(--brand-accent-text)] shrink-0" strokeWidth={1.5} />
          <div>
            <div className="text-xs font-bold text-[var(--ink-primary)]">
              Demander un code email à chaque nouvelle connexion / nouvel appareil
            </div>
            <p className="text-xs text-[var(--ink-secondary)]">
              Un appareil vérifié reste mémorisé 30 jours via cookie sécurisé.
            </p>
          </div>
        </div>
        <input
          type="checkbox"
          checked={requireOtpNewDevice}
          onChange={(e) => onToggleOtpNewDevice(e.target.checked)}
          className="h-4 w-4 rounded accent-[var(--brand-accent)] cursor-pointer"
        />
      </div>

      {/* TOTP 2FA enrollment / status */}
      <div className="rounded-[6px] border border-[var(--border-hairline)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <KeyRound className="mt-0.5 h-4 w-4 text-[var(--brand-accent-text)] shrink-0" strokeWidth={1.5} />
            <div>
              <div className="text-xs font-bold text-[var(--ink-primary)]">
                Double authentification 2FA (Google Authenticator, 1Password, Apple Mots de passe…)
              </div>
              <p className="text-xs text-[var(--ink-secondary)]">
                Protège vos coordonnées IBAN, secrets webhooks et la suppression du compte.
              </p>
            </div>
          </div>

          {!totpFactorId && !qrCodeUri && (
            <button
              type="button"
              disabled={enrolling}
              onClick={handleStartEnroll}
              className="inline-flex items-center gap-1.5 rounded-[6px] bg-[var(--brand-accent)] px-4 py-2 text-xs font-semibold text-[var(--brand-accent-ink)] transition-opacity hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
            >
              {enrolling ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <QrCode className="h-3.5 w-3.5" strokeWidth={1.5} />}
              Activer la 2FA
            </button>
          )}

          {totpFactorId && (
            <button
              type="button"
              disabled={disabling2fa}
              onClick={handleDisable2fa}
              className="rounded-[6px] border border-[#C24136]/30 bg-[#FCEEEA] px-4 py-2 text-xs font-semibold text-[#9B2C2C] transition-opacity hover:opacity-90"
            >
              {disabling2fa ? 'Désactivation…' : 'Désactiver la 2FA'}
            </button>
          )}
        </div>

        {qrCodeUri && (
          <div className="mt-3 grid gap-4 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 sm:grid-cols-12">
            <div className="flex flex-col items-center justify-center sm:col-span-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrCodeUri}
                alt="QR Code 2FA TOTP"
                className="h-36 w-36 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2"
              />
              {totpSecret && (
                <code className="mt-2 break-all text-center text-xs text-[var(--ink-secondary)]">
                  Clé manuelle : {totpSecret}
                </code>
              )}
            </div>
            <div className="flex flex-col justify-center space-y-3 sm:col-span-8">
              <p className="text-xs font-medium text-[var(--ink-primary)]">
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
                  className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={verifying || verifyCode.length !== 6}
                  onClick={() => void handleVerifyEnroll()}
                  className="rounded-[6px] bg-[var(--brand-accent)] px-4 py-1.5 text-xs font-semibold text-[var(--brand-accent-ink)] transition-opacity hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
                >
                  {verifying ? 'Vérification…' : 'Valider la 2FA'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Password update block */}
      <form
        onSubmit={(e) => void handleUpdatePassword(e)}
        className="rounded-[6px] border border-[var(--border-hairline)] p-4 space-y-3"
      >
        <div>
          <div className="text-xs font-bold text-[var(--ink-primary)]">
            Modifier mon mot de passe
          </div>
          <p className="text-xs text-[var(--ink-secondary)]">
            Définissez un mot de passe d’au moins 8 caractères (utile aussi après un lien «&nbsp;Oublié&nbsp;?&nbsp;»).
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            type="password"
            minLength={8}
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Nouveau mot de passe (8 min.)"
            className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
          />
          <input
            type="password"
            minLength={8}
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Confirmer le mot de passe"
            className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
          />
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={updatingPassword || newPassword.length < 8 || confirmPassword.length < 8}
            className="inline-flex items-center gap-1.5 rounded-[6px] bg-[var(--brand-accent)] px-4 py-2 text-xs font-semibold text-[var(--brand-accent-ink)] transition-opacity hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
          >
            {updatingPassword && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Mettre à jour le mot de passe
          </button>
        </div>
      </form>

      {/* Revoke other sessions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <span className="text-xs text-[var(--ink-secondary)]">
          Fermer toutes les sessions actives sur d’autres navigateurs ou téléphones.
        </span>
        <button
          type="button"
          disabled={revokingSessions}
          onClick={handleRevokeOtherSessions}
          className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
        >
          {revokingSessions ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LogOut className="h-3.5 w-3.5" strokeWidth={1.5} />}
          Déconnecter toutes les autres sessions
        </button>
      </div>
    </div>
  );
}
