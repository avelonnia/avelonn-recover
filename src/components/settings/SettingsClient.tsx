'use client';

import { useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Save,
  CreditCard,
  Loader2,
  Power,
  Building2,
  Landmark,
  QrCode,
  Download,
  Trash2,
  ShieldCheck,
  CalendarOff,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { validateBic, validateIbanMod97 } from '@/lib/billing/sepa';
import {
  formatTrialEndDateFR,
  getStripeStatusBadge,
  PLAN_LIMITS,
  TRIAL_DURATION_DAYS,
} from '@/lib/plans';
import { HelpTip } from '@/components/ui/HelpTip';
import { SmartTooltip } from '@/components/ui/SmartTooltip';
import { CopyButton } from '@/components/ui/CopyButton';
import { EmailChannelSection } from '@/components/settings/EmailChannelSection';
import { BrandThemeSection } from '@/components/settings/BrandThemeSection';
import { SecuritySection } from '@/components/settings/SecuritySection';
import { ReauthModal } from '@/components/settings/ReauthModal';
import {
  DEFAULT_BRAND_PRIMARY,
  DEFAULT_BRAND_SECONDARY,
  DEFAULT_BRAND_SURFACE_STYLE,
  clearPublishedBrandTheme,
  getBrandThemeSnapshot,
  parseBrandThemeSnapshot,
  publishBrandTheme,
  subscribeBrandTheme,
  type BrandSurfaceStyle,
} from '@/lib/branding/workspace-theme';
import type { CountryCode, EmailConnectionPublicRow, WorkspaceRow } from '@/lib/types';

export function SettingsClient({
  initialWorkspace,
  initialEmailConnections = [],
  initialEmailConnection,
  enableGmailOAuth = false,
  enableMicrosoftOAuth = false,
  enableEmailOAuth = false,
  userEmail,
  isDemo = false,
}: {
  initialWorkspace: WorkspaceRow;
  initialEmailConnections?: EmailConnectionPublicRow[];
  initialEmailConnection?: EmailConnectionPublicRow;
  enableGmailOAuth?: boolean;
  enableMicrosoftOAuth?: boolean;
  enableEmailOAuth?: boolean;
  userEmail?: string;
  isDemo?: boolean;
}) {
  const router = useRouter();
  const [ws, setWs] = useState(initialWorkspace);
  const liveThemeRaw = useSyncExternalStore(
    subscribeBrandTheme,
    () => getBrandThemeSnapshot(isDemo),
    () => null
  );
  const liveThemeOverride = parseBrandThemeSnapshot(liveThemeRaw);
  const activePrimaryColor =
    liveThemeOverride?.brand_primary_color ?? ws.brand_primary_color ?? DEFAULT_BRAND_PRIMARY;
  const activeSecondaryColor =
    liveThemeOverride?.brand_secondary_color ?? ws.brand_secondary_color ?? DEFAULT_BRAND_SECONDARY;
  const activeSurfaceStyle =
    (liveThemeOverride?.brand_surface_style as BrandSurfaceStyle | undefined) ??
    (ws.brand_surface_style as BrandSurfaceStyle | undefined) ??
    DEFAULT_BRAND_SURFACE_STYLE;
  const [saving, setSaving] = useState(false);
  const [billingLoading, setBillingLoading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reauthAction, setReauthAction] = useState<null | { label: string; retry: () => Promise<void> }>(null);

  const ibanRaw = ws.bank_iban?.trim() ?? '';
  const bicRaw = ws.bank_bic?.trim() ?? '';
  const ibanValid = ibanRaw ? validateIbanMod97(ibanRaw) : false;
  const bicValid = bicRaw ? validateBic(bicRaw) : false;
  const canEnableSepaQr = ibanValid && bicValid;

  const statusBadge = getStripeStatusBadge(
    ws.plan_tier,
    ws.stripe_subscription_status,
    ws.trial_ends_at,
    ws.trial_started_at,
    isDemo
  );

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (ibanRaw && !ibanValid) {
      toast.error('IBAN invalide (vérifiez les chiffres / clé mod 97).');
      return;
    }
    if (bicRaw && !bicValid) {
      toast.error('Code BIC invalide (8 ou 11 caractères alphanumériques).');
      return;
    }
    if (ws.show_sepa_qr_on_pdf && !canEnableSepaQr) {
      toast.error('Renseignez un IBAN et un BIC valides pour activer le QR code SEPA.');
      return;
    }

    if (isDemo) {
      toast.info('Action simulée en mode Démo — passez à Standard / Pro pour l’activer sur vos vrais clients.');
      return;
    }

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
          response_notification_email: ws.response_notification_email || null,
          bcc_owner_email: ws.bcc_owner_email || null,
          signature_text: ws.signature_text || null,
          payment_instructions: ws.payment_instructions || null,
          bank_account_holder: ws.bank_account_holder || null,
          bank_iban: ibanRaw || null,
          bank_bic: bicRaw || null,
          show_sepa_qr_on_pdf: Boolean(ws.show_sepa_qr_on_pdf && canEnableSepaQr),
          legal_form: ws.legal_form || null,
          address_line1: ws.address_line1 || null,
          address_line2: ws.address_line2 || null,
          postal_code: ws.postal_code || null,
          city: ws.city || null,
          siren_siret: ws.siren_siret || null,
          rcs_city: ws.rcs_city || null,
          vat_number: ws.vat_number || null,
          vat_exempt_293b: Boolean(ws.vat_exempt_293b),
          share_capital: ws.share_capital || null,
          legal_late_notice_fr: ws.legal_late_notice_fr || null,
          legal_late_notice_en: ws.legal_late_notice_en || null,
          late_penalty_rate_text: ws.late_penalty_rate_text || null,
          reminder_timezone: ws.reminder_timezone,
          reminder_weekdays_only: ws.reminder_weekdays_only,
          exclude_french_holidays: Boolean(ws.exclude_french_holidays),
          holiday_pause_start: ws.holiday_pause_start || null,
          holiday_pause_end: ws.holiday_pause_end || null,
          reminders_global_enabled: ws.reminders_global_enabled,
          brand_primary_color: ws.brand_primary_color || DEFAULT_BRAND_PRIMARY,
          brand_secondary_color: ws.brand_secondary_color || DEFAULT_BRAND_SECONDARY,
          brand_surface_style: ws.brand_surface_style || DEFAULT_BRAND_SURFACE_STYLE,
        }),
      });
      const json = await res.json();
      if (res.status === 403 && json.error === 'REAUTH_REQUIRED') {
        setReauthAction({
          label: 'Modifier vos coordonnées bancaires (IBAN / BIC)',
          retry: () => handleSave(),
        });
        return;
      }
      if (!res.ok) {
        toast.error(json.error || 'Impossible de sauvegarder les paramètres.');
        return;
      }
      toast.success('Paramètres enregistrés\u00A0!');
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleStripePortal = async () => {
    if (isDemo) {
      toast.info('Le portail client Stripe est disponible sur un abonnement actif.');
      return;
    }
    setBillingLoading(true);
    try {
      const res = await fetch('/api/stripe/portal', { method: 'POST' });
      const json = await res.json();
      if (res.ok && json.url) {
        window.location.href = json.url;
      } else {
        toast.error('Aucun abonnement Stripe actif pour le moment.');
      }
    } finally {
      setBillingLoading(false);
    }
  };

  const handleExportRgpd = () => {
    if (isDemo) {
      const blob = new Blob([JSON.stringify(ws, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'avelonn-recover-demo-export.json';
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Export JSON téléchargé (Mode Démo).');
      return;
    }
    const a = document.createElement('a');
    a.href = '/api/account/export';
    a.download = 'avelonn-recover-export.json';
    a.click();
  };

  const handleDeleteAccount = async () => {
    if (isDemo) {
      await fetch('/api/demo/exit', { method: 'POST' });
      toast.success('Session de démonstration réinitialisée.');
      router.push('/connexion');
      return;
    }
    setDeleting(true);
    try {
      const res = await fetch('/api/account/delete', { method: 'DELETE' });
      const json = res.ok ? null : await res.json().catch(() => null);
      if (res.status === 403 && json?.error === 'REAUTH_REQUIRED') {
        setReauthAction({
          label: 'Supprimer définitivement votre compte',
          retry: () => handleDeleteAccount(),
        });
        return;
      }
      if (!res.ok) {
        toast.error('Suppression impossible pour le moment.');
        return;
      }
      toast.success('Compte et données supprimés définitivement.');
      router.push('/');
      router.refresh();
    } finally {
      setDeleting(false);
    }
  };

  const badgeStyles =
    statusBadge.tone === 'paid'
      ? 'bg-[#ECF6F1] text-[#1F5E42]'
      : statusBadge.tone === 'overdue'
      ? 'bg-[#FCEEEA] text-[#9B2C2C]'
      : statusBadge.tone === 'warn'
      ? 'bg-[#FDF6E9] text-[#8A5300]'
      : 'bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]';

  const inputClass =
    'w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">Paramètres &amp; Facturation</h1>
            <HelpTip
              title="Identité, SEPA & expédition"
              description="Vos informations légales et votre IBAN/BIC servent à générer vos devis/factures PDF et QR codes SEPA. Aucun fonds client ne transite par Avelonn."
              guideHref="/aide"
            />
          </div>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Identité, banque et abonnement
          </p>
        </div>
        {!isDemo && (
          <Link
            href="/onboarding?reconfigure=1"
            className="inline-flex items-center gap-1.5 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
          >
            Assistant de configuration
          </Link>
        )}
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Global switch */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-[5px] ${
                ws.reminders_global_enabled
                  ? 'bg-[#ECF6F1] text-[#1F5E42]'
                  : 'bg-[#F2F4F7] text-[var(--ink-muted)]'
              }`}
            >
              <Power className="h-4 w-4" strokeWidth={1.5} />
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--ink-primary)]">
                <span>Interrupteur global des relances</span>
                <SmartTooltip
                  content="Couper pour suspendre immédiatement tous les envois automatiques et tâches planifiées sans perdre vos dossiers."
                  clickToToggle
                >
                  <button type="button" aria-label="Effet de l’interrupteur global" className="text-[var(--ink-muted)] hover:text-[var(--brand-accent-text)]">
                    <AlertCircle className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                </SmartTooltip>
              </div>
              <div className="text-xs text-[var(--ink-secondary)]">
                Met en pause tous les départs automatiques.
              </div>
            </div>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-semibold text-[var(--ink-primary)]">
            <input
              type="checkbox"
              checked={ws.reminders_global_enabled}
              onChange={(e) => setWs({ ...ws, reminders_global_enabled: e.target.checked })}
              className="h-4 w-4 accent-[var(--brand-accent)]"
            />
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                ws.reminders_global_enabled ? 'animate-pulse-slow bg-[#1F7A54]' : 'bg-[#64748B]'
              }`}
            />
            {ws.reminders_global_enabled ? 'Relances ON' : 'Relances OFF'}
          </label>
        </div>

        {/* Workspace Visual Branding & Company Colors */}
        <BrandThemeSection
          companyName={ws.company_name}
          primaryColor={activePrimaryColor}
          secondaryColor={activeSecondaryColor}
          surfaceStyle={activeSurfaceStyle}
          isDemo={isDemo}
          onChange={(next) => {
            setWs((prev) => ({ ...prev, ...next }));
            publishBrandTheme(next, isDemo);
          }}
          onReset={() => {
            const reset = {
              brand_primary_color: DEFAULT_BRAND_PRIMARY,
              brand_secondary_color: DEFAULT_BRAND_SECONDARY,
              brand_surface_style: DEFAULT_BRAND_SURFACE_STYLE,
            };
            setWs((prev) => ({ ...prev, ...reset }));
            clearPublishedBrandTheme(isDemo);
            toast.success('Couleurs par défaut rétablies.');
          }}
        />

        {/* Identity & Emails */}
        <div className="space-y-4 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
          <h2 className="text-base font-bold text-[var(--ink-primary)]">Expédition &amp; Réponses clients</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Nom commercial / Entreprise *
              </label>
              <input
                required
                value={ws.company_name}
                onChange={(e) => setWs({ ...ws, company_name: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Nom d’expéditeur</label>
              <input
                value={ws.sender_name ?? ''}
                onChange={(e) => setWs({ ...ws, sender_name: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Reply-To technique *
              </label>
              <input
                type="email"
                required
                value={ws.reply_to_email}
                onChange={(e) => setWs({ ...ws, reply_to_email: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <div className="mb-1 flex items-center gap-1.5">
                <label className="block text-xs font-semibold text-[var(--ink-secondary)]">
                  Email de notification des réponses
                </label>
                <SmartTooltip
                  content="Quand un client répond à une relance, vous êtes alerté sur cette adresse et le dossier passe automatiquement en pause."
                  clickToToggle
                >
                  <button type="button" aria-label="Comportement réponse client" className="text-[var(--ink-muted)] hover:text-[var(--brand-accent-text)]">
                    <AlertCircle className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                </SmartTooltip>
              </div>
              <input
                type="email"
                value={ws.response_notification_email ?? ''}
                onChange={(e) => setWs({ ...ws, response_notification_email: e.target.value })}
                placeholder="vous@entreprise.fr"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Copie cachée propriétaire (BCC)
              </label>
              <input
                type="email"
                value={ws.bcc_owner_email ?? ''}
                onChange={(e) => setWs({ ...ws, bcc_owner_email: e.target.value })}
                placeholder="archives@entreprise.fr"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Pays / Mentions</label>
              <select
                value={ws.country_code}
                onChange={(e) => setWs({ ...ws, country_code: e.target.value as CountryCode })}
                className={inputClass}
              >
                <option value="FR">France (FR)</option>
                <option value="EU">Union Européenne (EU)</option>
                <option value="US">États-Unis (US)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Legal Identity for PDF Quotes & Invoices */}
        <div className="space-y-4 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[var(--brand-accent-text)]" strokeWidth={1.5} />
            <h2 className="text-base font-bold text-[var(--ink-primary)]">
              Identité légale (Devis &amp; Factures PDF)
            </h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Forme juridique</label>
              <input
                value={ws.legal_form ?? ''}
                onChange={(e) => setWs({ ...ws, legal_form: e.target.value })}
                placeholder="SAS, EURL, Micro-entreprise…"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">SIREN / SIRET</label>
              <input
                value={ws.siren_siret ?? ''}
                onChange={(e) => setWs({ ...ws, siren_siret: e.target.value })}
                placeholder="892 451 320 00018"
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">RCS / Ville</label>
              <input
                value={ws.rcs_city ?? ''}
                onChange={(e) => setWs({ ...ws, rcs_city: e.target.value })}
                placeholder="Paris"
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Adresse complète</label>
              <input
                value={ws.address_line1 ?? ''}
                onChange={(e) => setWs({ ...ws, address_line1: e.target.value })}
                placeholder="18 rue des Jeûneurs"
                className={inputClass}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Code postal</label>
                <input
                  value={ws.postal_code ?? ''}
                  onChange={(e) => setWs({ ...ws, postal_code: e.target.value })}
                  placeholder="75002"
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Ville</label>
                <input
                  value={ws.city ?? ''}
                  onChange={(e) => setWs({ ...ws, city: e.target.value })}
                  placeholder="Paris"
                  className={inputClass}
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">N° TVA intra</label>
              <input
                value={ws.vat_number ?? ''}
                onChange={(e) => setWs({ ...ws, vat_number: e.target.value })}
                placeholder="FR42892451320"
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Capital social (optionnel)
              </label>
              <input
                value={ws.share_capital ?? ''}
                onChange={(e) => setWs({ ...ws, share_capital: e.target.value })}
                placeholder="10 000 €"
                className={inputClass}
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-primary)]">
                <input
                  type="checkbox"
                  checked={Boolean(ws.vat_exempt_293b)}
                  onChange={(e) => setWs({ ...ws, vat_exempt_293b: e.target.checked })}
                  className="h-4 w-4 accent-[var(--brand-accent)]"
                />
                Franchise en base de TVA (art. 293&nbsp;B du CGI)
              </label>
            </div>
          </div>
        </div>

        {/* Direct Payment Details (NO Avelonn intermediation) */}
        <div className="space-y-4 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
          <div className="flex items-center gap-2">
            <Landmark className="h-4 w-4 text-[var(--brand-accent-text)]" strokeWidth={1.5} />
            <h2 className="text-base font-bold text-[var(--ink-primary)]">
              Coordonnées bancaires directes (0&nbsp;% commission)
            </h2>
            <SmartTooltip
              content="Vos clients vous règlent toujours directement (virement SEPA ou QR code EPC). Aucun fonds ne transite par Avelonn."
              clickToToggle
            >
              <button type="button" aria-label="Information virement direct" className="text-[var(--ink-muted)] hover:text-[var(--brand-accent-text)]">
                <AlertCircle className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            </SmartTooltip>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Titulaire du compte</label>
              <input
                value={ws.bank_account_holder ?? ''}
                onChange={(e) => setWs({ ...ws, bank_account_holder: e.target.value })}
                placeholder={ws.company_name}
                className={inputClass}
              />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between text-xs font-semibold text-[var(--ink-secondary)]">
                <span>IBAN</span>
                {ibanRaw && (
                  <span className={`inline-flex items-center gap-1 ${ibanValid ? 'text-[#1F5E42]' : 'text-[#9B2C2C]'}`}>
                    {ibanValid ? <CheckCircle2 className="h-3 w-3" strokeWidth={1.5} /> : <AlertCircle className="h-3 w-3" strokeWidth={1.5} />}
                    {ibanValid ? 'Valide' : 'Invalide'}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  value={ws.bank_iban ?? ''}
                  onChange={(e) => setWs({ ...ws, bank_iban: e.target.value })}
                  placeholder="FR76 3000 6000 0112 3456 7890 189"
                  className={`${inputClass} font-mono tabular-nums`}
                />
                {ibanRaw && <CopyButton value={ibanRaw} tooltip="Copier l’IBAN" iconOnly />}
              </div>
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between text-xs font-semibold text-[var(--ink-secondary)]">
                <span>BIC</span>
                {bicRaw && (
                  <span className={`inline-flex items-center gap-1 ${bicValid ? 'text-[#1F5E42]' : 'text-[#9B2C2C]'}`}>
                    {bicValid ? <CheckCircle2 className="h-3 w-3" strokeWidth={1.5} /> : <AlertCircle className="h-3 w-3" strokeWidth={1.5} />}
                    {bicValid ? 'Valide' : 'Invalide'}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  value={ws.bank_bic ?? ''}
                  onChange={(e) => setWs({ ...ws, bank_bic: e.target.value })}
                  placeholder="AGRIFRPP"
                  className={`${inputClass} font-mono uppercase`}
                />
                {bicRaw && <CopyButton value={bicRaw} tooltip="Copier le BIC" iconOnly />}
              </div>
            </div>
          </div>

          <label
            className={`flex items-center gap-2.5 rounded-[5px] border p-3 text-xs font-semibold ${
              canEnableSepaQr
                ? 'border-[var(--brand-accent)]/30 bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)]'
            }`}
          >
            <input
              type="checkbox"
              disabled={!canEnableSepaQr}
              checked={Boolean(ws.show_sepa_qr_on_pdf && canEnableSepaQr)}
              onChange={(e) => setWs({ ...ws, show_sepa_qr_on_pdf: e.target.checked })}
              className="h-4 w-4 accent-[var(--brand-accent)]"
            />
            <QrCode className="h-4 w-4 shrink-0" strokeWidth={1.5} />
            <span>
              Afficher le QR code de virement SEPA (EPC-069-12) sur mes factures PDF
              {!canEnableSepaQr && ' (IBAN et BIC valides requis)'}
            </span>
          </label>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
              Autres instructions de paiement (chèque, modalités — optionnel)
            </label>
            <textarea
              rows={2}
              value={ws.payment_instructions ?? ''}
              onChange={(e) => setWs({ ...ws, payment_instructions: e.target.value })}
              placeholder="Ex. Merci d’indiquer le numéro de facture en référence du virement."
              className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
            />
          </div>
        </div>

        {/* Calendar, Holidays & Legal Notices (Progressive Disclosure) */}
        <details className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarOff className="h-4 w-4 text-[var(--brand-accent-text)]" strokeWidth={1.5} />
              <h2 className="text-base font-bold text-[var(--ink-primary)]">Calendrier, Signature &amp; Mentions</h2>
            </div>
            <span className="text-xs font-semibold text-[var(--ink-secondary)]">Afficher / masquer</span>
          </summary>

          <div className="mt-4 space-y-4 border-t border-[var(--border-hairline)] pt-4">

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Fuseau horaire</label>
              <select
                value={ws.reminder_timezone}
                onChange={(e) => setWs({ ...ws, reminder_timezone: e.target.value })}
                className={inputClass}
              >
                <option value="Europe/Paris">Europe/Paris</option>
                <option value="Europe/London">Europe/London</option>
                <option value="America/New_York">America/New_York</option>
                <option value="America/Los_Angeles">America/Los_Angeles</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Pause congés — début</label>
              <input
                type="date"
                value={ws.holiday_pause_start ?? ''}
                onChange={(e) => setWs({ ...ws, holiday_pause_start: e.target.value || null })}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Pause congés — fin</label>
              <input
                type="date"
                value={ws.holiday_pause_end ?? ''}
                onChange={(e) => setWs({ ...ws, holiday_pause_end: e.target.value || null })}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6">
            <label className="flex items-center gap-2 text-xs font-medium text-[var(--ink-primary)]">
              <input
                type="checkbox"
                checked={ws.reminder_weekdays_only}
                onChange={(e) => setWs({ ...ws, reminder_weekdays_only: e.target.checked })}
                className="accent-[var(--brand-accent)]"
              />
              Jours ouvrés uniquement (lun – ven)
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-[var(--ink-primary)]">
              <input
                type="checkbox"
                checked={Boolean(ws.exclude_french_holidays)}
                onChange={(e) => setWs({ ...ws, exclude_french_holidays: e.target.checked })}
                className="accent-[var(--brand-accent)]"
              />
              Exclure les jours fériés (France)
            </label>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Signature email</label>
            <textarea
              rows={2}
              value={ws.signature_text ?? ''}
              onChange={(e) => setWs({ ...ws, signature_text: e.target.value })}
              placeholder="Bien cordialement,&#10;Camille — Atelier Horizon"
              className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs text-[var(--ink-primary)]"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Mention retard FR / UE
              </label>
              <textarea
                rows={2}
                value={ws.legal_late_notice_fr ?? ''}
                onChange={(e) => setWs({ ...ws, legal_late_notice_fr: e.target.value })}
                className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs text-[var(--ink-primary)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Taux de pénalité affiché
              </label>
              <input
                value={ws.late_penalty_rate_text ?? ''}
                onChange={(e) => setWs({ ...ws, late_penalty_rate_text: e.target.value })}
                placeholder="3 fois le taux d’intérêt légal"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
              Mention retard EN / US
            </label>
            <textarea
              rows={2}
              value={ws.legal_late_notice_en ?? ''}
              onChange={(e) => setWs({ ...ws, legal_late_notice_en: e.target.value })}
              className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs text-[var(--ink-primary)]"
            />
          </div>
          </div>
        </details>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-[5px] bg-[var(--brand-accent)] px-5 py-2 text-xs font-semibold text-[var(--brand-accent-ink)] transition-colors hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" strokeWidth={1.5} />}
            Enregistrer les réglages
          </button>
        </div>
      </form>

      {/* Multi-mailbox Sending & Connections */}
      <EmailChannelSection
        workspace={ws}
        initialConnections={initialEmailConnections}
        initialConnection={initialEmailConnection}
        enableGmailOAuth={enableGmailOAuth}
        enableMicrosoftOAuth={enableMicrosoftOAuth}
        enableEmailOAuth={enableEmailOAuth}
        returnTo="/settings"
        isDemo={isDemo}
      />

      {/* Stripe SaaS Subscription */}
      <div className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-[5px] bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]">
              <CreditCard className="h-4 w-4" strokeWidth={1.5} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-[var(--ink-primary)]">
                  {isDemo ? (
                    <>
                      Abonnement :{' '}
                      <span className="text-[#8A5300]">Mode Démo</span>
                    </>
                  ) : (
                    <>
                      Abonnement :{' '}
                      <span className="text-[var(--brand-accent-text)]">{PLAN_LIMITS[ws.plan_tier].name}</span>
                    </>
                  )}
                </h2>
                <span className={`rounded-[5px] px-2 py-0.5 text-xs font-semibold ${badgeStyles}`}>
                  {statusBadge.label}
                </span>
              </div>
              {isDemo ? (
                <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                  Espace de démonstration. Passez à Standard ou Pro pour vos envois réels.
                </p>
              ) : (
                <>
                  <p className="mt-1 tabular-nums text-xs text-[var(--ink-secondary)]">
                    Quota : {PLAN_LIMITS[ws.plan_tier].maxExtractions} extractions IA ·{' '}
                    {PLAN_LIMITS[ws.plan_tier].dailySendCapTotal} envois / jour
                    {ws.plan_tier === 'TRIAL' &&
                      ` · ${PLAN_LIMITS.TRIAL.maxSentEmails} emails max · ${PLAN_LIMITS.TRIAL.maxActiveDocs} dossiers`}
                    .
                  </p>
                  {ws.plan_tier === 'TRIAL' && (
                    <p className="mt-0.5 tabular-nums text-xs font-medium text-[var(--brand-accent-text)]">
                      Essai gratuit {TRIAL_DURATION_DAYS}&nbsp;jours — fin le{' '}
                      {formatTrialEndDateFR(ws.trial_ends_at, ws.trial_started_at)} · 1 seul essai de{' '}
                      {TRIAL_DURATION_DAYS}&nbsp;jours par entreprise.
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <div className="flex flex-wrap gap-2">
              {ws.plan_tier !== 'SOLO' && (
                <Link
                  href="/checkout/start?plan=standard"
                  className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 tabular-nums text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                >
                  Choisir Standard ({PLAN_LIMITS.SOLO.monthlyHtEur}&nbsp;€&nbsp;HT/mois)
                </Link>
              )}
              {ws.plan_tier !== 'PRO' && (
                <Link
                  href="/checkout/start?plan=pro"
                  className="rounded-[5px] bg-[var(--brand-accent)] px-3.5 py-2 tabular-nums text-xs font-semibold text-[var(--brand-accent-ink)] hover:bg-[var(--brand-accent-hover)]"
                >
                  Choisir Pro ({PLAN_LIMITS.PRO.monthlyHtEur}&nbsp;€&nbsp;HT/mois)
                </Link>
              )}
              {ws.stripe_customer_id && (
                <button
                  type="button"
                  disabled={billingLoading}
                  onClick={handleStripePortal}
                  className="rounded-[5px] bg-[var(--brand-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--brand-accent-ink)] hover:bg-[var(--brand-accent-hover)]"
                >
                  Gérer mon abonnement
                </button>
              )}
            </div>
            {(isDemo || ws.plan_tier === 'TRIAL') && (
              <span className="text-xs text-[var(--ink-muted)]">
                Facturé dès aujourd’hui — sans engagement
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Security & 2FA */}
      <SecuritySection
        userEmail={userEmail || ws.reply_to_email}
        requireOtpNewDevice={Boolean(ws.require_otp_new_device)}
        isDemoMode={isDemo}
        onToggleOtpNewDevice={async (nextVal) => {
          setWs((prev) => ({ ...prev, require_otp_new_device: nextVal }));
          if (isDemo) {
            toast.info('Action simulée en mode Démo — passez à Standard / Pro pour l’activer sur vos vrais clients.');
            return;
          }
          const res = await fetch('/api/settings', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ require_otp_new_device: nextVal }),
          });
          if (res.ok) {
            toast.success('Préférence de sécurité enregistrée.');
          } else {
            toast.error('Mise à jour impossible pour le moment.');
          }
        }}
      />

      {/* RGPD */}
      <div className="space-y-4 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#1F5E42]" strokeWidth={1.5} />
          <h2 className="text-base font-bold text-[var(--ink-primary)]">Données RGPD &amp; Compte</h2>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExportRgpd}
            className="inline-flex items-center gap-2 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
            Exporter mes données (RGPD)
          </button>

          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-2 rounded-[5px] border border-[#C24136]/30 bg-[#FCEEEA] px-4 py-2 text-xs font-semibold text-[#9B2C2C] hover:bg-[#FCEEEA]/80"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
              Supprimer mon compte
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteAccount}
                className="rounded-[5px] bg-[#C24136] px-4 py-2 text-xs font-semibold text-[#FFFFFF]"
              >
                {deleting ? 'Suppression…' : 'Confirmer la suppression définitive'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-[5px] border border-[var(--border-hairline)] px-3 py-2 text-xs font-semibold text-[var(--ink-secondary)]"
              >
                Annuler
              </button>
            </div>
          )}
        </div>
      </div>

      <ReauthModal
        open={Boolean(reauthAction)}
        actionLabel={reauthAction?.label ?? ''}
        userEmail={userEmail || ws.reply_to_email}
        onClose={() => setReauthAction(null)}
        onVerified={async () => {
          const action = reauthAction;
          setReauthAction(null);
          if (action) await action.retry();
        }}
      />
    </div>
  );
}
