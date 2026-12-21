'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Save, CreditCard, Loader2, Power } from 'lucide-react';
import { toast } from 'sonner';
import type { CountryCode, WorkspaceRow } from '@/lib/types';

export function SettingsClient({ initialWorkspace }: { initialWorkspace: WorkspaceRow }) {
  const router = useRouter();
  const [ws, setWs] = useState(initialWorkspace);
  const [saving, setSaving] = useState(false);
  const [billingLoading, setBillingLoading] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company_name: ws.company_name,
          sender_name: ws.sender_name || null,
          country_code: ws.country_code,
          default_locale: ws.default_locale,
          reporting_currency: ws.reporting_currency,
          reply_to_email: ws.reply_to_email,
          bcc_owner_email: ws.bcc_owner_email || null,
          signature_text: ws.signature_text || null,
          payment_instructions: ws.payment_instructions || null,
          legal_late_notice_fr: ws.legal_late_notice_fr || null,
          legal_late_notice_en: ws.legal_late_notice_en || null,
          reminder_timezone: ws.reminder_timezone,
          reminder_weekdays_only: ws.reminder_weekdays_only,
          reminders_global_enabled: ws.reminders_global_enabled,
        }),
      });
      if (!res.ok) {
        toast.error('Impossible de sauvegarder les paramètres.');
        return;
      }
      toast.success('Paramètres enregistrés !');
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleStripeCheckout = async (plan: 'SOLO' | 'PRO') => {
    setBillingLoading(true);
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan }),
      });
      const json = await res.json();
      if (res.ok && json.url) {
        window.location.href = json.url;
      } else {
        toast.error('Stripe n’est pas encore configuré dans les variables d’environnement.');
      }
    } finally {
      setBillingLoading(false);
    }
  };

  const handleStripePortal = async () => {
    setBillingLoading(true);
    try {
      const res = await fetch('/api/billing/portal', { method: 'POST' });
      const json = await res.json();
      if (res.ok && json.url) {
        window.location.href = json.url;
      } else {
        toast.error('Aucun abonnement Stripe actif ou clé manquante.');
      }
    } finally {
      setBillingLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-text-primary">Paramètres &amp; Facturation</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Identité d’envoi, coordonnées de paiement, mentions légales et interrupteur global.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Global switch */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-border-subtle bg-surface-card p-5">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                ws.reminders_global_enabled
                  ? 'bg-status-paid-bg text-status-paid'
                  : 'bg-status-draft-bg text-status-draft'
              }`}
            >
              <Power className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-text-primary">Interrupteur global des relances</div>
              <div className="text-xs text-text-secondary">
                Couper pour mettre immédiatement en pause tous les envois automatiques et crons.
              </div>
            </div>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-border-subtle bg-surface-frame px-4 py-2 text-xs font-bold">
            <input
              type="checkbox"
              checked={ws.reminders_global_enabled}
              onChange={(e) => setWs({ ...ws, reminders_global_enabled: e.target.checked })}
              className="h-4 w-4 accent-avelonn-violet"
            />
            {ws.reminders_global_enabled ? 'Relances auto : ON' : 'Relances auto : OFF'}
          </label>
        </div>

        {/* Identity & Emails */}
        <div className="rounded-3xl border border-border-subtle bg-surface-card p-6 space-y-4">
          <h2 className="text-base font-bold text-text-primary">Identité &amp; Expédition</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Entreprise *</label>
              <input
                required
                value={ws.company_name}
                onChange={(e) => setWs({ ...ws, company_name: e.target.value })}
                className="w-full rounded-xl border border-border-subtle bg-surface-frame px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Nom d’expéditeur</label>
              <input
                value={ws.sender_name ?? ''}
                onChange={(e) => setWs({ ...ws, sender_name: e.target.value })}
                className="w-full rounded-xl border border-border-subtle bg-surface-frame px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Reply-To *</label>
              <input
                type="email"
                required
                value={ws.reply_to_email}
                onChange={(e) => setWs({ ...ws, reply_to_email: e.target.value })}
                className="w-full rounded-xl border border-border-subtle bg-surface-frame px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">
                Copie cachée propriétaire (BCC)
              </label>
              <input
                type="email"
                value={ws.bcc_owner_email ?? ''}
                onChange={(e) => setWs({ ...ws, bcc_owner_email: e.target.value })}
                placeholder="archives@entreprise.fr"
                className="w-full rounded-xl border border-border-subtle bg-surface-frame px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Pays / Mentions</label>
              <select
                value={ws.country_code}
                onChange={(e) => setWs({ ...ws, country_code: e.target.value as CountryCode })}
                className="w-full rounded-xl border border-border-subtle bg-surface-frame px-3 py-2 text-sm"
              >
                <option value="FR">France (FR)</option>
                <option value="EU">Union Européenne (EU)</option>
                <option value="US">États-Unis (US)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Fuseau horaire</label>
              <select
                value={ws.reminder_timezone}
                onChange={(e) => setWs({ ...ws, reminder_timezone: e.target.value })}
                className="w-full rounded-xl border border-border-subtle bg-surface-frame px-3 py-2 text-sm"
              >
                <option value="Europe/Paris">Europe/Paris</option>
                <option value="Europe/London">Europe/London</option>
                <option value="America/New_York">America/New_York</option>
                <option value="America/Los_Angeles">America/Los_Angeles</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-text-primary">
            <input
              type="checkbox"
              checked={ws.reminder_weekdays_only}
              onChange={(e) => setWs({ ...ws, reminder_weekdays_only: e.target.checked })}
              className="accent-avelonn-violet"
            />
            Envoyer uniquement les jours ouvrés (lundi – vendredi)
          </label>
        </div>

        {/* Payment instructions & Legal notices */}
        <div className="rounded-3xl border border-border-subtle bg-surface-card p-6 space-y-4">
          <h2 className="text-base font-bold text-text-primary">Paiement, Signature &amp; Mentions</h2>
          <div>
            <label className="mb-1 block text-xs font-semibold text-text-secondary">
              Instructions de paiement (IBAN / BIC, ACH / Wire, lien Stripe)
            </label>
            <textarea
              rows={3}
              value={ws.payment_instructions ?? ''}
              onChange={(e) => setWs({ ...ws, payment_instructions: e.target.value })}
              placeholder="IBAN : FR76 ... · BIC : ..."
              className="w-full rounded-xl border border-border-subtle bg-surface-frame p-3 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-text-secondary">Signature email</label>
            <textarea
              rows={3}
              value={ws.signature_text ?? ''}
              onChange={(e) => setWs({ ...ws, signature_text: e.target.value })}
              placeholder="Bien cordialement,&#10;Camille — Atelier Horizon"
              className="w-full rounded-xl border border-border-subtle bg-surface-frame p-3 text-xs"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">
                Mention retard FR / UE
              </label>
              <textarea
                rows={3}
                value={ws.legal_late_notice_fr ?? ''}
                onChange={(e) => setWs({ ...ws, legal_late_notice_fr: e.target.value })}
                className="w-full rounded-xl border border-border-subtle bg-surface-frame p-3 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">
                Mention retard EN / US
              </label>
              <textarea
                rows={3}
                value={ws.legal_late_notice_en ?? ''}
                onChange={(e) => setWs({ ...ws, legal_late_notice_en: e.target.value })}
                className="w-full rounded-xl border border-border-subtle bg-surface-frame p-3 text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-full bg-avelonn-ink px-6 py-2.5 text-sm font-semibold text-white hover:bg-avelonn-violet disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Enregistrer les réglages
            </button>
          </div>
        </div>
      </form>

      {/* Stripe Subscription */}
      <div className="rounded-3xl border border-border-subtle bg-surface-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-avelonn-violet-soft text-avelonn-violet">
              <CreditCard className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-text-primary">
                Abonnement actuel : <span className="text-avelonn-violet">{ws.plan_tier}</span>
              </h2>
              <p className="text-xs text-text-secondary">
                Statut Stripe : {ws.stripe_subscription_status ?? 'Essai gratuit'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={billingLoading}
              onClick={() => handleStripeCheckout('SOLO')}
              className="rounded-full border border-border-subtle px-4 py-2 text-xs font-semibold text-text-primary hover:bg-surface-hover"
            >
              Passer à Solo (29 €/mois)
            </button>
            <button
              type="button"
              disabled={billingLoading}
              onClick={() => handleStripeCheckout('PRO')}
              className="rounded-full bg-avelonn-violet px-4 py-2 text-xs font-semibold text-white hover:bg-avelonn-violet-deep"
            >
              Passer à Pro (79 €/mois)
            </button>
            {ws.stripe_customer_id && (
              <button
                type="button"
                disabled={billingLoading}
                onClick={handleStripePortal}
                className="rounded-full bg-avelonn-ink px-4 py-2 text-xs font-semibold text-white"
              >
                Portail client Stripe
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
