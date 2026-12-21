'use client';

import { useState } from 'react';
import { CheckCircle2, Globe, Loader2, Mail, Send, Server, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { HelpTip } from '@/components/ui/HelpTip';
import type { DnsRecordSpec, EmailChannelType, EmailConnectionPublicRow } from '@/lib/types';

interface Props {
  initialConnection: EmailConnectionPublicRow;
  enableEmailOAuth: boolean;
  isDemo?: boolean;
}

export function EmailChannelSection({
  initialConnection,
  enableEmailOAuth,
  isDemo = false,
}: Props) {
  const [conn, setConn] = useState<EmailConnectionPublicRow>(initialConnection);
  const [smtpPassword, setSmtpPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [verifyingDomain, setVerifyingDomain] = useState(false);

  const selectChannel = (channel: EmailChannelType) => {
    setConn((prev) => ({ ...prev, channel_type: channel }));
  };

  const handleSaveChannel = async () => {
    if (isDemo) {
      toast.success('Canal d’expédition enregistré pour cette session (Mode Démo).');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/settings/email-channel', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channelType: conn.channel_type,
          senderName: conn.sender_name ?? '',
          senderEmail: conn.sender_email ?? '',
          replyToEmail: conn.reply_to_email ?? '',
          smtpHost: conn.smtp_host ?? '',
          smtpPort: conn.smtp_port ?? 465,
          smtpSecure: conn.smtp_secure,
          smtpUser: conn.smtp_user ?? '',
          smtpPassword: smtpPassword.trim() || undefined,
          customDomain: conn.custom_domain ?? '',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || 'Impossible d’enregistrer le canal d’envoi.');
        return;
      }
      setConn(data.connection);
      setSmtpPassword('');
      toast.success('Canal d’expédition enregistré\u00A0!');
    } catch {
      toast.error('Le service est momentanément indisponible.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    if (isDemo) {
      toast.success('Test de connexion simulé avec succès (Mode Démo).');
      return;
    }

    setTesting(true);
    try {
      // Save current configuration first when SMTP
      const saveRes = await fetch('/api/settings/email-channel', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channelType: conn.channel_type,
          senderName: conn.sender_name ?? '',
          senderEmail: conn.sender_email ?? '',
          replyToEmail: conn.reply_to_email ?? '',
          smtpHost: conn.smtp_host ?? '',
          smtpPort: conn.smtp_port ?? 465,
          smtpSecure: conn.smtp_secure,
          smtpUser: conn.smtp_user ?? '',
          smtpPassword: smtpPassword.trim() || undefined,
          customDomain: conn.custom_domain ?? '',
        }),
      });
      if (saveRes.ok) {
        const savedData = await saveRes.json();
        setConn(savedData.connection);
        setSmtpPassword('');
      }

      const res = await fetch('/api/settings/email-channel/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || 'Le test d’expédition a échoué.');
        return;
      }
      toast.success(`Email test envoyé avec succès à ${data.sentTo}\u00A0!`);
      setConn((prev) => ({ ...prev, last_tested_at: new Date().toISOString(), last_error: null }));
    } catch {
      toast.error('Le service de test est momentanément indisponible.');
    } finally {
      setTesting(false);
    }
  };

  const handleVerifyDomain = async () => {
    if (!conn.sender_email?.includes('@')) {
      toast.error('Saisissez votre adresse email professionnelle (ex. facturation@entreprise.fr).');
      return;
    }

    if (isDemo) {
      const domain = conn.sender_email.split('@')[1];
      const demoDns: DnsRecordSpec[] = [
        { type: 'TXT', host: domain, value: 'v=spf1 include:_spf.resend.com ~all', purpose: 'SPF', verified: true },
        { type: 'CNAME', host: `avelonn._domainkey.${domain}`, value: 'dkim.mail.avelonn.com', purpose: 'DKIM', verified: false },
        { type: 'TXT', host: `_dmarc.${domain}`, value: `v=DMARC1; p=none; rua=mailto:postmaster@${domain}`, purpose: 'DMARC', verified: true },
      ];
      setConn((prev) => ({
        ...prev,
        custom_domain: domain,
        domain_status: 'PENDING',
        dns_records_json: demoDns,
      }));
      toast.info('Enregistrements DNS générés (aperçu démo).');
      return;
    }

    setVerifyingDomain(true);
    try {
      const res = await fetch('/api/settings/email-channel/domain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderEmail: conn.sender_email.trim(),
          action: 'VERIFY',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || 'Vérification DNS impossible.');
        return;
      }
      setConn((prev) => ({
        ...prev,
        custom_domain: data.domain,
        domain_status: data.domainStatus,
        dns_records_json: data.dnsRecords,
      }));
      if (data.domainStatus === 'VERIFIED') {
        toast.success('Domaine vérifié (SPF, DKIM et DMARC détectés)\u00A0!');
      } else {
        toast.info('Enregistrements DNS mis à jour. Certaines entrées sont encore en attente de propagation.');
      }
    } catch {
      toast.error('Impossible de vérifier le domaine pour le moment.');
    } finally {
      setVerifyingDomain(false);
    }
  };

  return (
    <div className="space-y-4 rounded-3xl border border-border-subtle bg-surface-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Mail className="h-4 w-4 text-avelonn-violet" />
          <h2 className="text-base font-bold text-text-primary">
            Canal d’expédition des relances (email de l’entreprise)
          </h2>
          <HelpTip
            title="SMTP vs Domaine personnalisé"
            description="Utilisez votre propre boîte mail (SMTP Gmail, OVH, IONOS, Zoho…) ou authentifiez votre domaine (SPF/DKIM/DMARC). Les secrets sont chiffrés en AES-256-GCM côté serveur."
            guideHref="/aide"
          />
        </div>
        <span className="rounded-full bg-surface-frame px-3 py-1 text-[11px] font-semibold text-text-secondary">
          Chiffrement serveur AES-256-GCM
        </span>
      </div>

      <p className="text-xs text-text-secondary">
        Choisissez librement avec quelle adresse partent vos relances. Vous pouvez basculer de canal à tout moment ; en cas d’indisponibilité temporaire d’un canal personnel, Avelonn assure un repli propre si autorisé.
      </p>

      {/* Channel selector cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => selectChannel('PLATFORM')}
          className={`rounded-2xl border p-3.5 text-left transition ${
            conn.channel_type === 'PLATFORM'
              ? 'border-avelonn-violet bg-avelonn-violet-soft/40'
              : 'border-border-subtle bg-surface-frame/50 hover:bg-surface-hover'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-bold text-text-primary">
            <span>Avelonn clé en main</span>
            <span className="rounded-full bg-status-paid-bg px-2 py-0.5 text-[10px] text-status-paid">
              Par défaut
            </span>
          </div>
          <p className="mt-1 text-[11px] text-text-secondary">
            Envoi immédiat via notre domaine avec votre Nom d’expéditeur et Reply-To.
          </p>
        </button>

        <button
          type="button"
          onClick={() => selectChannel('SMTP')}
          className={`rounded-2xl border p-3.5 text-left transition ${
            conn.channel_type === 'SMTP'
              ? 'border-avelonn-violet bg-avelonn-violet-soft/40'
              : 'border-border-subtle bg-surface-frame/50 hover:bg-surface-hover'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-bold text-text-primary">
            <span>SMTP personnalisé</span>
            <Server className="h-3.5 w-3.5 text-avelonn-violet" />
          </div>
          <p className="mt-1 text-[11px] text-text-secondary">
            Gmail (mot de passe app), OVH, Hostinger, IONOS, Zoho, Brevo…
          </p>
        </button>

        <button
          type="button"
          onClick={() => selectChannel('CUSTOM_DOMAIN')}
          className={`rounded-2xl border p-3.5 text-left transition ${
            conn.channel_type === 'CUSTOM_DOMAIN'
              ? 'border-avelonn-violet bg-avelonn-violet-soft/40'
              : 'border-border-subtle bg-surface-frame/50 hover:bg-surface-hover'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-bold text-text-primary">
            <span>Domaine personnalisé</span>
            <Globe className="h-3.5 w-3.5 text-avelonn-violet" />
          </div>
          <p className="mt-1 text-[11px] text-text-secondary">
            Expédition authentifiée @votre-entreprise.fr (SPF / DKIM / DMARC).
          </p>
        </button>

        <div className="rounded-2xl border border-border-subtle bg-surface-frame/40 p-3.5">
          <div className="flex items-center justify-between text-xs font-bold text-text-primary">
            <span>Google / Microsoft</span>
            <span className="rounded-full bg-avelonn-amber-soft px-2 py-0.5 text-[10px] font-semibold text-status-warn">
              {enableEmailOAuth ? 'Actif' : 'Bientôt disponible'}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-text-secondary">
            Connexion directe Gmail API &amp; Microsoft Graph.
          </p>
        </div>
      </div>

      {/* PLATFORM config */}
      {conn.channel_type === 'PLATFORM' && (
        <div className="rounded-2xl border border-border-subtle bg-surface-frame/60 p-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Nom d’expéditeur affiché</label>
              <input
                value={conn.sender_name ?? ''}
                onChange={(e) => setConn({ ...conn, sender_name: e.target.value })}
                className="w-full rounded-xl border border-border-subtle bg-white px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">
                Adresse Reply-To (où arrivent les réponses clients)
              </label>
              <input
                type="email"
                value={conn.reply_to_email ?? ''}
                onChange={(e) => setConn({ ...conn, reply_to_email: e.target.value })}
                className="w-full rounded-xl border border-border-subtle bg-white px-3 py-2 text-xs"
              />
            </div>
          </div>
        </div>
      )}

      {/* SMTP config */}
      {conn.channel_type === 'SMTP' && (
        <div className="rounded-2xl border border-border-subtle bg-surface-frame/60 p-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Hôte SMTP *</label>
              <input
                value={conn.smtp_host ?? ''}
                onChange={(e) => setConn({ ...conn, smtp_host: e.target.value })}
                placeholder="smtp.gmail.com / ssl0.ovh.net"
                className="w-full rounded-xl border border-border-subtle bg-white px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Port *</label>
              <input
                type="number"
                value={conn.smtp_port ?? 465}
                onChange={(e) => setConn({ ...conn, smtp_port: Number(e.target.value) || 465 })}
                className="w-full rounded-xl border border-border-subtle bg-white px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Adresse d’expédition *</label>
              <input
                type="email"
                value={conn.sender_email ?? ''}
                onChange={(e) => setConn({ ...conn, sender_email: e.target.value })}
                placeholder="facturation@entreprise.fr"
                className="w-full rounded-xl border border-border-subtle bg-white px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Utilisateur SMTP *</label>
              <input
                value={conn.smtp_user ?? ''}
                onChange={(e) => setConn({ ...conn, smtp_user: e.target.value })}
                placeholder="facturation@entreprise.fr"
                className="w-full rounded-xl border border-border-subtle bg-white px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">
                Mot de passe / App Password {conn.has_smtp_password ? '(déjà enregistré)' : '*'}
              </label>
              <input
                type="password"
                value={smtpPassword}
                onChange={(e) => setSmtpPassword(e.target.value)}
                placeholder={conn.has_smtp_password ? '•••••••• (laisser vide pour conserver)' : 'Mot de passe d’application'}
                className="w-full rounded-xl border border-border-subtle bg-white px-3 py-2 text-xs"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-text-primary cursor-pointer">
            <input
              type="checkbox"
              checked={conn.smtp_secure}
              onChange={(e) => setConn({ ...conn, smtp_secure: e.target.checked })}
              className="h-4 w-4 rounded accent-avelonn-violet"
            />
            Connexion chiffrée TLS / SSL (recommandé pour port 465)
          </label>
        </div>
      )}

      {/* CUSTOM DOMAIN config */}
      {conn.channel_type === 'CUSTOM_DOMAIN' && (
        <div className="rounded-2xl border border-border-subtle bg-surface-frame/60 p-4 space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[220px]">
              <label className="mb-1 block text-xs font-semibold text-text-secondary">
                Email professionnel d’expédition *
              </label>
              <input
                type="email"
                value={conn.sender_email ?? ''}
                onChange={(e) => setConn({ ...conn, sender_email: e.target.value })}
                placeholder="facturation@votre-entreprise.fr"
                className="w-full rounded-xl border border-border-subtle bg-white px-3 py-2 text-xs"
              />
            </div>
            <button
              type="button"
              disabled={verifyingDomain}
              onClick={handleVerifyDomain}
              className="inline-flex items-center gap-1.5 rounded-full bg-avelonn-violet px-4 py-2 text-xs font-semibold text-white hover:bg-avelonn-violet-deep disabled:opacity-60"
            >
              {verifyingDomain ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
              Vérifier le domaine
            </button>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                conn.domain_status === 'VERIFIED'
                  ? 'bg-status-paid-bg text-status-paid'
                  : 'bg-avelonn-amber-soft text-status-warn'
              }`}
            >
              {conn.domain_status === 'VERIFIED' ? 'Vérifié' : 'En attente DNS'}
            </span>
          </div>

          {conn.dns_records_json.length > 0 && (
            <div className="space-y-2 pt-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-text-secondary">
                Enregistrements DNS à ajouter chez votre hébergeur (OVH, Cloudflare, Gandi…)
              </div>
              <div className="space-y-1.5">
                {conn.dns_records_json.map((rec, i) => (
                  <div
                    key={`${rec.purpose}-${i}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-white p-2.5 text-[11px]"
                  >
                    <div className="space-y-0.5">
                      <span className="font-bold text-text-primary">
                        {rec.purpose} ({rec.type})
                      </span>{' '}
                      <span className="font-mono text-text-secondary">{rec.host}</span>
                      <div className="font-mono text-[10px] text-text-secondary break-all">{rec.value}</div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        rec.verified ? 'bg-status-paid-bg text-status-paid' : 'bg-surface-frame text-text-secondary'
                      }`}
                    >
                      {rec.verified && <CheckCircle2 className="h-3 w-3" />}
                      {rec.verified ? 'OK' : 'À configurer'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* OAuth Gmail / Microsoft 365 buttons behind feature flag */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-border-subtle bg-surface-frame/40 p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!enableEmailOAuth}
            onClick={() => toast.info('Connexion Gmail API en cours de finalisation.')}
            className="rounded-xl border border-border-subtle bg-white px-3 py-1.5 text-xs font-semibold text-text-primary disabled:opacity-55"
          >
            Connecter Gmail / Google Workspace
          </button>
          <button
            type="button"
            disabled={!enableEmailOAuth}
            onClick={() => toast.info('Connexion Microsoft 365 / Outlook en cours de finalisation.')}
            className="rounded-xl border border-border-subtle bg-white px-3 py-1.5 text-xs font-semibold text-text-primary disabled:opacity-55"
          >
            Connecter Microsoft 365 / Outlook
          </button>
          {!enableEmailOAuth && (
            <span className="rounded-full bg-avelonn-amber-soft px-2.5 py-0.5 text-[11px] font-semibold text-status-warn">
              OAuth boîte mail : Bientôt disponible
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={testing}
            onClick={handleTestConnection}
            className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-white px-4 py-2 text-xs font-semibold text-text-primary hover:bg-surface-hover disabled:opacity-60"
          >
            {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            Tester la connexion &amp; envoyer un email test
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveChannel}
            className="inline-flex items-center gap-1.5 rounded-full bg-avelonn-ink px-4 py-2 text-xs font-semibold text-white hover:bg-avelonn-violet disabled:opacity-60"
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Enregistrer ce canal
          </button>
        </div>
      </div>
    </div>
  );
}
