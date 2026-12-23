'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, CheckCircle2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { PLAYBOOK_LABELS } from '@/lib/i18n';
import { BrandMark } from '@/components/ui/BrandLogo';
import type { PlaybookType } from '@/lib/recover/default-templates';
import type { AutomationMode, CountryCode, Locale } from '@/lib/types';

interface OnboardingWizardProps {
  defaultEmail: string;
  defaultCompany?: string;
  defaultSiret?: string;
  defaultVat?: string;
  defaultIban?: string;
  defaultBic?: string;
  defaultSignature?: string;
}

const INITIAL_PLAYBOOKS: Array<{
  playbookType: PlaybookType;
  isEnabled: boolean;
  automationMode: AutomationMode;
}> = [
  { playbookType: 'INVOICE_RECOVERY', isEnabled: true, automationMode: 'COPILOT' },
  { playbookType: 'QUOTE_FOLLOWUP', isEnabled: true, automationMode: 'COPILOT' },
  { playbookType: 'OUTBOUND_LEAD', isEnabled: false, automationMode: 'MANUAL' },
  { playbookType: 'CALL_FOLLOWUP', isEnabled: false, automationMode: 'COPILOT' },
  { playbookType: 'CLIENT_REACTIVATION', isEnabled: false, automationMode: 'MANUAL' },
];

export function OnboardingWizard({
  defaultEmail,
  defaultCompany = '',
  defaultSiret = '',
  defaultVat = '',
  defaultIban = '',
  defaultBic = '',
  defaultSignature = '',
}: OnboardingWizardProps) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [companyName, setCompanyName] = useState(defaultCompany);
  const [sirenSiret, setSirenSiret] = useState(defaultSiret);
  const [vatNumber, setVatNumber] = useState(defaultVat);
  const [bankIban, setBankIban] = useState(defaultIban);
  const [bankBic, setBankBic] = useState(defaultBic);
  const [signatureText, setSignatureText] = useState(defaultSignature);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [countryCode, setCountryCode] = useState<CountryCode>('FR');
  const [defaultLocale, setDefaultLocale] = useState<Locale>('fr');
  const [currency, setCurrency] = useState<'EUR' | 'USD' | 'GBP' | 'CHF'>('EUR');
  const [replyToEmail, setReplyToEmail] = useState(defaultEmail);
  const [timezone, setTimezone] = useState('Europe/Paris');
  const [playbooks, setPlaybooks] = useState(INITIAL_PLAYBOOKS);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleBootstrap = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName: companyName.trim(),
          countryCode,
          defaultLocale,
          currency,
          replyToEmail: replyToEmail.trim(),
          timezone,
          sirenSiret: sirenSiret.trim(),
          vatNumber: vatNumber.trim(),
          bankIban: bankIban.trim(),
          bankBic: bankBic.trim(),
          signatureText: signatureText.trim(),
          playbooks,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.message || 'Impossible de finaliser la configuration. Réessayez.');
        return;
      }

      if (logoFile) {
        const fd = new FormData();
        fd.append('file', logoFile);
        fd.append('kind', 'logo');
        await fetch('/api/workspace-assets', {
          method: 'POST',
          body: fd,
        }).catch(() => {});
      }

      toast.success('Votre espace Avelonn Recover est prêt !');
      router.push('/dashboard');
      router.refresh();
    } catch {
      setError('Erreur réseau. Réessayez dans un instant.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] p-4 sm:p-8">
      <div className="mx-auto max-w-3xl rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-[0_10px_35px_rgba(17,16,24,0.05)] sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-5">
          <div className="flex items-center gap-2.5">
            <BrandMark size={32} />
            <span className="font-bold text-[var(--ink-primary)]">Configuration Avelonn Recover</span>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold">
            {[
              { n: 1, label: '1. Entreprise' },
              { n: 2, label: '2. Playbooks' },
              { n: 3, label: '3. Cockpit' },
            ].map((s) => (
              <span
                key={s.n}
                className={`rounded-full px-2.5 py-1 ${
                  step === s.n
                    ? 'bg-[var(--brand-accent)] text-white'
                    : step > s.n
                    ? 'bg-[#ECF6F1] text-[#1F5E42]'
                    : 'bg-[var(--bg-canvas)] text-[var(--ink-muted)]'
                }`}
              >
                {s.label}
              </span>
            ))}
          </div>
        </div>

        {step === 1 && (
          <div className="mt-6 space-y-5">
            <div>
              <h1 className="text-2xl font-bold text-[var(--ink-primary)]">Votre entreprise</h1>
              <p className="mt-1 text-sm text-[var(--ink-secondary)]">
                Ces paramètres servent à personnaliser vos relances et vos mentions légales.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                  Nom de l’entreprise *
                </label>
                <input
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Ex. Atelier Horizon SAS"
                  className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Pays / Cadre légal</label>
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value as CountryCode)}
                  className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
                >
                  <option value="FR">France (FR)</option>
                  <option value="EU">Union Européenne (EU)</option>
                  <option value="US">États-Unis (US)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Devise par défaut</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as 'EUR' | 'USD' | 'GBP' | 'CHF')}
                  className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
                >
                  <option value="EUR">EUR (€)</option>
                  <option value="USD">USD ($)</option>
                  <option value="GBP">GBP (£)</option>
                  <option value="CHF">CHF</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Email Reply-To *</label>
                <input
                  type="email"
                  required
                  value={replyToEmail}
                  onChange={(e) => setReplyToEmail(e.target.value)}
                  className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Fuseau horaire</label>
                <select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
                >
                  <option value="Europe/Paris">Europe/Paris</option>
                  <option value="Europe/London">Europe/London</option>
                  <option value="America/New_York">America/New_York</option>
                  <option value="America/Los_Angeles">America/Los_Angeles</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Langue principale</label>
                <select
                  value={defaultLocale}
                  onChange={(e) => setDefaultLocale(e.target.value as Locale)}
                  className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
                >
                  <option value="fr">Français</option>
                  <option value="en">English</option>
                </select>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">SIRET / SIREN (optionnel)</label>
                <input
                  value={sirenSiret}
                  onChange={(e) => setSirenSiret(e.target.value)}
                  placeholder="Ex. 902 123 456 00018"
                  className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">N° TVA intracommunautaire (optionnel)</label>
                <input
                  value={vatNumber}
                  onChange={(e) => setVatNumber(e.target.value)}
                  placeholder="Ex. FR12345678901"
                  className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">IBAN (virements clients, optionnel)</label>
                <input
                  value={bankIban}
                  onChange={(e) => setBankIban(e.target.value)}
                  placeholder="FR76 ...."
                  className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">BIC (optionnel)</label>
                <input
                  value={bankBic}
                  onChange={(e) => setBankBic(e.target.value)}
                  placeholder="BNPAFRPP"
                  className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Logo entreprise (optionnel, PNG/JPG ≤ 2 Mo)</label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => setLogoFile(e.target.files?.[0] ?? null)}
                  className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--ink-secondary)] file:mr-3 file:rounded file:border-0 file:bg-[var(--brand-accent)]/10 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-[var(--brand-accent)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Signature email (optionnel)</label>
                <input
                  value={signatureText}
                  onChange={(e) => setSignatureText(e.target.value)}
                  placeholder="Ex. Bien cordialement, Camille — Direction"
                  className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={companyName.trim().length < 2 || !replyToEmail.includes('@')}
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-2 rounded-[6px] bg-[var(--brand-accent)] px-6 py-2.5 text-sm font-semibold text-white transition-opacity hover:bg-[var(--brand-accent-hover)] disabled:opacity-50"
              >
                Continuer <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="mt-6 space-y-5">
            <div>
              <h1 className="text-2xl font-bold text-[var(--ink-primary)]">Vos Playbooks actifs</h1>
              <p className="mt-1 text-sm text-[var(--ink-secondary)]">
                En mode Co-pilote, chaque relance attend votre validation en 1 clic avant envoi.
              </p>
            </div>

            <div className="space-y-3">
              {playbooks.map((pb, idx) => {
                const info = PLAYBOOK_LABELS[pb.playbookType];
                return (
                  <div
                    key={pb.playbookType}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4"
                  >
                    <label className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={pb.isEnabled}
                        onChange={(e) => {
                          const next = [...playbooks];
                          next[idx] = { ...pb, isEnabled: e.target.checked };
                          setPlaybooks(next);
                        }}
                        className="mt-1 h-4 w-4 rounded accent-[var(--brand-accent)]"
                      />
                      <div>
                        <div className="text-sm font-bold text-[var(--ink-primary)]">{info.fr}</div>
                        <div className="text-xs text-[var(--ink-secondary)]">{info.descriptionFr}</div>
                      </div>
                    </label>
                    <select
                      value={pb.automationMode}
                      onChange={(e) => {
                        const next = [...playbooks];
                        next[idx] = { ...pb, automationMode: e.target.value as AutomationMode };
                        setPlaybooks(next);
                      }}
                      className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
                    >
                      <option value="MANUAL">Manuel</option>
                      <option value="COPILOT">Co-pilote (recommandé)</option>
                      <option value="AUTO">Automatique</option>
                    </select>
                  </div>
                );
              })}
            </div>

            {error && (
              <p className="rounded-[6px] border border-[#C24136]/30 bg-[#FCEEEA] px-3 py-2 text-xs font-medium text-[#9B2C2C]">
                {error}
              </p>
            )}

            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-2.5 text-sm font-semibold text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                Retour
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleBootstrap}
                className="inline-flex items-center gap-2 rounded-[6px] bg-[var(--brand-accent)] px-6 py-2.5 text-sm font-semibold text-white transition-opacity hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} />}
                Ouvrir mon espace
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
