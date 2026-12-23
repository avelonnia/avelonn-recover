'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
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
  Info,
} from 'lucide-react';
import { toast } from 'sonner';
import { HelpTip } from '@/components/ui/HelpTip';
import { SmartTooltip } from '@/components/ui/SmartTooltip';
import { CopyButton } from '@/components/ui/CopyButton';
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

  const handleRegenerateSecret = async () => {
    if (isDemo) {
      setSecret(`whsec_demo_${Math.random().toString(16).slice(2, 18)}`);
      toast.info('Action simulée en mode Démo — passez à Standard / Pro pour l’activer sur vos vrais clients.');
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
      toast.info('Action simulée en mode Démo — passez à Standard / Pro pour l’activer sur vos vrais clients.');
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
        `Demande enregistrée pour ${displayName} — Action simulée en mode Démo : passez à Standard / Pro pour l’activer sur vos vrais clients.`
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
          <h1 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">Intégrations &amp; Sources</h1>
          <HelpTip
            title="Webhook entrant, BCC & Sortie Pro"
            description="L’URL entrante alimente Recover automatiquement depuis votre CRM/ERP (authentifiée par x-inbound-secret). Le webhook sortant Make/Zapier (inclus Pro) notifie vos outils externes."
            guideHref="/aide"
          />
        </div>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          Sources automatiques et boîtes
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
        <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
          1. Actifs dès maintenant
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <div className="flex items-center justify-between">
              <div className="flex h-9 w-9 items-center justify-center rounded-[5px] bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]">
                <Mail className="h-4 w-4" strokeWidth={1.5} />
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#ECF6F1] px-2 py-0.5 text-xs font-semibold text-[#1F5E42]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#1F7A54]" />
                Actif
              </span>
            </div>
            <div className="mt-3 flex items-center gap-1.5">
              <h3 className="text-sm font-bold text-[var(--ink-primary)]">Transfert email / BCC</h3>
              <SmartTooltip
                content="Placez cette adresse en copie cachée (BCC) à l’envoi d’une facture ou transférez un PDF."
                clickToToggle
              >
                <button type="button" aria-label="Astuce BCC" className="text-[var(--ink-muted)] hover:text-[var(--brand-accent-text)]">
                  <Info className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
              </SmartTooltip>
            </div>
            <p className="mt-1 text-xs text-[var(--ink-secondary)]">
              Copie cachée BCC ou transfert PDF.
            </p>
            <div className="mt-4 flex items-center gap-2 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2">
              <code className="flex-1 truncate font-mono text-xs text-[var(--ink-primary)]">
                {inbound?.inbound_alias_email ?? 'suivi@in.avelonn.com'}
              </code>
              <CopyButton
                value={inbound?.inbound_alias_email ?? 'suivi@in.avelonn.com'}
                tooltip="Copier l’adresse BCC"
                iconOnly
              />
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <div>
              <div className="flex items-center justify-between">
                <div className="flex h-9 w-9 items-center justify-center rounded-[5px] bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]">
                  <Sparkles className="h-4 w-4" strokeWidth={1.5} />
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#ECF6F1] px-2 py-0.5 text-xs font-semibold text-[#1F5E42]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#1F7A54]" />
                  Actif
                </span>
              </div>
              <h3 className="mt-3 text-sm font-bold text-[var(--ink-primary)]">Import PDF IA Vision</h3>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                Extraction automatique des factures et devis.
              </p>
            </div>
            <Link
              href="/import"
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-accent-text)] hover:underline"
            >
              Ouvrir l’import <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            </Link>
          </div>

          <div className="flex flex-col justify-between rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <div>
              <div className="flex items-center justify-between">
                <div className="flex h-9 w-9 items-center justify-center rounded-[5px] bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]">
                  <FileSpreadsheet className="h-4 w-4" strokeWidth={1.5} />
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#ECF6F1] px-2 py-0.5 text-xs font-semibold text-[#1F5E42]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#1F7A54]" />
                  Actif
                </span>
              </div>
              <h3 className="mt-3 text-sm font-bold text-[var(--ink-primary)]">Profils CSV sauvegardés</h3>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                Imports Freebe, Indy et Excel mémorisés.
              </p>
            </div>
            <Link
              href="/import"
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-accent-text)] hover:underline"
            >
              Importer un CSV <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            </Link>
          </div>
        </div>
      </section>

      {/* Palier 2 : Automatisation Make / Zapier (Pro) */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
          2. Automatisation Make / Zapier
        </h2>
        <div className="space-y-5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-[5px] bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]">
                <Webhook className="h-4 w-4" strokeWidth={1.5} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-[var(--ink-primary)]">Webhooks Make / Zapier</h3>
                  <span className="rounded-[4px] border border-[var(--brand-accent)]/25 bg-[var(--brand-accent-soft)] px-2 py-0.5 text-xs font-bold text-[var(--brand-accent-text)]">
                    Pro
                  </span>
                </div>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Synchronisation no-code entrante et sortante.
                </p>
              </div>
            </div>

            {planTier !== 'PRO' ? (
              <Link
                href="/checkout/start?plan=pro"
                className="inline-flex items-center gap-1.5 rounded-[5px] bg-[var(--brand-accent)] px-4 py-2 text-xs font-semibold text-[var(--brand-accent-ink)] transition-colors hover:bg-[var(--brand-accent-hover)]"
              >
                Débloquer avec Pro <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
              </Link>
            ) : (
              <span
                className={`inline-flex items-center gap-1.5 rounded-[5px] px-2.5 py-1 text-xs font-semibold ${
                  webhook?.status === 'ACTIVE'
                    ? 'bg-[#ECF6F1] text-[#1F5E42]'
                    : 'bg-[#F2F4F7] text-[var(--ink-secondary)]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    webhook?.status === 'ACTIVE' ? 'bg-[#1F7A54]' : 'bg-[#64748B]'
                  }`}
                />
                {webhook?.status === 'ACTIVE' ? 'Actif' : 'Inactif'}
              </span>
            )}
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            {/* Block A: Webhook entrant */}
            <div className="space-y-3 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)]">
                <span>Webhook entrant (alimenter Recover)</span>
                <SmartTooltip content="Envoyez un POST JSON authentifié par x-inbound-secret." clickToToggle>
                  <button type="button" aria-label="Détails webhook entrant" className="text-[var(--ink-muted)] hover:text-[var(--brand-accent-text)]">
                    <Info className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                </SmartTooltip>
              </div>
              <div className="flex items-center gap-2 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2">
                <code className="flex-1 truncate font-mono text-xs text-[var(--ink-primary)]">
                  {inboundEndpointUrl}
                </code>
                <CopyButton value={inboundEndpointUrl} tooltip="Copier l’URL du webhook" iconOnly />
              </div>

              <div className="text-xs font-semibold text-[var(--ink-secondary)]">
                En-tête <code className="font-mono">x-inbound-secret</code>
              </div>
              <div className="flex items-center gap-1.5 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2">
                <code className="flex-1 truncate font-mono text-xs text-[var(--ink-primary)]">
                  {showSecret ? secret || 'Non généré' : '••••••••••••••••••••••••'}
                </code>
                <SmartTooltip content={showSecret ? 'Masquer le secret' : 'Afficher le secret'}>
                  <button
                    type="button"
                    onClick={() => setShowSecret((s) => !s)}
                    className="rounded-[5px] p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]"
                    aria-label="Afficher ou masquer le secret"
                  >
                    {showSecret ? <EyeOff className="h-3.5 w-3.5" strokeWidth={1.5} /> : <Eye className="h-3.5 w-3.5" strokeWidth={1.5} />}
                  </button>
                </SmartTooltip>
                <CopyButton value={secret} tooltip="Copier le secret" iconOnly />
                <SmartTooltip content="Régénérer un nouveau secret">
                  <button
                    type="button"
                    disabled={regenerating}
                    onClick={handleRegenerateSecret}
                    aria-label="Régénérer le secret"
                    className="inline-flex items-center gap-1 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <RefreshCw className={`h-3 w-3 ${regenerating ? 'animate-spin' : ''}`} strokeWidth={1.5} />
                    Régénérer
                  </button>
                </SmartTooltip>
              </div>
            </div>

            {/* Block B: Webhook sortant / Callback */}
            <div className="flex flex-col justify-between space-y-3 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)]">
                  <span>Webhook sortant / Callback</span>
                  <SmartTooltip
                    content="URL appelée lorsqu’un dossier change de statut (facture payée, réponse détectée)."
                    clickToToggle
                  >
                    <button type="button" aria-label="Détails webhook sortant" className="text-[var(--ink-muted)] hover:text-[var(--brand-accent-text)]">
                      <Info className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </button>
                  </SmartTooltip>
                </div>
                <input
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder="https://hook.eu1.make.com/…"
                  className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--ink-primary)]"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveWebhook}
                  className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                >
                  Enregistrer &amp; activer
                </button>
              </div>
            </div>
          </div>

          {planTier !== 'PRO' && (
            <div className="flex items-center gap-2 rounded-[5px] border border-[#D97706]/30 bg-[#FDF6E9] px-3.5 py-2 text-xs font-medium text-[#8A5300]">
              <ShieldAlert className="h-4 w-4 shrink-0 text-[#8A5300]" strokeWidth={1.5} />
              Les webhooks automatisés Make / Zapier sont réservés au plan Pro.
            </div>
          )}
        </div>
      </section>

      {/* Palier 3 : Connecteurs à venir */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
          3. Connecteurs directs &amp; boîte mail à venir
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {/* Mail & SPF/DKIM/DMARC card */}
          <div className="flex flex-col justify-between rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-[var(--ink-primary)]">
                  <Inbox className="h-4 w-4 shrink-0 text-[var(--brand-accent-text)]" strokeWidth={1.5} />
                  Expédition pro
                </h3>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-[5px] bg-[#ECF6F1] px-2 py-0.5 text-xs font-semibold text-[#1F5E42]">
                  SMTP / DNS
                </span>
              </div>
              <p className="mt-2 text-xs text-[var(--ink-secondary)]">
                SMTP &amp; domaine authentifié actifs.
              </p>
            </div>
            <Link
              href="/settings"
              className="mt-4 inline-flex w-full items-center justify-center rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
            >
              Configurer
            </Link>
          </div>

          {partners.map((p) => (
            <div
              key={p.id}
              className="flex flex-col justify-between rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[var(--ink-primary)]">{p.display_name}</h3>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-[5px] bg-[#FDF6E9] px-2 py-0.5 text-xs font-semibold text-[#8A5300]">
                    <Clock className="h-3 w-3 text-[#8A5300]" strokeWidth={1.5} /> Bientôt
                  </span>
                </div>
                <p className="mt-2 text-xs text-[var(--ink-secondary)]">
                  Connecteur API en préparation. En attendant : PDF IA, BCC ou CSV.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleRequestPartner(p.provider, p.display_name)}
                className="mt-4 w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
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
