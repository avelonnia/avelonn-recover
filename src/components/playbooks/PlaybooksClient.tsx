'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Save, Loader2, Sparkles, AlertTriangle, Mail, Info } from 'lucide-react';
import { toast } from 'sonner';
import { HelpTip } from '@/components/ui/HelpTip';
import { SmartTooltip } from '@/components/ui/SmartTooltip';
import { AUTOMATION_MODE_DETAILS, formatPlaybookLabel } from '@/lib/i18n';
import { PLAN_LIMITS, type PlanTier } from '@/lib/plans';
import { DEFAULT_CADENCE_BY_PLAYBOOK } from '@/lib/recover/default-templates';
import type { AutomationMode, EmailConnectionPublicRow, PlaybookRow } from '@/lib/types';

function formatCadenceLabel(days: number[]): string {
  return days.map((d) => (d === 0 ? 'J0' : d > 0 ? `J+${d}` : `J${d}`)).join(', ');
}

function parseCadenceInput(raw: string): number[] | null {
  const nums = raw
    .split(',')
    .map((s) => s.trim().replace(/^J/i, ''))
    .filter(Boolean)
    .map(Number)
    .filter((n) => Number.isInteger(n) && n >= -60 && n <= 365);
  return nums.length > 0 ? [...new Set(nums)].sort((a, b) => a - b) : null;
}

export function PlaybooksClient({
  initialPlaybooks,
  emailConnections = [],
  hasValidFallbackSender = true,
  planTier = 'TRIAL',
  isDemo = false,
}: {
  initialPlaybooks: PlaybookRow[];
  emailConnections?: EmailConnectionPublicRow[];
  hasValidFallbackSender?: boolean;
  planTier?: PlanTier;
  isDemo?: boolean;
}) {
  const [playbooks, setPlaybooks] = useState<PlaybookRow[]>(initialPlaybooks);
  const [cadenceInputs, setCadenceInputs] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      initialPlaybooks.map((pb) => [
        pb.id,
        (pb.cadence_days?.length ? pb.cadence_days : DEFAULT_CADENCE_BY_PLAYBOOK[pb.playbook_type]).join(', '),
      ])
    )
  );
  const [savingId, setSavingId] = useState<string | null>(null);

  const planLimit = PLAN_LIMITS[planTier] ?? PLAN_LIMITS.TRIAL;
  const totalActiveCap = playbooks
    .filter((p) => p.is_enabled)
    .reduce((sum, p) => sum + Number(p.daily_send_cap || 0), 0);

  const hasVerifiedMailbox = emailConnections.some(
    (c) => c.channel_type !== 'PLATFORM' && c.status === 'CONNECTED'
  );
  const canEnableAuto = hasVerifiedMailbox || hasValidFallbackSender;
  const selectableMailboxes = emailConnections.filter((c) => c.channel_type !== 'PLATFORM' && c.id);

  const updateLocal = (id: string, patch: Partial<PlaybookRow>) => {
    setPlaybooks((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const handleSave = async (pb: PlaybookRow) => {
    const parsedCadence = parseCadenceInput(cadenceInputs[pb.id] ?? '');
    if (!parsedCadence) {
      toast.error('Cadence invalide : indiquez des jours séparés par des virgules (ex. -3, 0, 7, 15, 30).');
      return;
    }

    if (pb.automation_mode === 'AUTO' && !canEnableAuto) {
      toast.error(
        'Configurez et testez d’abord une boîte mail d’envoi dans Paramètres avant d’activer le mode Automatique.'
      );
      return;
    }

    if (isDemo) {
      updateLocal(pb.id, { cadence_days: parsedCadence });
      toast.success(
        `Playbook « ${formatPlaybookLabel(pb.playbook_type, 'fr')} » mis à jour — Action simulée en mode Démo.`
      );
      return;
    }

    setSavingId(pb.id);
    try {
      const res = await fetch('/api/playbooks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: pb.id,
          is_enabled: pb.is_enabled,
          automation_mode: pb.automation_mode,
          daily_send_cap: Number(pb.daily_send_cap),
          max_attempts: Number(pb.max_attempts),
          cadence_days: parsedCadence,
          escalate_to_manual_task: pb.escalate_to_manual_task,
          require_unsubscribe_footer: pb.require_unsubscribe_footer,
          email_connection_id: pb.email_connection_id ?? null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message || 'Impossible de sauvegarder ce Playbook.');
        return;
      }
      updateLocal(pb.id, { cadence_days: parsedCadence });
      toast.success(`Playbook « ${formatPlaybookLabel(pb.playbook_type, 'fr')} » enregistré.`);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">Playbooks de suivi</h1>
            <HelpTip
              title="Les 3 modes d’envoi"
              description="Manuel : vous validez et envoyez vous-même (via votre boîte liée ou votre messagerie externe). Co-pilote : préparé à la bonne date, part à votre clic. Automatique : envoi planifié aux jours ouvrés."
              guideHref="/aide"
            />
          </div>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Cadence, mode et boîte
          </p>
        </div>

        <div
          className={`flex items-center gap-2 rounded-[6px] border px-4 py-2 text-xs font-semibold ${
            totalActiveCap > planLimit.dailySendCapTotal
              ? 'border-[#D97706]/30 bg-[#FDF6E9] text-[#8A5300]'
              : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)]'
          }`}
        >
          {totalActiveCap > planLimit.dailySendCapTotal && (
            <AlertTriangle className="h-4 w-4 text-[#8A5300]" strokeWidth={1.5} />
          )}
          <span>
            Cumul actif :{' '}
            <span className="font-mono tabular-nums">
              {totalActiveCap} / {planLimit.dailySendCapTotal}
            </span>{' '}
            envois/j ({planLimit.name})
          </span>
        </div>
      </div>

      {/* Explicit 3-Mode Quick Help Banner */}
      <div className="grid gap-3 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 md:grid-cols-3">
        {(['MANUAL', 'COPILOT', 'AUTO'] as AutomationMode[]).map((mode) => (
          <div key={mode} className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs">
            <div className="font-bold text-[var(--ink-primary)]">{AUTOMATION_MODE_DETAILS[mode].label}</div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
              {AUTOMATION_MODE_DETAILS[mode].description}
            </p>
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {playbooks.map((pb) => {
          const isSaving = savingId === pb.id;
          const isInvoice = pb.playbook_type === 'INVOICE_RECOVERY';
          const isMarketing =
            pb.playbook_type === 'OUTBOUND_LEAD' ||
            pb.playbook_type === 'CLIENT_REACTIVATION' ||
            pb.playbook_type === 'CALL_FOLLOWUP';
          const currentCadence =
            parseCadenceInput(cadenceInputs[pb.id] ?? '') ??
            pb.cadence_days ??
            DEFAULT_CADENCE_BY_PLAYBOOK[pb.playbook_type];

          const shortDescription =
            pb.playbook_type === 'INVOICE_RECOVERY'
              ? 'Rappels avant échéance et impayés.'
              : pb.playbook_type === 'QUOTE_FOLLOWUP'
              ? 'Relances cordiales sur devis ouverts.'
              : pb.playbook_type === 'OUTBOUND_LEAD'
              ? 'Suivi léger des prospects.'
              : pb.playbook_type === 'CALL_FOLLOWUP'
              ? 'Récapitulatif et relances post-RDV.'
              : 'Prise de nouvelles à 3–6 mois.';

          return (
            <div
              key={pb.id}
              className="flex flex-col justify-between rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-[var(--ink-primary)]">
                      {formatPlaybookLabel(pb.playbook_type, 'fr')}
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">{shortDescription}</p>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={pb.is_enabled}
                      onChange={(e) => updateLocal(pb.id, { is_enabled: e.target.checked })}
                      className="h-4 w-4 accent-[var(--brand-accent)]"
                    />
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-[5px] px-2 py-0.5 text-xs font-semibold ${
                        pb.is_enabled ? 'bg-[#ECF6F1] text-[#1F5E42]' : 'bg-[#F2F4F7] text-[var(--ink-secondary)]'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          pb.is_enabled ? 'bg-[#1F7A54]' : 'bg-[#64748B]'
                        }`}
                      />
                      {pb.is_enabled ? 'Actif' : 'Inactif'}
                    </span>
                  </label>
                </div>

                {/* Mode + Cap + Max attempts */}
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                      Mode d’envoi
                    </label>
                    <select
                      value={pb.automation_mode}
                      onChange={(e) => {
                        const nextMode = e.target.value as AutomationMode;
                        if (nextMode === 'AUTO' && !canEnableAuto) {
                          toast.error(
                            'Reliez et testez d’abord une boîte mail dans Paramètres avant d’activer le mode Automatique.'
                          );
                          return;
                        }
                        updateLocal(pb.id, { automation_mode: nextMode });
                      }}
                      className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)]"
                    >
                      <option value="MANUAL">{AUTOMATION_MODE_DETAILS.MANUAL.label}</option>
                      <option value="COPILOT">{AUTOMATION_MODE_DETAILS.COPILOT.label}</option>
                      <option value="AUTO">{AUTOMATION_MODE_DETAILS.AUTO.label}</option>
                    </select>
                    <p className="mt-1 flex items-start gap-1.5 text-xs text-[var(--ink-muted)]">
                      <Info className="mt-0.5 h-3 w-3 shrink-0" strokeWidth={1.5} />
                      {AUTOMATION_MODE_DETAILS[pb.automation_mode]?.description}
                    </p>
                  </div>

                  {/* Progressive disclosure: advanced settings */}
                  <details className="sm:col-span-3 group/adv rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5">
                    <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-semibold text-[var(--ink-primary)]">
                      <span>Réglages avancés (boîte, cadence, caps)</span>
                      <span className="font-mono text-xs text-[var(--ink-muted)]">
                        {pb.daily_send_cap}/j · {pb.max_attempts} max
                      </span>
                    </summary>
                    <div className="mt-3 grid gap-3 border-t border-[var(--border-hairline)] pt-3 sm:grid-cols-3">
                      <div className="sm:col-span-3">
                        <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)]">
                          <Mail className="h-3.5 w-3.5 text-[var(--brand-accent-text)]" strokeWidth={1.5} />
                          Envoyer depuis :
                        </label>
                        <select
                          value={pb.email_connection_id ?? ''}
                          onChange={(e) =>
                            updateLocal(pb.id, { email_connection_id: e.target.value || null })
                          }
                          className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--ink-primary)]"
                        >
                          <option value="">Boîte par défaut de l’espace</option>
                          {selectableMailboxes.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label ? `${m.label} (${m.sender_email})` : m.sender_email}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                          Cap / jour
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={500}
                          value={pb.daily_send_cap}
                          onChange={(e) =>
                            updateLocal(pb.id, { daily_send_cap: Math.max(1, Number(e.target.value)) })
                          }
                          className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-2 font-mono text-xs tabular-nums text-[var(--ink-primary)]"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                          Tentatives max
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={12}
                          value={pb.max_attempts}
                          onChange={(e) =>
                            updateLocal(pb.id, { max_attempts: Math.max(1, Number(e.target.value)) })
                          }
                          className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-2 font-mono text-xs tabular-nums text-[var(--ink-primary)]"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <SmartTooltip
                            content="Jours décalés par rapport à la date d’échéance ou au dernier contact (ex. -3, 0, 7, 15, 30)."
                            clickToToggle
                          >
                            <label className="inline-flex cursor-help items-center gap-1 font-semibold text-[var(--ink-secondary)]">
                              <span>Cadence (jours)</span>
                              <Info className="h-3 w-3 text-[var(--ink-muted)]" strokeWidth={1.5} />
                            </label>
                          </SmartTooltip>
                          <span className="font-mono text-xs font-semibold tabular-nums text-[var(--brand-accent-text)]">
                            {formatCadenceLabel(currentCadence)}
                          </span>
                        </div>
                        <input
                          value={cadenceInputs[pb.id] ?? ''}
                          onChange={(e) =>
                            setCadenceInputs((prev) => ({ ...prev, [pb.id]: e.target.value }))
                          }
                          placeholder="-3, 0, 7, 15, 30"
                          className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-xs text-[var(--ink-primary)]"
                        />
                      </div>

                      <div className="sm:col-span-3 flex flex-wrap gap-x-6 gap-y-2 pt-1 text-xs">
                        <SmartTooltip
                          content={`Crée une tâche d’appel téléphonique dans votre Tableau de bord après ${pb.max_attempts} tentatives sans réponse.`}
                        >
                          <label className="inline-flex cursor-pointer items-center gap-2 text-[var(--ink-primary)]">
                            <input
                              type="checkbox"
                              checked={pb.escalate_to_manual_task}
                              onChange={(e) =>
                                updateLocal(pb.id, { escalate_to_manual_task: e.target.checked })
                              }
                              className="h-4 w-4 accent-[var(--brand-accent)]"
                            />
                            <span>Escalade appel</span>
                          </label>
                        </SmartTooltip>

                        {!isInvoice && (
                          <SmartTooltip
                            content={
                              isMarketing
                                ? 'Recommandé pour la prospection et la réactivation : ajoute un lien de désinscription en pied d’email.'
                                : 'Ajoute un lien discret de désinscription en pied d’email.'
                            }
                          >
                            <label className="inline-flex cursor-pointer items-center gap-2 text-[var(--ink-primary)]">
                              <input
                                type="checkbox"
                                checked={pb.require_unsubscribe_footer}
                                onChange={(e) =>
                                  updateLocal(pb.id, { require_unsubscribe_footer: e.target.checked })
                                }
                                className="h-4 w-4 accent-[var(--brand-accent)]"
                              />
                              <span>Lien désinscription</span>
                            </label>
                          </SmartTooltip>
                        )}
                      </div>
                    </div>
                  </details>
                </div>

                {!planLimit.autoModeEnabled && pb.automation_mode === 'AUTO' && (
                  <div className="flex items-center justify-between gap-2 rounded-[5px] border border-[var(--brand-accent)]/25 bg-[var(--brand-accent-soft)] px-3 py-2 text-xs text-[var(--brand-accent-text)]">
                    <span className="inline-flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
                      Envoi automatique inclus dès Standard ({PLAN_LIMITS.SOLO.monthlyHtEur}&nbsp;€&nbsp;HT/mois).
                    </span>
                    <Link href="/checkout/start?plan=standard" className="shrink-0 font-bold underline">
                      Passer à Standard
                    </Link>
                  </div>
                )}
              </div>

              <div className="mt-5 flex justify-end border-t border-[var(--border-hairline)] pt-4">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleSave(pb)}
                  className="inline-flex items-center gap-2 rounded-[5px] bg-[var(--brand-accent)] px-4 py-2 text-xs font-semibold text-[var(--brand-accent-ink)] transition-colors hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
                >
                  {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" strokeWidth={1.5} />}
                  Enregistrer
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
