'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Copy, Check, Mail, Sparkles, FileSpreadsheet, Webhook, Clock, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import type { IntegrationRow } from '@/lib/types';

export function IntegrationsClient({
  initialIntegrations,
  isDemo = false,
}: {
  initialIntegrations: IntegrationRow[];
  isDemo?: boolean;
}) {
  const [integrations, setIntegrations] = useState(initialIntegrations);
  const [copied, setCopied] = useState(false);

  const inbound = integrations.find((i) => i.provider === 'INBOUND_EMAIL');
  const webhook = integrations.find((i) => i.provider === 'WEBHOOK');
  const [webhookUrl, setWebhookUrl] = useState(
    (webhook?.config_json as { target_url?: string } | undefined)?.target_url ?? ''
  );

  const partners = integrations.filter((i) =>
    ['TIIME', 'PENNYLANE', 'QUICKBOOKS', 'STRIPE'].includes(i.provider)
  );

  const handleCopyAlias = async () => {
    if (!inbound?.inbound_alias_email) return;
    await navigator.clipboard.writeText(inbound.inbound_alias_email);
    setCopied(true);
    toast.success('Adresse BCC copiée !');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveWebhook = async () => {
    if (isDemo) {
      setIntegrations((prev) =>
        prev.map((i) => (i.provider === 'WEBHOOK' ? { ...i, status: 'ACTIVE' } : i))
      );
      toast.success('Webhook activé (Mode Essai) !');
      return;
    }
    const res = await fetch('/api/integrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: 'WEBHOOK',
        display_name: 'Webhook entrant (Make / Zapier)',
        status: 'ACTIVE',
        config_json: { target_url: webhookUrl },
      }),
    });
    if (res.ok) {
      const json = await res.json();
      setIntegrations((prev) =>
        prev.map((i) => (i.provider === 'WEBHOOK' ? json.integration : i))
      );
      toast.success('Webhook activé !');
    } else {
      toast.error('Erreur lors de l’activation du webhook.');
    }
  };

  const handleRequestPartner = async (provider: IntegrationRow['provider'], displayName: string) => {
    if (isDemo) {
      toast.success(`Demande enregistrée pour ${displayName} (Mode Essai).`);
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
        <h1 className="text-2xl font-bold text-text-primary">Intégrations &amp; Sources</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Alimentez Avelonn Recover automatiquement depuis vos outils actuels sans migration comptable.
        </p>
      </div>

      {/* Palier 1 : Actifs dès MVP */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold tracking-wider text-text-secondary uppercase">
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
                onClick={handleCopyAlias}
                className="rounded-lg bg-white p-1.5 text-text-primary shadow-xs hover:bg-avelonn-violet-soft"
                aria-label="Copier adresse BCC"
              >
                {copied ? <Check className="h-4 w-4 text-status-paid" /> : <Copy className="h-4 w-4" />}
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
                Importez vos exports CSV et mémorisez le mapping de colonnes de votre logiciel.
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

      {/* Palier 2 : Webhook entrant */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold tracking-wider text-text-secondary uppercase">
          2. Automatisation Make / Zapier
        </h2>
        <div className="rounded-3xl border border-border-subtle bg-surface-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-status-info-bg text-status-info">
                <Webhook className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-text-primary">Webhook entrant (Make / Zapier)</h3>
                <p className="text-xs text-text-secondary">
                  Endpoint : <code className="font-mono">/api/webhooks/inbound-email</code> (en-tête{' '}
                  <code className="font-mono">x-inbound-secret</code>)
                </p>
              </div>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                webhook?.status === 'ACTIVE'
                  ? 'bg-status-paid-bg text-status-paid'
                  : 'bg-status-draft-bg text-status-draft'
              }`}
            >
              {webhook?.status === 'ACTIVE' ? 'Actif' : 'Inactif'}
            </span>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <input
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="URL de callback Make / Zapier (optionnelle)"
              className="flex-1 rounded-xl border border-border-subtle bg-surface-frame px-3.5 py-2 text-xs"
            />
            <button
              type="button"
              onClick={handleSaveWebhook}
              className="rounded-full bg-avelonn-ink px-5 py-2 text-xs font-semibold text-white hover:bg-avelonn-violet"
            >
              Enregistrer &amp; activer
            </button>
          </div>
        </div>
      </section>

      {/* Palier 3 : Partenaires à venir */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold tracking-wider text-text-secondary uppercase">
          3. Connecteurs directs à venir
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {partners.map((p) => (
            <div
              key={p.id}
              className="flex flex-col justify-between rounded-3xl border border-border-subtle bg-surface-card p-5"
            >
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-text-primary">{p.display_name}</h3>
                  <span className="inline-flex items-center gap-1 rounded-full bg-avelonn-amber-soft px-2.5 py-0.5 text-xs font-semibold text-status-warn">
                    <Clock className="h-3 w-3" /> Bientôt
                  </span>
                </div>
                <p className="mt-2 text-xs text-text-secondary">
                  Synchronisation API directe en cours de partenariat. En attendant, utilisez le transfert BCC ou l’import PDF IA.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleRequestPartner(p.provider, p.display_name)}
                className="mt-4 w-full rounded-full border border-border-subtle px-4 py-2 text-xs font-semibold text-text-primary hover:bg-avelonn-violet-soft"
              >
                Demander la connexion
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
