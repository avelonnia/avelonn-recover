'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Globe,
  HelpCircle,
  Loader2,
  Mail,
  Plus,
  Send,
  Server,
  ShieldCheck,
  Star,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { HelpTip } from '@/components/ui/HelpTip';
import { ReauthModal } from '@/components/settings/ReauthModal';
import {
  SMTP_PROVIDER_PRESETS,
  formatMailboxStatusBadge,
  getProviderPreset,
} from '@/lib/email/providers';
import type {
  DnsRecordSpec,
  EmailConnectionPublicRow,
  EmailMailboxProvider,
  WorkspaceRow,
} from '@/lib/types';

interface EmailChannelSectionProps {
  workspace: WorkspaceRow;
  initialConnections: EmailConnectionPublicRow[];
  initialConnection?: EmailConnectionPublicRow;
  enableGmailOAuth?: boolean;
  enableMicrosoftOAuth?: boolean;
  enableEmailOAuth?: boolean;
  returnTo?: string;
  isDemo?: boolean;
  onConnectionsChange?: (connections: EmailConnectionPublicRow[]) => void;
}

export function EmailChannelSection({
  workspace,
  initialConnections,
  initialConnection,
  enableGmailOAuth = false,
  enableMicrosoftOAuth = false,
  enableEmailOAuth = false,
  returnTo = '/settings',
  isDemo = false,
  onConnectionsChange,
}: EmailChannelSectionProps) {
  const seedList =
    initialConnections.length > 0
      ? initialConnections
      : initialConnection
      ? [initialConnection]
      : [];

  const [connections, setConnections] = useState<EmailConnectionPublicRow[]>(seedList);
  const [selectedCard, setSelectedCard] = useState<'GOOGLE' | 'MICROSOFT' | 'SMTP' | 'PLATFORM'>(
    () => {
      const def = seedList.find((c) => c.is_default) ?? seedList[0];
      if (!def || def.channel_type === 'PLATFORM') return 'SMTP';
      if (def.channel_type === 'GOOGLE_OAUTH') return 'GOOGLE';
      if (def.channel_type === 'MICROSOFT_OAUTH') return 'MICROSOFT';
      return 'SMTP';
    }
  );

  // Guided SMTP / IMAP wizard state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [providerPreset, setProviderPreset] = useState<EmailMailboxProvider>('GMAIL_SMTP');
  const [label, setLabel] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [senderName, setSenderName] = useState(workspace.sender_name || workspace.company_name);
  const [replyToEmail, setReplyToEmail] = useState(workspace.reply_to_email);
  const [smtpPassword, setSmtpPassword] = useState('');
  const [smtpHost, setSmtpHost] = useState('smtp.gmail.com');
  const [smtpPort, setSmtpPort] = useState(465);
  const [smtpSecure, setSmtpSecure] = useState(true);
  const [smtpUser, setSmtpUser] = useState('');
  const [imapSyncEnabled, setImapSyncEnabled] = useState(true);
  const [imapHost, setImapHost] = useState('imap.gmail.com');
  const [imapPort, setImapPort] = useState(993);
  const [imapSecure, setImapSecure] = useState(true);
  const [showAdvancedSmtp, setShowAdvancedSmtp] = useState(false);

  // Custom domain collapsible
  const [showCustomDomain, setShowCustomDomain] = useState(false);
  const [customDomainEmail, setCustomDomainEmail] = useState('');
  const [domainStatus, setDomainStatus] = useState<'PENDING' | 'VERIFIED' | 'ERROR'>('PENDING');
  const [dnsRecords, setDnsRecords] = useState<DnsRecordSpec[]>(() => {
    const dom = seedList.find((c) => c.channel_type === 'CUSTOM_DOMAIN');
    return dom?.dns_records_json ?? [];
  });

  const [saving, setSaving] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [verifyingDomain, setVerifyingDomain] = useState(false);
  const [reauthPendingAction, setReauthPendingAction] = useState<(() => Promise<void>) | null>(null);

  const gmailEnabled = Boolean(enableGmailOAuth || enableEmailOAuth);
  const microsoftEnabled = Boolean(enableMicrosoftOAuth || enableEmailOAuth);

  const syncConnections = (next: EmailConnectionPublicRow[]) => {
    setConnections(next);
    onConnectionsChange?.(next);
  };

  const applyPreset = (presetId: EmailMailboxProvider) => {
    const preset = getProviderPreset(presetId);
    setProviderPreset(preset.id);
    setSmtpHost(preset.smtpHost);
    setSmtpPort(preset.smtpPort);
    setSmtpSecure(preset.smtpSecure);
    setImapHost(preset.imapHost);
    setImapPort(preset.imapPort);
    setImapSecure(preset.imapSecure);
    setSelectedCard('SMTP');
    if (preset.id === 'CUSTOM_SMTP') {
      setShowAdvancedSmtp(true);
    }
  };

  const openEditMailbox = (conn: EmailConnectionPublicRow) => {
    setEditingId(conn.id ?? null);
    setSelectedCard('SMTP');
    setProviderPreset((conn.provider as EmailMailboxProvider) || 'CUSTOM_SMTP');
    setLabel(conn.label ?? '');
    setSenderEmail(conn.sender_email ?? '');
    setSenderName(conn.sender_name ?? (workspace.sender_name || workspace.company_name));
    setReplyToEmail(conn.reply_to_email ?? workspace.reply_to_email);
    setSmtpHost(conn.smtp_host ?? '');
    setSmtpPort(conn.smtp_port ?? 465);
    setSmtpSecure(conn.smtp_secure);
    setSmtpUser(conn.smtp_user ?? conn.sender_email ?? '');
    setImapSyncEnabled(Boolean(conn.imap_sync_enabled));
    setImapHost(conn.imap_host ?? '');
    setImapPort(conn.imap_port ?? 993);
    setImapSecure(conn.imap_secure !== false);
    setSmtpPassword('');
  };

  const resetWizard = () => {
    setEditingId(null);
    setLabel('');
    setSenderEmail('');
    setSmtpUser('');
    setSmtpPassword('');
    applyPreset('GMAIL_SMTP');
  };

  const saveAndTestSmtp = async () => {
    if (!senderEmail.trim().includes('@')) {
      toast.error('Saisissez votre adresse email professionnelle.');
      return;
    }
    if (!editingId && !smtpPassword.trim()) {
      toast.error('Saisissez votre mot de passe ou mot de passe d’application.');
      return;
    }

    if (isDemo) {
      const demoConn: EmailConnectionPublicRow = {
        id: editingId ?? `demo-box-${Date.now()}`,
        workspace_id: workspace.id,
        label: label.trim() || senderName.trim() || senderEmail.trim(),
        provider: providerPreset,
        channel_type: 'SMTP',
        sender_email: senderEmail.trim().toLowerCase(),
        sender_name: senderName.trim() || workspace.company_name,
        reply_to_email: replyToEmail.trim() || senderEmail.trim().toLowerCase(),
        is_default: connections.length === 0,
        status: 'CONNECTED',
        smtp_host: smtpHost.trim(),
        smtp_port: smtpPort,
        smtp_secure: smtpSecure,
        smtp_user: (smtpUser || senderEmail).trim(),
        has_smtp_password: true,
        has_oauth_tokens: false,
        imap_sync_enabled: imapSyncEnabled,
        imap_host: imapHost.trim(),
        imap_port: imapPort,
        imap_secure: imapSecure,
        custom_domain: null,
        domain_status: 'PENDING',
        dns_records_json: [],
        is_active: true,
        last_tested_at: new Date().toISOString(),
        last_error: null,
      };
      const updated = editingId
        ? connections.map((c) => (c.id === editingId ? demoConn : c))
        : [...connections, demoConn];
      syncConnections(updated);
      resetWizard();
      toast.success(
        `Boîte ${demoConn.sender_email} testée et connectée — Action simulée en mode Démo.`
      );
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/settings/email-channel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingId,
          label: label.trim() || senderName.trim() || senderEmail.trim(),
          provider: providerPreset,
          channelType: 'SMTP',
          senderName: senderName.trim(),
          senderEmail: senderEmail.trim().toLowerCase(),
          replyToEmail: replyToEmail.trim() || senderEmail.trim().toLowerCase(),
          smtpHost: smtpHost.trim(),
          smtpPort,
          smtpSecure,
          smtpUser: (smtpUser || senderEmail).trim(),
          smtpPassword: smtpPassword.trim() || undefined,
          imapSyncEnabled,
          imapHost: imapHost.trim(),
          imapPort,
          imapSecure,
        }),
      });
      const json = await res.json();
      if (res.status === 403 && json.error === 'REAUTH_REQUIRED') {
        setReauthPendingAction(() => saveAndTestSmtp);
        return;
      }
      if (!res.ok) {
        toast.error(json.message || 'Impossible d’enregistrer cette boîte mail.');
        return;
      }

      const savedId = json.connection?.id;
      if (savedId) {
        setTestingId(savedId);
        const testRes = await fetch('/api/settings/email-channel/test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ connectionId: savedId }),
        });
        const testJson = await testRes.json();
        setTestingId(null);

        const refreshed = await fetch('/api/settings/email-channel').then((r) => r.json());
        if (refreshed.connections) syncConnections(refreshed.connections);

        if (testRes.ok) {
          toast.success(`Boîte ${senderEmail} vérifiée et email test envoyé à ${testJson.sentTo}\u00A0!`);
          resetWizard();
        } else {
          toast.error(testJson.message || 'Connexion refusée lors du test.');
        }
      }
    } finally {
      setSaving(false);
      setTestingId(null);
    }
  };

  const handleTestExisting = async (conn: EmailConnectionPublicRow) => {
    if (!conn.id) return;
    if (isDemo) {
      syncConnections(
        connections.map((c) =>
          c.id === conn.id
            ? { ...c, status: 'CONNECTED', last_tested_at: new Date().toISOString(), last_error: null }
            : c
        )
      );
      toast.success(`Test réussi pour ${conn.sender_email || conn.label} (Mode Démo).`);
      return;
    }

    setTestingId(conn.id);
    try {
      const res = await fetch('/api/settings/email-channel/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connectionId: conn.id }),
      });
      const json = await res.json();
      const refreshed = await fetch('/api/settings/email-channel').then((r) => r.json());
      if (refreshed.connections) syncConnections(refreshed.connections);

      if (res.ok) {
        toast.success(`Email test envoyé à ${json.sentTo}\u00A0!`);
      } else {
        toast.error(json.message || 'Le test de connexion a échoué.');
      }
    } finally {
      setTestingId(null);
    }
  };

  const handleSetDefault = async (id: string) => {
    if (isDemo) {
      syncConnections(connections.map((c) => ({ ...c, is_default: c.id === id })));
      toast.success('Boîte par défaut mise à jour (Mode Démo).');
      return;
    }
    const res = await fetch('/api/settings/email-channel', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, isDefault: true }),
    });
    if (res.ok) {
      const json = await res.json();
      if (json.connections) syncConnections(json.connections);
      toast.success('Boîte par défaut mise à jour.');
    }
  };

  const handleDeleteMailbox = async (id: string) => {
    if (isDemo) {
      syncConnections(connections.filter((c) => c.id !== id));
      toast.success('Boîte supprimée pour cette session (Mode Démo).');
      return;
    }
    const res = await fetch(`/api/settings/email-channel?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    const json = await res.json();
    if (res.status === 403 && json.error === 'REAUTH_REQUIRED') {
      setReauthPendingAction(() => () => handleDeleteMailbox(id));
      return;
    }
    if (res.ok) {
      syncConnections(json.connections ?? []);
      toast.success('Boîte supprimée.');
    } else {
      toast.error('Impossible de supprimer cette boîte.');
    }
  };

  const handleVerifyDomain = async () => {
    if (!customDomainEmail.trim().includes('@')) {
      toast.error('Saisissez une adresse email pro (ex. facturation@entreprise.fr).');
      return;
    }
    if (isDemo) {
      const domain = customDomainEmail.split('@')[1];
      setDnsRecords([
        { type: 'TXT', host: domain, value: 'v=spf1 include:_spf.resend.com ~all', purpose: 'SPF', verified: true },
        { type: 'CNAME', host: `avelonn._domainkey.${domain}`, value: 'dkim.mail.avelonn.com', purpose: 'DKIM', verified: false },
        { type: 'TXT', host: `_dmarc.${domain}`, value: `v=DMARC1; p=none; rua=mailto:postmaster@${domain}`, purpose: 'DMARC', verified: true },
      ]);
      setDomainStatus('PENDING');
      toast.info('Enregistrements DNS générés (Mode Démo).');
      return;
    }
    setVerifyingDomain(true);
    try {
      const res = await fetch('/api/settings/email-channel/domain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderEmail: customDomainEmail.trim(), action: 'VERIFY' }),
      });
      const json = await res.json();
      if (res.status === 403 && json.error === 'REAUTH_REQUIRED') {
        setReauthPendingAction(() => handleVerifyDomain);
        return;
      }
      if (!res.ok) {
        toast.error(json.message || 'Vérification DNS impossible.');
        return;
      }
      setDomainStatus(json.domainStatus);
      setDnsRecords(json.dnsRecords ?? []);
      const refreshed = await fetch('/api/settings/email-channel').then((r) => r.json());
      if (refreshed.connections) syncConnections(refreshed.connections);
      toast.success(
        json.domainStatus === 'VERIFIED'
          ? 'Domaine vérifié (SPF, DKIM et DMARC détectés)\u00A0!'
          : 'Enregistrements DNS générés — ajoutez les entrées manquantes chez votre hébergeur.'
      );
    } finally {
      setVerifyingDomain(false);
    }
  };

  const activePreset = getProviderPreset(providerPreset);
  const defaultConn = connections.find((c) => c.is_default) ?? connections[0] ?? null;
  const previewFromName =
    defaultConn?.sender_name || workspace.sender_name || workspace.company_name;
  const previewFromEmail =
    defaultConn && defaultConn.channel_type !== 'PLATFORM' && defaultConn.sender_email
      ? defaultConn.sender_email
      : 'notifications@mail.avelonn.com';
  const previewReplyTo =
    defaultConn?.reply_to_email || workspace.response_notification_email || workspace.reply_to_email;

  return (
    <section
      id="boites-mail"
      className="space-y-5 rounded-3xl border border-border-subtle bg-surface-card p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-avelonn-violet" />
            <h2 className="text-lg font-bold text-text-primary">
              Boîtes mail &amp; Expédition
            </h2>
            <HelpTip
              title="Comment partent vos emails ?"
              description="Reliez une ou plusieurs adresses de votre entreprise (comptabilité, commercial, gérant). Vos clients reçoivent un vrai email depuis votre adresse, et vous pouvez choisir quelle boîte utiliser pour chaque Playbook."
              guideHref="/aide"
            />
          </div>
          <p className="mt-1 text-xs text-text-secondary">
            Reliez la ou les boîtes mail de votre entreprise pour que vos relances partent avec votre vraie adresse (et inspirent une confiance maximale).
          </p>
        </div>

        <div className="rounded-2xl border border-border-subtle bg-surface-frame px-3.5 py-2 text-[11px]">
          <div className="font-bold text-text-muted">Ce que verra votre client aujourd’hui :</div>
          <div className="mt-0.5 text-text-primary">
            <strong>De :</strong> {previewFromName} &lt;{previewFromEmail}&gt;
          </div>
          <div className="text-text-secondary">
            <strong>Répondre à :</strong> {previewReplyTo}
          </div>
        </div>
      </div>

      {/* Connected Mailboxes List */}
      {connections.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wide text-text-muted">
              Boîtes connectées ({connections.length})
            </h3>
            <button
              type="button"
              onClick={resetWizard}
              className="inline-flex items-center gap-1 rounded-full bg-avelonn-violet-soft px-3 py-1 text-[11px] font-semibold text-avelonn-violet hover:brightness-95"
            >
              <Plus className="h-3 w-3" />
              Ajouter une autre boîte
            </button>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {connections.map((conn) => {
              const badge = formatMailboxStatusBadge(conn.status ?? 'UNCONFIGURED');
              return (
                <div
                  key={conn.id || conn.sender_email || 'default'}
                  className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 ${
                    conn.is_default
                      ? 'border-avelonn-violet/50 bg-avelonn-violet-soft/20'
                      : 'border-border-subtle bg-white'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-text-primary">
                        {conn.label || conn.sender_email || 'Boîte entreprise'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {conn.is_default && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-avelonn-ink px-2 py-0.5 text-[10px] font-bold text-white">
                            <Star className="h-2.5 w-2.5" />
                            Par défaut
                          </span>
                        )}
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${badge.className}`}>
                          {badge.label}
                        </span>
                      </div>
                    </div>
                    <div className="text-xs font-medium text-text-secondary">
                      {conn.sender_email || 'Via domaine Avelonn'}
                    </div>
                    {conn.last_error && (
                      <p className="text-[11px] font-medium text-rose-700">{conn.last_error}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 border-t border-border-subtle pt-2.5 text-[11px]">
                    {!conn.is_default && conn.id && (
                      <button
                        type="button"
                        onClick={() => void handleSetDefault(conn.id!)}
                        className="rounded-lg border border-border-subtle px-2.5 py-1 font-semibold text-text-primary hover:bg-surface-frame"
                      >
                        Définir par défaut
                      </button>
                    )}
                    {conn.id && (
                      <button
                        type="button"
                        disabled={testingId === conn.id}
                        onClick={() => void handleTestExisting(conn)}
                        className="inline-flex items-center gap-1 rounded-lg border border-border-subtle px-2.5 py-1 font-semibold text-text-primary hover:bg-surface-frame"
                      >
                        {testingId === conn.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Send className="h-3 w-3" />
                        )}
                        Tester
                      </button>
                    )}
                    {conn.channel_type === 'SMTP' && (
                      <button
                        type="button"
                        onClick={() => openEditMailbox(conn)}
                        className="rounded-lg border border-border-subtle px-2.5 py-1 font-semibold text-text-secondary hover:bg-surface-frame"
                      >
                        Modifier
                      </button>
                    )}
                    {conn.id && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteMailbox(conn.id!)}
                        className="ml-auto rounded-lg p-1 text-text-muted hover:bg-rose-50 hover:text-rose-600"
                        title="Supprimer cette boîte"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4 Clear Connection Options */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* Card 1: Google / Gmail */}
        <div
          onClick={() => setSelectedCard('GOOGLE')}
          className={`cursor-pointer rounded-2xl border p-4 transition ${
            selectedCard === 'GOOGLE'
              ? 'border-avelonn-violet bg-avelonn-violet-soft/30'
              : 'border-border-subtle bg-white hover:bg-surface-frame/60'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-text-primary">Google / Gmail</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                gmailEnabled
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              {gmailEnabled ? 'OAuth prêt' : 'Validation en cours'}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-text-secondary">
            Les emails partent depuis votre vraie adresse Gmail / Workspace et apparaissent dans vos Envoyés.
          </p>
          <div className="mt-3 space-y-1.5">
            {gmailEnabled ? (
              <a
                href={`/api/email-connections/google/start?returnTo=${encodeURIComponent(returnTo)}`}
                className="inline-flex w-full items-center justify-center rounded-xl bg-avelonn-ink px-3 py-2 text-[11px] font-semibold text-white hover:bg-avelonn-violet"
              >
                Connecter Google / Gmail
              </a>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  applyPreset('GMAIL_SMTP');
                }}
                className="w-full rounded-xl bg-avelonn-ink px-3 py-2 text-[11px] font-semibold text-white hover:bg-avelonn-violet"
              >
                Connecter Gmail via mot de passe d’application
              </button>
            )}
          </div>
        </div>

        {/* Card 2: Microsoft 365 / Outlook */}
        <div
          onClick={() => setSelectedCard('MICROSOFT')}
          className={`cursor-pointer rounded-2xl border p-4 transition ${
            selectedCard === 'MICROSOFT'
              ? 'border-avelonn-violet bg-avelonn-violet-soft/30'
              : 'border-border-subtle bg-white hover:bg-surface-frame/60'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-text-primary">Microsoft 365 / Outlook</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                microsoftEnabled
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              {microsoftEnabled ? 'OAuth prêt' : 'Validation en cours'}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-text-secondary">
            Envoi via votre messagerie Microsoft 365 / Outlook avec copie automatique dans vos Éléments envoyés.
          </p>
          <div className="mt-3 space-y-1.5">
            {microsoftEnabled ? (
              <a
                href={`/api/email-connections/microsoft/start?returnTo=${encodeURIComponent(returnTo)}`}
                className="inline-flex w-full items-center justify-center rounded-xl bg-avelonn-ink px-3 py-2 text-[11px] font-semibold text-white hover:bg-avelonn-violet"
              >
                Connecter Microsoft 365 / Outlook
              </a>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  applyPreset('OUTLOOK_SMTP');
                }}
                className="w-full rounded-xl bg-avelonn-ink px-3 py-2 text-[11px] font-semibold text-white hover:bg-avelonn-violet"
              >
                Connecter Outlook via assistant guidé
              </button>
            )}
          </div>
        </div>

        {/* Card 3: Guided SMTP / IMAP */}
        <button
          type="button"
          onClick={() => setSelectedCard('SMTP')}
          className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
            selectedCard === 'SMTP'
              ? 'border-avelonn-violet bg-avelonn-violet-soft/30'
              : 'border-border-subtle bg-white hover:bg-surface-frame/60'
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-text-primary">Autre boîte mail pro</span>
              <Server className="h-3.5 w-3.5 text-avelonn-violet" />
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-text-secondary">
              Assistant guidé en 3 étapes pour OVH, IONOS, Hostinger, Infomaniak, Zoho, iCloud, Gmail ou Outlook.
            </p>
          </div>
          <span className="mt-3 inline-block text-[11px] font-bold text-avelonn-violet">
            Configurer ci-dessous ↓
          </span>
        </button>

        {/* Card 4: Quick Start via Avelonn */}
        <button
          type="button"
          onClick={() => setSelectedCard('PLATFORM')}
          className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
            selectedCard === 'PLATFORM'
              ? 'border-avelonn-violet bg-avelonn-violet-soft/30'
              : 'border-border-subtle bg-white hover:bg-surface-frame/60'
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-text-primary">Envoi via Avelonn</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                Démarrage rapide
              </span>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-text-secondary">
              Sans connecter de boîte. Recommandé uniquement pour tester — reliez votre boîte pro pour un maximum de confiance client.
            </p>
          </div>
          <span className="mt-3 inline-block text-[11px] font-semibold text-text-muted">
            Sans connexion
          </span>
        </button>
      </div>

      {/* Platform quick-start explanation */}
      {selectedCard === 'PLATFORM' && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-950 space-y-2">
          <p className="font-bold">Mode Démarrage rapide — sans connexion</p>
          <p>
            Envoyé via le domaine Avelonn au nom de <strong>{workspace.company_name}</strong> ; les réponses clients sont redirigées vers{' '}
            <strong>{workspace.response_notification_email || workspace.reply_to_email}</strong>. Recommandé uniquement pour tester — reliez votre boîte pro pour un maximum de confiance client.
          </p>
        </div>
      )}

      {/* Guided 3-step SMTP/IMAP Wizard */}
      {selectedCard === 'SMTP' && (
        <div className="space-y-4 rounded-2xl border border-border-subtle bg-surface-frame/60 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-text-primary">
              {editingId ? 'Modifier la boîte mail' : 'Assistant guidé — Connecter une boîte mail en 3 étapes'}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={resetWizard}
                className="text-xs font-semibold text-avelonn-violet hover:underline"
              >
                + Ajouter plutôt une nouvelle boîte
              </button>
            )}
          </div>

          {/* Step 1: Visual provider selector */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-text-secondary">
              Étape 1 · Choisissez votre fournisseur de messagerie
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {SMTP_PROVIDER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={`rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
                    providerPreset === preset.id
                      ? 'border-avelonn-violet bg-avelonn-violet-soft/60 text-avelonn-violet'
                      : 'border-border-subtle bg-white text-text-primary hover:bg-surface-hover'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Contextual concise help */}
            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 text-xs text-sky-950">
              <div className="flex items-center gap-1.5 font-bold">
                <HelpCircle className="h-3.5 w-3.5 shrink-0 text-sky-700" />
                {activePreset.helpTitle}
              </div>
              <ul className="mt-1 space-y-0.5 text-[11px]">
                {activePreset.helpSteps.map((s, idx) => (
                  <li key={idx}>• {s}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Step 2: Simple inputs */}
          <div className="space-y-3">
            <div className="text-xs font-bold text-text-secondary">
              Étape 2 · Renseignez votre adresse et votre mot de passe d’accès
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-text-secondary">
                  Adresse email professionnelle *
                </label>
                <input
                  type="email"
                  value={senderEmail}
                  onChange={(e) => {
                    setSenderEmail(e.target.value);
                    if (!smtpUser || smtpUser === senderEmail) {
                      setSmtpUser(e.target.value);
                    }
                  }}
                  placeholder="compta@votre-entreprise.fr"
                  className="w-full rounded-xl border border-border-subtle bg-white px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-text-secondary">
                  Nom affiché au client
                </label>
                <input
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="Camille — Atelier Horizon"
                  className="w-full rounded-xl border border-border-subtle bg-white px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-text-secondary">
                  Mot de passe ou mot de passe d’application *
                </label>
                <input
                  type="password"
                  value={smtpPassword}
                  onChange={(e) => setSmtpPassword(e.target.value)}
                  placeholder={editingId ? '•••••••• (laisser vide pour conserver)' : 'Code à 16 caractères ou mot de passe'}
                  className="w-full rounded-xl border border-border-subtle bg-white px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-text-secondary">
                  Libellé interne (ex. Comptabilité, Commercial)
                </label>
                <input
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Boîte comptabilité"
                  className="w-full rounded-xl border border-border-subtle bg-white px-3 py-2 text-xs"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-text-primary cursor-pointer">
              <input
                type="checkbox"
                checked={imapSyncEnabled}
                onChange={(e) => setImapSyncEnabled(e.target.checked)}
                className="h-4 w-4 accent-avelonn-violet"
              />
              Détecter automatiquement les réponses clients (IMAP en lecture seule) pour stopper les relances dès qu’un client répond
            </label>

            {/* Collapsible advanced server settings */}
            <div>
              <button
                type="button"
                onClick={() => setShowAdvancedSmtp((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-text-secondary hover:text-text-primary"
              >
                {showAdvancedSmtp ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                Paramètres avancés (hôte, port, SSL/TLS, IMAP)
              </button>

              {showAdvancedSmtp && (
                <div className="mt-3 grid gap-3 rounded-xl border border-border-subtle bg-white p-3.5 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-text-secondary">
                      Hôte SMTP
                    </label>
                    <input
                      value={smtpHost}
                      onChange={(e) => setSmtpHost(e.target.value)}
                      className="w-full rounded-lg border border-border-subtle px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-text-secondary">
                      Port SMTP
                    </label>
                    <input
                      type="number"
                      value={smtpPort}
                      onChange={(e) => setSmtpPort(Number(e.target.value) || 465)}
                      className="w-full rounded-lg border border-border-subtle px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-text-secondary">
                      Identifiant SMTP
                    </label>
                    <input
                      value={smtpUser}
                      onChange={(e) => setSmtpUser(e.target.value)}
                      placeholder={senderEmail}
                      className="w-full rounded-lg border border-border-subtle px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-text-secondary">
                      Hôte IMAP (lecture réponses)
                    </label>
                    <input
                      value={imapHost}
                      onChange={(e) => setImapHost(e.target.value)}
                      className="w-full rounded-lg border border-border-subtle px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-text-secondary">
                      Port IMAP
                    </label>
                    <input
                      type="number"
                      value={imapPort}
                      onChange={(e) => setImapPort(Number(e.target.value) || 993)}
                      className="w-full rounded-lg border border-border-subtle px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-text-secondary">
                      Répondre à (Reply-To)
                    </label>
                    <input
                      type="email"
                      value={replyToEmail}
                      onChange={(e) => setReplyToEmail(e.target.value)}
                      className="w-full rounded-lg border border-border-subtle px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <label className="sm:col-span-3 flex items-center gap-2 text-xs text-text-secondary">
                    <input
                      type="checkbox"
                      checked={smtpSecure}
                      onChange={(e) => setSmtpSecure(e.target.checked)}
                      className="h-3.5 w-3.5 accent-avelonn-violet"
                    />
                    Chiffrement SSL direct (activé sur port 465 ; décochez pour STARTTLS sur port 587)
                  </label>
                </div>
              )}
            </div>
          </div>

          {/* Step 3: Mandatory Test & Save */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-3">
            <span className="text-xs font-semibold text-text-secondary">
              Étape 3 · Vérifiez l’envoi réel avant de l’utiliser sur vos clients
            </span>
            <button
              type="button"
              disabled={saving || Boolean(testingId)}
              onClick={() => void saveAndTestSmtp()}
              className="inline-flex items-center gap-2 rounded-full bg-avelonn-ink px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-avelonn-violet disabled:opacity-60"
            >
              {saving || testingId ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              Tester la connexion &amp; m’envoyer un email test
            </button>
          </div>
        </div>
      )}

      {/* Collapsible Advanced Custom Domain (SPF / DKIM / DMARC) */}
      <div className="border-t border-border-subtle pt-3">
        <button
          type="button"
          onClick={() => setShowCustomDomain((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-secondary hover:text-avelonn-violet"
        >
          <Globe className="h-3.5 w-3.5" />
          Utiliser un domaine personnalisé (SPF / DKIM / DMARC) — option avancée PME
          {showCustomDomain ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>

        {showCustomDomain && (
          <div className="mt-3 rounded-2xl border border-border-subtle bg-surface-frame/60 p-4 space-y-3">
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-[220px]">
                <label className="mb-1 block text-xs font-semibold text-text-secondary">
                  Adresse professionnelle d’expédition *
                </label>
                <input
                  type="email"
                  value={customDomainEmail}
                  onChange={(e) => setCustomDomainEmail(e.target.value)}
                  placeholder="facturation@votre-entreprise.fr"
                  className="w-full rounded-xl border border-border-subtle bg-white px-3 py-2 text-xs"
                />
              </div>
              <button
                type="button"
                disabled={verifyingDomain}
                onClick={() => void handleVerifyDomain()}
                className="inline-flex items-center gap-1.5 rounded-full bg-avelonn-violet px-4 py-2 text-xs font-semibold text-white hover:bg-avelonn-violet-deep disabled:opacity-60"
              >
                {verifyingDomain ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5" />
                )}
                Vérifier le domaine
              </button>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  domainStatus === 'VERIFIED'
                    ? 'bg-status-paid-bg text-status-paid'
                    : 'bg-avelonn-amber-soft text-status-warn'
                }`}
              >
                {domainStatus === 'VERIFIED' ? 'Vérifié' : 'En attente DNS'}
              </span>
            </div>

            {dnsRecords.length > 0 && (
              <div className="space-y-1.5">
                {dnsRecords.map((rec, i) => (
                  <div
                    key={`${rec.purpose}-${i}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-white p-2.5 text-[11px]"
                  >
                    <div>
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
            )}
          </div>
        )}
      </div>

      <ReauthModal
        open={Boolean(reauthPendingAction)}
        actionLabel="Ajouter, modifier ou supprimer une boîte mail d’expédition"
        onClose={() => setReauthPendingAction(null)}
        onVerified={() => {
          const retry = reauthPendingAction;
          setReauthPendingAction(null);
          if (retry) void retry();
        }}
      />
    </section>
  );
}
