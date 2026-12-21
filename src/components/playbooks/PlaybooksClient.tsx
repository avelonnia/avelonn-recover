'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Save, Loader2, Sparkles, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { HelpTip } from '@/components/ui/HelpTip';
import { formatPlaybookLabel } from '@/lib/i18n';
import { PLAN_LIMITS, type PlanTier } from '@/lib/plans';
import { DEFAULT_CADENCE_BY_PLAYBOOK } from '@/lib/recover/default-templates';
import type { AutomationMode, PlaybookRow } from '@/lib/types';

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
  planTier = 'TRIAL',
  isDemo = false,
}: {
  initialPlaybooks: PlaybookRow[];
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

  const updateLocal = (id: string, patch: Partial<PlaybookRow>) => {
    setPlaybooks((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const handleSave = async (pb: PlaybookRow) => {
    const parsedCadence = parseCadenceInput(cadenceInputs[pb.id] ?? '');
    if (!parsedCadence) {
      toast.error('Cadence invalide : indiquez des jours séparés par des virgules (ex. -3, 0, 7, 15, 30).');
      return;
    }
    if (isDemo) {
      updateLocal(pb.id, { cadence_days: parsedCadence });
      toast.success(
        `Playbook « ${formatPlaybookLabel(pb.playbook_type, 'fr')} » mis à jour — Action simulée en mode Démo : passez à Solo / Pro pour l’activer sur vos vrais clients.`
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
        }),
      });
      if (!res.ok) {
        toast.error('Impossible de sauvegarder ce Playbook.');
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
            <h1 className="text-2xl font-bold text-text-primary">Playbooks de suivi</h1>
            <HelpTip
              title="Modes & Cadence des Playbooks"
              description="En Co-pilote, chaque relance passe par « À approuver aujourd’hui » avant envoi. Ajustez les jours de relance (ex. -3, 0, 7, 15, 30) et respectez le plafond quotidien de votre offre."
              guideHref="/aide"
            />
          </div>
          <p className="mt-1 text-sm text-text-secondary">
            Réglez la cadence, le mode d’approbation et les garde-fous pour chacun des 5 flux.
          </p>
        </div>

        <div
          className={`flex items-center gap-2 rounded-2xl border px-4 py-2.5 text-xs font-semibold ${
            totalActiveCap > planLimit.dailySendCapTotal
              ? 'border-avelonn-amber bg-avelonn-amber-soft text-status-warn'
              : 'border-border-subtle bg-surface-card text-text-primary'
          }`}
        >
          {totalActiveCap > planLimit.dailySendCapTotal && <AlertTriangle className="h-4 w-4" />}
          <span>
            Cumul actif :{' '}
            <span className="font-mono tabular-nums">
              {totalActiveCap} / {planLimit.dailySendCapTotal}
            </span>{' '}
            envois/j ({planLimit.name})
          </span>
        </div>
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

          return (
            <div
              key={pb.id}
              className="flex flex-col justify-between rounded-3xl border border-border-subtle bg-surface-card p-6"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-text-primary">
                      {formatPlaybookLabel(pb.playbook_type, 'fr')}
                    </h2>
                    <p className="mt-0.5 text-xs text-text-secondary">
                      {pb.playbook_type === 'INVOICE_RECOVERY'
                        ? 'Rappels avant échéance et relances graduées sur factures ouvertes.'
                        : pb.playbook_type === 'QUOTE_FOLLOWUP'
                        ? 'Relances cordiales pour convertir vos propositions en attente.'
                        : pb.playbook_type === 'OUTBOUND_LEAD'
                        ? 'Suivi léger des prospects sans spam avec lien de désinscription.'
                        : pb.playbook_type === 'CALL_FOLLOWUP'
                        ? 'Récapitulatif à J+1 et relances douces après un rendez-vous.'
                        : 'Prise de nouvelles à 3 et 6 mois auprès d’anciens clients.'}
                    </p>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={pb.is_enabled}
                      onChange={(e) => updateLocal(pb.id, { is_enabled: e.target.checked })}
                      className="h-4 w-4 accent-avelonn-violet"
                    />
                    <span className="text-xs font-semibold text-text-primary">
                      {pb.is_enabled ? 'Actif' : 'Inactif'}
                    </span>
                  </label>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-text-secondary">Mode</label>
                    <select
                      value={pb.automation_mode}
                      onChange={(e) =>
                        updateLocal(pb.id, { automation_mode: e.target.value as AutomationMode })
                      }
                      className="w-full rounded-xl border border-border-subtle bg-surface-frame px-2.5 py-2 text-xs font-semibold"
                    >
                      <option value="MANUAL">Manuel</option>
                      <option value="COPILOT">Co-pilote</option>
                      <option value="AUTO">Automatique</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-text-secondary">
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
                      className="w-full rounded-xl border border-border-subtle bg-surface-frame px-2.5 py-2 font-mono text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-text-secondary">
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
                      className="w-full rounded-xl border border-border-subtle bg-surface-frame px-2.5 py-2 font-mono text-xs tabular-nums"
                    />
                  </div>
                </div>

                {/* Editable Cadence */}
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <label className="font-semibold text-text-secondary">
                      Cadence des relances (jours par rapport à l’échéance / au contact)
                    </label>
                    <span className="font-mono text-[11px] font-semibold text-avelonn-violet">
                      {formatCadenceLabel(currentCadence)}
                    </span>
                  </div>
                  <input
                    value={cadenceInputs[pb.id] ?? ''}
                    onChange={(e) =>
                      setCadenceInputs((prev) => ({ ...prev, [pb.id]: e.target.value }))
                    }
                    placeholder="-3, 0, 7, 15, 30"
                    className="w-full rounded-xl border border-border-subtle bg-surface-frame px-3 py-2 font-mono text-xs"
                  />
                </div>

                {!planLimit.autoModeEnabled && pb.automation_mode === 'AUTO' && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-avelonn-violet/30 bg-avelonn-violet-soft/60 px-3 py-2 text-xs text-avelonn-violet-deep">
                    <span className="inline-flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      L’envoi automatique est débloqué avec Solo ({PLAN_LIMITS.SOLO.monthlyHtEur}&nbsp;€&nbsp;HT/mois).
                    </span>
                    <Link href="/checkout?plan=SOLO" className="shrink-0 font-bold underline">
                      Passer à Solo
                    </Link>
                  </div>
                )}

                <div className="space-y-2 pt-1 text-xs">
                  <label className="flex items-center gap-2 text-text-primary">
                    <input
                      type="checkbox"
                      checked={pb.escalate_to_manual_task}
                      onChange={(e) =>
                        updateLocal(pb.id, { escalate_to_manual_task: e.target.checked })
                      }
                      className="h-4 w-4 accent-avelonn-violet"
                    />
                    Escalader vers tâche d’appel après {pb.max_attempts} tentatives
                  </label>

                  {!isInvoice && (
                    <label className="flex items-center gap-2 text-text-primary">
                      <input
                        type="checkbox"
                        checked={pb.require_unsubscribe_footer}
                        onChange={(e) =>
                          updateLocal(pb.id, { require_unsubscribe_footer: e.target.checked })
                        }
                        className="h-4 w-4 accent-avelonn-violet"
                      />
                      {isMarketing
                        ? 'Inclure le lien de désinscription (recommandé pour prospection / réactivation)'
                        : 'Inclure un lien de désinscription en pied de mail'}
                    </label>
                  )}
                </div>
              </div>

              <div className="mt-5 flex justify-end border-t border-border-subtle pt-4">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleSave(pb)}
                  className="inline-flex items-center gap-2 rounded-full bg-avelonn-ink px-4 py-2 text-xs font-semibold text-white hover:bg-avelonn-violet disabled:opacity-60"
                >
                  {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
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
