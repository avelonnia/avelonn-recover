'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Save, Loader2, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { PLAYBOOK_LABELS } from '@/lib/i18n';
import type { AutomationMode, PlaybookRow } from '@/lib/types';

export function PlaybooksClient({
  initialPlaybooks,
  planTier = 'TRIAL',
  isDemo = false,
}: {
  initialPlaybooks: PlaybookRow[];
  planTier?: 'TRIAL' | 'SOLO' | 'PRO';
  isDemo?: boolean;
}) {
  const [playbooks, setPlaybooks] = useState<PlaybookRow[]>(initialPlaybooks);
  const [savingId, setSavingId] = useState<string | null>(null);

  const updateLocal = (id: string, patch: Partial<PlaybookRow>) => {
    setPlaybooks((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const handleSave = async (pb: PlaybookRow) => {
    if (isDemo) {
      toast.success(`Playbook « ${pb.name} » mis à jour (Mode Essai).`);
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
          escalate_to_manual_task: pb.escalate_to_manual_task,
          require_unsubscribe_footer: pb.require_unsubscribe_footer,
        }),
      });
      if (!res.ok) {
        toast.error('Impossible de sauvegarder ce Playbook.');
        return;
      }
      toast.success(`Playbook « ${pb.name} » enregistré.`);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-text-primary">Playbooks de suivi</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Réglez la cadence, le mode d’approbation et les garde-fous pour chacun des 5 flux.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {playbooks.map((pb) => {
          const info = PLAYBOOK_LABELS[pb.playbook_type];
          const isSaving = savingId === pb.id;
          return (
            <div
              key={pb.id}
              className="flex flex-col justify-between rounded-3xl border border-border-subtle bg-surface-card p-6"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-text-primary">{info?.fr ?? pb.name}</h2>
                    <p className="mt-0.5 text-xs text-text-secondary">{info?.descriptionFr}</p>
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
                      <option value="MANUAL">MANUAL</option>
                      <option value="COPILOT">COPILOT</option>
                      <option value="AUTO">AUTO</option>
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

                {planTier === 'TRIAL' && pb.automation_mode === 'AUTO' && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-avelonn-violet/30 bg-avelonn-violet-soft/60 px-3 py-2 text-xs text-avelonn-violet-deep">
                    <span className="inline-flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      L’envoi 100 % automatique est inclus dès Solo (29 €/mois).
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
                  <label className="flex items-center gap-2 text-text-primary">
                    <input
                      type="checkbox"
                      checked={pb.require_unsubscribe_footer}
                      onChange={(e) =>
                        updateLocal(pb.id, { require_unsubscribe_footer: e.target.checked })
                      }
                      className="h-4 w-4 accent-avelonn-violet"
                    />
                    Ajouter un lien de désinscription (prospection / réactivation)
                  </label>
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
