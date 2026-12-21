'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Copy,
  Check,
  Mail,
  Sparkles,
  FileSpreadsheet,
  Webhook,
  Clock,
  ArrowRight,
  Eye,
  EyeOff,
  RefreshCw,
  ShieldAlert,
  Inbox,
} from 'lucide-react';
import { toast } from 'sonner';
import { HelpTip } from '@/components/ui/HelpTip';
import { ReauthModal } from '@/components/settings/ReauthModal';
import { EmailChannelSection } from '@/components/settings/EmailChannelSection';
import type { EmailConnectionPublicRow, IntegrationRow, WorkspaceRow } from '@/lib/types';
import type { PlanTier } from '@/config/plans';

interface IntegrationsClientProps {
  workspace: WorkspaceRow;
  initialIntegrations: IntegrationRow[];
  initialEmailConnections?: EmailConnectionPublicRow[];
  enableGmailOAuth?: boolean;
  enableMicrosoftOAuth?: boolean;
  appUrl: string;
  initialInboundSecret: string;
  planTier: PlanTier;
  isDemo?: boolean;
}

export function IntegrationsClient({
  workspace,
  initialIntegrations,
  initialEmailConnections = [],
  enableGmailOAuth = false,
  enableMicrosoftOAuth = false,
  appUrl,
  initialInboundSecret,
  planTier,
  isDemo = false,
}: IntegrationsClientProps) {
  const [integrations, setIntegrations] = useState(initialIntegrations);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showSecret, setShowSecret] = useState(false);
  const [secret, setSecret] = useState(initialInboundSecret);
  const [regenerating, setRegenerating] = useState(false);
  const [reauthOpen, setReauthOpen] = useState(false);

  const inbound = integrations.find((i) => i.provider === 'INBOUND_EMAIL');
  const webhook = integrations.find((i) => i.provider === 'WEBHOOK');
  const [webhookUrl, setWebhookUrl] = useState(
    (webhook?.config_json as { target_url?: string } | undefined)?.target_url ?? ''
  );

  const inboundEndpointUrl = `${appUrl.replace(/\/+$/, '')}/api/webhooks/inbound-email`;

  const partners = integrations.filter((i) =>
    ['TIIME', 'PENNYLANE', 'QUICKBOOKS', 'STRIPE'].includes(i.provider)
  );

  const copyValue = async (key: string, value: string, msg: string) => {
    await navigator.clipboard.writeText(value);
    setCopiedKey(key);
    toast.success(msg);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleRegenerateSecret = async () => {
    if (isDemo) {
      setSecret(`whsec_demo_${Math.random().toString(16).slice(2, 18)}`);
      toast.info('Action simulée en mode Démo — passez à Solo / Pro pour l’activer sur vos vrais clients.');
      return;
    }
    setRegenerating(true);
    try {
      const res = await fetch('/api/integrations/inbound-secret', { method: 'POST' });
      const json = await res.json();
      if (res.status === 403 && json.error === 'REAUTH_REQUIRED') {
        setReauthOpen(true);
        return;
      }
      if (res.ok && json.secret) {
        setSecret(json.secret);
        toast.success('Nouveau secret généré\u00A0!');
      } else {
        toast.error('Impossible de régénérer le secret.');
      }
    } finally {
      setRegenerating(false);
    }
  };

  const handleSaveWebhook = async () => {
    if (isDemo) {
      setIntegrations((prev) =>
        prev.map((i) => (i.provider === 'WEBHOOK' ? { ...i, status: 'ACTIVE' } : i))
      );
      toast.info('Action simulée en mode Démo — passez à Solo / Pro pour l’activer sur vos vrais clients.');
      return;
    }
    const res = await fetch('/api/integrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: 'WEBHOOK',
        display_name: 'Make / Zapier',
        status: 'ACTIVE',
        config_json: { target_url: webhookUrl },
      }),
    });
    if (res.ok) {
      const json = await res.json();
      setIntegrations((prev) =>
        prev.map((i) => (i.provider === 'WEBHOOK' ? json.integration : i))
      );
      toast.success('Webhook activé\u00A0!');
    } else {
      toast.error('Erreur lors de l’activation du webhook.');
    }
  };

  const handleRequestPartner = async (provider: IntegrationRow['provider'], displayName: string) => {
    if (isDemo) {
      toast.success(
        `Demande enregistrée pour ${displayName} — Action simulée en mode Démo : passez à Solo / Pro pour l’activer sur vos vrais clients.`
      );
      return;
    }
    const res = await fetch('/api/integrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider,
        display_name: displayName,
        status: 'PENDING_PARTNERSHIP',
        config_json: { requested_at: new Date().toISOString() },
      }),
    });
    if (res.ok) {
      toast.success(`Demande enregistrée pour ${displayName} — vous serez notifié dès l’ouverture API.`);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold text-text-primary">Intégrations &amp; Sources</h1>
          <HelpTip
            title="Webhook entrant, BCC & Sortie Pro"
            description="L’URL entrante alimente Recover automatiquement depuis votre CRM/ERP (authentifiée par x-inbound-secret). Le webhook sortant Make/Zapier (inclus Pro) notifie vos outils externes."
            guideHref="/aide"
          />
        </div>
        <p className="mt-1 text-sm text-text-secondary">
          Alimentez Avelonn Recover automatiquement depuis vos outils actuels et reliez vos boîtes mail d’expédition.
        </p>
      </div>

      {/* Boîtes mail & Expédition */}
      <EmailChannelSection
        workspace={workspace}
        initialConnections={initialEmailConnections}
        enableGmailOAuth={enableGmailOAuth}
        enableMicrosoftOAuth={enableMicrosoftOAuth}
        returnTo="/integrations"
        isDemo={isDemo}
      />

      {/* Palier 1 : Actifs dès MVP */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-text-secondary">
          1. Actifs dès maintenant
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-3xl border border-border-subtle bg-surface-card p-5">
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-avelonn-violet-soft text-avelonn-violet">
                <Mail className="h-5 w-5" />
              </div>
              <span className="rounded-full bg-status-paid-bg px-2.5 py-0.5 text-xs font-semibold text-status-paid">
                Actif
              </span>
            </div>
            <h3 className="mt-3 text-base font-bold text-text-primary">Transfert email / BCC</h3>
            <p className="mt-1 text-xs text-text-secondary">
              Mettez cette adresse unique en copie cachée (BCC) lors de l’envoi d’une facture ou transférez un PDF.
            </p>
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-border-subtle bg-surface-frame p-2">
              <code className="flex-1 truncate font-mono text-xs text-text-primary">
                {inbound?.inbound_alias_email ?? 'suivi@in.avelonn.com'}
              </code>
              <button
                type="button"
                onClick={() =>
                  copyValue('alias', inbound?.inbound_alias_email ?? '', 'Adresse BCC copiée\u00A0!')
                }
                className="rounded-lg bg-white p-1.5 text-text-primary shadow-xs hover:bg-avelonn-violet-soft"
                aria-label="Copier adresse BCC"
              >
                {copiedKey === 'alias' ? (
                  <Check className="h-4 w-4 text-status-paid" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-3xl border border-border-subtle bg-surface-card p-5">
            <div>
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-avelonn-violet-soft text-avelonn-violet">
                  <Sparkles className="h-5 w-5" />
                </div>
                <span className="rounded-full bg-status-paid-bg px-2.5 py-0.5 text-xs font-semibold text-status-paid">
                  Actif
                </span>
              </div>
              <h3 className="mt-3 text-base font-bold text-text-primary">Import PDF IA Vision</h3>
              <p className="mt-1 text-xs text-text-secondary">
                Déposez un PDF ou une photo de facture/devis : l’IA extrait client, échéance et montant.
              </p>
            </div>
            <Link
              href="/import"
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-avelonn-violet hover:underline"
            >
              Ouvrir l’import IA Vision <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="flex flex-col justify-between rounded-3xl border border-border-subtle bg-surface-card p-5">
            <div>
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-avelonn-violet-soft text-avelonn-violet">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <span className="rounded-full bg-status-paid-bg px-2.5 py-0.5 text-xs font-semibold text-status-paid">
                  Actif
                </span>
              </div>
              <h3 className="mt-3 text-base font-bold text-text-primary">Profils CSV sauvegardés</h3>
              <p className="mt-1 text-xs text-text-secondary">
                Importez vos exports CSV (Freebe, Indy, Excel…) et mémorisez votre mapping de colonnes.
              </p>
            </div>
            <Link
              href="/import"
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-avelonn-violet hover:underline"
            >
              Importer un CSV <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* Palier 2 : Automatisation Make / Zapier (Pro) */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-text-secondary">
          2. Automatisation Make / Zapier
        </h2>
        <div className="rounded-3xl border border-border-subtle bg-surface-card p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-status-info-bg text-status-info">
                <Webhook className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-text-primary">Webhooks Make / Zapier</h3>
                  <span className="rounded-full bg-avelonn-violet px-2.5 py-0.5 text-[11px] font-bold text-white">
                    Pro
                  </span>
                </div>
                <p className="text-xs text-text-secondary">
                  Connectez vos scénarios no-code pour injecter vos factures ou recevoir les événements Recover.
                </p>
              </div>
            </div>

            {planTier !== 'PRO' ? (
              <Link
                href="/checkout?plan=PRO"
                className="inline-flex items-center gap-1.5 rounded-full bg-avelonn-violet px-4 py-2 text-xs font-semibold text-white hover:bg-avelonn-violet-deep"
              >
                Débloquer avec Pro <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  webhook?.status === 'ACTIVE'
                    ? 'bg-status-paid-bg text-status-paid'
                    : 'bg-status-draft-bg text-status-draft'
                }`}
              >
                {webhook?.status === 'ACTIVE' ? 'Actif' : 'Inactif'}
              </span>
            )}
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            {/* Block A: Webhook entrant */}
            <div className="space-y-3 rounded-2xl border border-border-subtle bg-surface-frame p-4">
              <div className="text-xs font-bold text-text-primary">
                Webhook entrant (alimenter Recover)
              </div>
              <p className="text-xs text-text-secondary">
                Envoyez un <code className="font-mono">POST</code> JSON depuis Make ou Zapier vers cette URL :
              </p>
              <div className="flex items-center gap-2 rounded-xl border border-border-subtle bg-white p-2">
                <code className="flex-1 truncate font-mono text-xs text-text-primary">
                  {inboundEndpointUrl}
                </code>
                <button
                  type="button"
                  onClick={() => copyValue('url', inboundEndpointUrl, 'URL du webhook copiée\u00A0!')}
                  className="rounded-lg bg-surface-frame p-1.5 text-text-primary hover:bg-avelonn-violet-soft"
                  aria-label="Copier URL webhook"
                >
                  {copiedKey === 'url' ? (
                    <Check className="h-3.5 w-3.5 text-status-paid" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              <div className="text-xs font-semibold text-text-secondary">
                En-tête <code className="font-mono">x-inbound-secret</code>
              </div>
              <div className="flex items-center gap-1.5 rounded-xl border border-border-subtle bg-white p-2">
                <code className="flex-1 truncate font-mono text-xs text-text-primary">
                  {showSecret ? secret || 'Non généré' : '••••••••••••••••••••••••'}
                </code>
                <button
                  type="button"
                  onClick={() => setShowSecret((s) => !s)}
                  className="rounded-lg p-1.5 text-text-secondary hover:bg-surface-frame"
                  aria-label="Afficher ou masquer le secret"
                >
                  {showSecret ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => copyValue('secret', secret, 'Secret copié\u00A0!')}
                  className="rounded-lg p-1.5 text-text-secondary hover:bg-surface-frame"
                  aria-label="Copier le secret"
                >
                  {copiedKey === 'secret' ? (
                    <Check className="h-3.5 w-3.5 text-status-paid" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  disabled={regenerating}
                  onClick={handleRegenerateSecret}
                  className="inline-flex items-center gap-1 rounded-lg bg-surface-frame px-2 py-1 text-[11px] font-semibold text-text-primary hover:bg-avelonn-violet-soft"
                >
                  <RefreshCw className={`h-3 w-3 ${regenerating ? 'animate-spin' : ''}`} />
                  Régénérer
                </button>
              </div>
            </div>

            {/* Block B: Webhook sortant / Callback */}
            <div className="flex flex-col justify-between space-y-3 rounded-2xl border border-border-subtle bg-surface-frame p-4">
              <div className="space-y-2">
                <div className="text-xs font-bold text-text-primary">
                  Webhook sortant / Callback (notifier Make / Zapier)
                </div>
                <p className="text-xs text-text-secondary">
                  URL appelée lorsqu’un dossier change de statut (facture marquée payée, réponse détectée).
                </p>
                <input
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder="https://hook.eu1.make.com/..."
                  className="w-full rounded-xl border border-border-subtle bg-white px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveWebhook}
                  className="rounded-full bg-avelonn-ink px-4 py-2 text-xs font-semibold text-white hover:bg-avelonn-violet"
                >
                  Enregistrer &amp; activer
                </button>
              </div>
            </div>
          </div>

          {planTier !== 'PRO' && (
            <div className="flex items-center gap-2 rounded-xl bg-avelonn-amber-soft px-3.5 py-2 text-xs font-medium text-status-warn">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              Les webhooks automatisés Make / Zapier sont réservés au plan Pro.
            </div>
          )}
        </div>
      </section>

      {/* Palier 3 : Connecteurs à venir */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-text-secondary">
          3. Connecteurs directs &amp; boîte mail à venir
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {/* Mail & SPF/DKIM/DMARC card */}
          <div className="flex flex-col justify-between rounded-3xl border border-border-subtle bg-surface-card p-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-text-primary flex items-center gap-1.5">
                  <Inbox className="h-4 w-4 text-avelonn-violet shrink-0" />
                  Expédition pro &amp; OAuth
                </h3>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-status-paid-bg px-2 py-0.5 text-[11px] font-semibold text-status-paid">
                  SMTP / DNS actif
                </span>
              </div>
              <p className="mt-2 text-xs text-text-secondary">
                SMTP personnalisé &amp; domaine authentifié (SPF / DKIM / DMARC) actifs. OAuth Gmail / Outlook : bientôt.
              </p>
            </div>
            <Link
              href="/settings"
              className="mt-4 inline-flex w-full items-center justify-center rounded-full border border-border-subtle px-3 py-2 text-xs font-semibold text-text-primary hover:bg-avelonn-violet-soft"
            >
              Configurer dans Paramètres
            </Link>
          </div>

          {partners.map((p) => (
            <div
              key={p.id}
              className="flex flex-col justify-between rounded-3xl border border-border-subtle bg-surface-card p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-text-primary">{p.display_name}</h3>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-avelonn-amber-soft px-2 py-0.5 text-[11px] font-semibold text-status-warn">
                    <Clock className="h-3 w-3" /> Bientôt
                  </span>
                </div>
                <p className="mt-2 text-xs text-text-secondary">
                  Connecteur API direct en préparation. En attendant, utilisez l’import PDF IA, le transfert BCC ou le CSV.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleRequestPartner(p.provider, p.display_name)}
                className="mt-4 w-full rounded-full border border-border-subtle px-3 py-2 text-xs font-semibold text-text-primary hover:bg-avelonn-violet-soft"
              >
                Demander la connexion
              </button>
            </div>
          ))}
        </div>
      </section>

      <ReauthModal
        open={reauthOpen}
        actionLabel="Régénérer le secret de votre webhook entrant"
        onClose={() => setReauthOpen(false)}
        onVerified={handleRegenerateSecret}
      />
    </div>
  );
}
