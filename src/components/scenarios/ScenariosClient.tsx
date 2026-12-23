'use client';

import { useMemo, useState } from 'react';
import { Send, Save, Loader2, Eye, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { formatPlaybookLabel } from '@/lib/i18n';
import { renderReminderEmail } from '@/lib/recover/templates';
import { SendTransparencyBanner } from '@/components/email/SendTransparencyBanner';
import { HelpTip } from '@/components/ui/HelpTip';
import type {
  EmailConnectionPublicRow,
  PlaybookRow,
  ReminderRuleRow,
  WorkspaceRow,
} from '@/lib/types';
import type { DashboardReceivable } from '@/components/dashboard/DashboardClient';
import type { DocType } from '@/lib/recover/default-templates';

const DYNAMIC_VARS = [
  '{{salutation}}',
  '{{prenom}}',
  '{{nom_entreprise}}',
  '{{numero_doc}}',
  '{{montant_du}}',
  '{{echeance}}',
  '{{jours_retard}}',
  '{{derniere_note}}',
  '{{bloc_paiement}}',
  '{{mentions_retard}}',
  '{{signature}}',
];

interface ScenariosClientProps {
  workspace: WorkspaceRow;
  todayISO: string;
  playbooks: PlaybookRow[];
  initialRules: ReminderRuleRow[];
  sampleReceivables: DashboardReceivable[];
  emailConnections?: EmailConnectionPublicRow[];
  isDemo?: boolean;
}

export function ScenariosClient({
  workspace,
  todayISO,
  playbooks,
  initialRules,
  sampleReceivables,
  emailConnections = [],
  isDemo = false,
}: ScenariosClientProps) {
  const [rules, setRules] = useState<ReminderRuleRow[]>(initialRules);
  const [selectedPlaybookId, setSelectedPlaybookId] = useState<string>(playbooks[0]?.id ?? '');
  const [editLocale, setEditLocale] = useState<'fr' | 'en'>('fr');
  const [previewRecId, setPreviewRecId] = useState<string>(sampleReceivables[0]?.id ?? '');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const playbookRules = useMemo(
    () =>
      rules
        .filter((r) => r.playbook_id === selectedPlaybookId)
        .sort((a, b) => a.sort_order - b.sort_order),
    [rules, selectedPlaybookId]
  );

  const [selectedRuleId, setSelectedRuleId] = useState<string>(
    () => initialRules.find((r) => r.playbook_id === playbooks[0]?.id)?.id ?? initialRules[0]?.id ?? ''
  );

  const activeRule = useMemo(
    () => playbookRules.find((r) => r.id === selectedRuleId) ?? playbookRules[0] ?? null,
    [playbookRules, selectedRuleId]
  );

  const updateRuleLocal = (patch: Partial<ReminderRuleRow>) => {
    if (!activeRule) return;
    setRules((prev) => prev.map((r) => (r.id === activeRule.id ? { ...r, ...patch } : r)));
  };

  const appendVar = (token: string) => {
    if (!activeRule) return;
    if (editLocale === 'fr') {
      updateRuleLocal({ body_fr: `${activeRule.body_fr}\n${token}` });
    } else {
      updateRuleLocal({ body_en: `${activeRule.body_en}\n${token}` });
    }
  };

  const previewResult = useMemo(() => {
    if (!activeRule) return null;
    const sample = sampleReceivables.find((r) => r.id === previewRecId);
    return renderReminderEmail({
      locale: editLocale,
      docType: activeRule.doc_type as DocType,
      formatMode: activeRule.format_mode,
      subjectTemplate: editLocale === 'fr' ? activeRule.subject_fr : activeRule.subject_en,
      bodyTemplate: editLocale === 'fr' ? activeRule.body_fr : activeRule.body_en,
      fallbackGreetingFr: activeRule.fallback_greeting_fr,
      fallbackGreetingEn: activeRule.fallback_greeting_en,
      includePaymentInstructions: activeRule.include_payment_instructions,
      includeLateNotice: activeRule.include_late_notice,
      includeUnsubscribeLink: activeRule.include_unsubscribe_link,
      contactFirstName: sample?.contact?.first_name ?? 'Camille',
      contactCompanyName: sample?.contact?.display_name ?? 'Studio Lumière',
      docNumber: sample?.doc_number ?? 'FA-2026-0042',
      balanceDueCents: sample ? Math.max(100, sample.balance_due_cents) : 148000,
      currency: sample?.currency ?? workspace.reporting_currency,
      dueDateISO: sample?.due_date ?? todayISO,
      todayISO,
      contextNote: sample?.context_note ?? 'Validation de la maquette en visio.',
      bankAccountHolder: workspace.bank_account_holder,
      bankIban: workspace.bank_iban,
      bankBic: workspace.bank_bic,
      paymentInstructions: workspace.payment_instructions,
      lateNoticeFr: workspace.legal_late_notice_fr,
      lateNoticeEn: workspace.legal_late_notice_en,
      signatureText: workspace.signature_text,
      unsubscribeUrl: activeRule.include_unsubscribe_link ? 'https://avelonn-recover.vercel.app/unsubscribe?t=demo' : null,
    });
  }, [activeRule, editLocale, previewRecId, sampleReceivables, todayISO, workspace]);

  const handleSave = async () => {
    if (!activeRule) return;
    if (isDemo) {
      toast.success('Scénario sauvegardé — Action simulée en mode Démo.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/scenarios', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: activeRule.id,
          name: activeRule.name,
          offset_days: Number(activeRule.offset_days),
          format_mode: activeRule.format_mode,
          email_connection_id: activeRule.email_connection_id || null,
          sender_name_override: activeRule.sender_name_override || null,
          reply_to_override: activeRule.reply_to_override || null,
          cc_emails: activeRule.cc_emails,
          bcc_emails: activeRule.bcc_emails,
          include_payment_instructions: activeRule.include_payment_instructions,
          include_late_notice: activeRule.include_late_notice,
          include_unsubscribe_link: activeRule.include_unsubscribe_link,
          fallback_greeting_fr: activeRule.fallback_greeting_fr,
          fallback_greeting_en: activeRule.fallback_greeting_en,
          subject_fr: activeRule.subject_fr,
          body_fr: activeRule.body_fr,
          subject_en: activeRule.subject_en,
          body_en: activeRule.body_en,
          is_active: activeRule.is_active,
        }),
      });
      if (!res.ok) {
        toast.error('Erreur lors de la sauvegarde du scénario.');
        return;
      }
      toast.success('Scénario enregistré\u00A0!');
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    if (!activeRule) return;
    if (isDemo) {
      toast.success(
        `Aperçu de mail test prêt pour ${workspace.reply_to_email} — Action simulée en mode Démo.`
      );
      return;
    }
    setTesting(true);
    try {
      const res = await fetch('/api/scenarios/test-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ruleId: activeRule.id,
          locale: editLocale,
          receivableId: previewRecId || undefined,
          emailConnectionId: activeRule.email_connection_id || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Échec de l’envoi test.');
        return;
      }
      toast.success(`Mail test envoyé à ${json.sentTo}\u00A0!`);
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">Scénarios &amp; templates</h1>
          <HelpTip
            title="Personnalisation & variables"
            description="Adaptez vos messages FR/EN par Playbook, choisissez la boîte d’envoi et vérifiez le rendu exact sur un dossier réel avant d’envoyer un email test."
            guideHref="/aide"
          />
        </div>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          Modèles FR/EN par flux
        </p>
      </div>

      {/* Playbook pills */}
      <div className="flex flex-wrap gap-2">
        {playbooks.map((pb) => {
          const active = pb.id === selectedPlaybookId;
          return (
            <button
              key={pb.id}
              type="button"
              onClick={() => {
                setSelectedPlaybookId(pb.id);
                const first = rules.find((r) => r.playbook_id === pb.id);
                if (first) setSelectedRuleId(first.id);
              }}
              className={`rounded-[5px] px-3.5 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[var(--ink-primary)] text-white'
                  : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {formatPlaybookLabel(pb.playbook_type, 'fr')}
            </button>
          );
        })}
      </div>

      {/* Step selector */}
      <div className="flex flex-wrap gap-2">
        {playbookRules.map((rule) => (
          <button
            key={rule.id}
            type="button"
            onClick={() => setSelectedRuleId(rule.id)}
            className={`rounded-[5px] border px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeRule?.id === rule.id
                ? 'border-[var(--brand-accent)] bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            {rule.name}
          </button>
        ))}
      </div>

      {activeRule && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Editor */}
          <div className="space-y-4 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-0.5">
                {(['fr', 'en'] as const).map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => setEditLocale(loc)}
                    className={`rounded-[4px] px-3 py-1 text-xs font-bold transition-colors ${
                      editLocale === loc ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)]' : 'text-[var(--ink-secondary)]'
                    }`}
                  >
                    {loc.toUpperCase()}
                  </button>
                ))}
              </div>
              <select
                value={activeRule.format_mode}
                onChange={(e) => updateRuleLocal({ format_mode: e.target.value as 'PLAIN' | 'STYLED' })}
                className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)]"
              >
                <option value="PLAIN">Texte sobre (recommandé)</option>
                <option value="STYLED">Carte stylée</option>
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                  Nom d’expéditeur (optionnel)
                </label>
                <input
                  value={activeRule.sender_name_override ?? ''}
                  onChange={(e) => updateRuleLocal({ sender_name_override: e.target.value || null })}
                  placeholder={workspace.sender_name || workspace.company_name}
                  className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--ink-primary)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                  Reply-To (optionnel)
                </label>
                <input
                  type="email"
                  value={activeRule.reply_to_override ?? ''}
                  onChange={(e) => updateRuleLocal({ reply_to_override: e.target.value || null })}
                  placeholder={workspace.reply_to_email}
                  className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--ink-primary)]"
                />
              </div>
              <div>
                <label
                  title="Séparez plusieurs adresses par des virgules."
                  className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]"
                >
                  CC
                </label>
                <input
                  value={activeRule.cc_emails.join(', ')}
                  onChange={(e) =>
                    updateRuleLocal({
                      cc_emails: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  placeholder="compta@… (virgules)"
                  className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--ink-primary)]"
                />
              </div>
              <div>
                <label
                  title="Séparez plusieurs adresses par des virgules."
                  className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]"
                >
                  BCC
                </label>
                <input
                  value={activeRule.bcc_emails.join(', ')}
                  onChange={(e) =>
                    updateRuleLocal({
                      bcc_emails: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  placeholder="archive@… (virgules)"
                  className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--ink-primary)]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)]">
                <Mail className="h-3.5 w-3.5 text-[var(--brand-accent-text)]" strokeWidth={1.5} />
                Envoyer depuis :
              </label>
              <select
                value={activeRule.email_connection_id ?? ''}
                onChange={(e) =>
                  updateRuleLocal({ email_connection_id: e.target.value || null })
                }
                className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--ink-primary)]"
              >
                <option value="">Boîte du playbook ou boîte par défaut</option>
                {emailConnections
                  .filter((c) => c.channel_type !== 'PLATFORM' && c.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label ? `${c.label} (${c.sender_email})` : c.sender_email}
                    </option>
                  ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-4 text-xs text-[var(--ink-primary)]">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={activeRule.include_payment_instructions}
                  onChange={(e) => updateRuleLocal({ include_payment_instructions: e.target.checked })}
                  className="accent-[var(--brand-accent)]"
                />
                IBAN / Paiement
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={activeRule.include_late_notice}
                  onChange={(e) => updateRuleLocal({ include_late_notice: e.target.checked })}
                  className="accent-[var(--brand-accent)]"
                />
                Mentions retard FR/UE/US
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={activeRule.include_unsubscribe_link}
                  onChange={(e) => updateRuleLocal({ include_unsubscribe_link: e.target.checked })}
                  className="accent-[var(--brand-accent)]"
                />
                Lien désinscription
              </label>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Salutation si prénom absent ({editLocale.toUpperCase()})
              </label>
              <input
                value={editLocale === 'fr' ? activeRule.fallback_greeting_fr : activeRule.fallback_greeting_en}
                onChange={(e) =>
                  updateRuleLocal(
                    editLocale === 'fr'
                      ? { fallback_greeting_fr: e.target.value }
                      : { fallback_greeting_en: e.target.value }
                  )
                }
                className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--ink-primary)]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Objet ({editLocale.toUpperCase()})
              </label>
              <input
                value={editLocale === 'fr' ? activeRule.subject_fr : activeRule.subject_en}
                onChange={(e) =>
                  updateRuleLocal(
                    editLocale === 'fr' ? { subject_fr: e.target.value } : { subject_en: e.target.value }
                  )
                }
                className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)]"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-semibold text-[var(--ink-secondary)]">
                  Corps du message ({editLocale.toUpperCase()})
                </label>
              </div>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {DYNAMIC_VARS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => appendVar(v)}
                    className="rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-xs text-[var(--brand-accent-text)] hover:bg-[var(--brand-accent-soft)]"
                  >
                    {v}
                  </button>
                ))}
              </div>
              <textarea
                rows={10}
                value={editLocale === 'fr' ? activeRule.body_fr : activeRule.body_en}
                onChange={(e) =>
                  updateRuleLocal(
                    editLocale === 'fr' ? { body_fr: e.target.value } : { body_en: e.target.value }
                  )
                }
                className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-sm leading-relaxed text-[var(--ink-primary)]"
              />
            </div>

            <div className="flex flex-wrap justify-between gap-3 pt-2">
              <button
                type="button"
                disabled={testing}
                onClick={handleSendTest}
                className="inline-flex items-center gap-2 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
              >
                {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" strokeWidth={1.5} />}
                M’envoyer un mail test
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="inline-flex items-center gap-2 rounded-[5px] bg-[var(--brand-accent)] px-4 py-2 text-xs font-semibold text-[var(--brand-accent-ink)] transition-colors hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" strokeWidth={1.5} />}
                Enregistrer
              </button>
            </div>
          </div>

          {/* Live Preview */}
          <div className="space-y-4 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink-primary)]">
                <Eye className="h-4 w-4 text-[var(--brand-accent-text)]" strokeWidth={1.5} />
                Aperçu en direct
              </div>
              {sampleReceivables.length > 0 && (
                <select
                  value={previewRecId}
                  onChange={(e) => setPreviewRecId(e.target.value)}
                  className="max-w-[180px] rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs text-[var(--ink-primary)]"
                >
                  {sampleReceivables.map((rec) => (
                    <option key={rec.id} value={rec.id}>
                      {rec.doc_number} — {rec.contact?.display_name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {previewResult?.ok ? (
              <div className="space-y-3">
                <SendTransparencyBanner
                  workspace={workspace}
                  connections={emailConnections}
                  selectedConnectionId={
                    activeRule.email_connection_id ??
                    playbooks.find((p) => p.id === selectedPlaybookId)?.email_connection_id ??
                    null
                  }
                  onChangeConnectionId={(connId) =>
                    updateRuleLocal({ email_connection_id: connId })
                  }
                  toEmail={
                    sampleReceivables.find((r) => r.id === previewRecId)?.contact?.email_primary ??
                    'client@exemple.fr'
                  }
                  ccEmails={activeRule.cc_emails}
                  bccEmails={activeRule.bcc_emails}
                  senderNameOverride={activeRule.sender_name_override}
                  replyToOverride={activeRule.reply_to_override}
                  isDemoMode={isDemo}
                  compact
                />
                <div className="space-y-3 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
                  <div className="border-b border-[var(--border-hairline)] pb-2 text-xs">
                    <span className="font-semibold text-[var(--ink-secondary)]">Objet : </span>
                    <span className="font-bold text-[var(--ink-primary)]">{previewResult.subject}</span>
                  </div>
                  <div className="whitespace-pre-line text-xs leading-relaxed text-[var(--ink-primary)]">
                    {previewResult.text}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-[5px] bg-[#FDF6E9] p-4 text-xs text-[#8A5300]">
                Aperçu indisponible ({previewResult?.reason ?? 'erreur'}).
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
