'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, ChevronDown, ChevronUp, Circle, Sparkles, X } from 'lucide-react';
import { SmartTooltip } from '@/components/ui/SmartTooltip';
import type { WorkspaceRow } from '@/lib/types';

interface OnboardingChecklistProps {
  workspace: WorkspaceRow;
  hasCustomEmailOrVerifiedReplyTo: boolean;
  hasAnyDocument: boolean;
  hasSentReminder: boolean;
  isDemoMode?: boolean;
}

export function OnboardingChecklist({
  workspace,
  hasCustomEmailOrVerifiedReplyTo,
  hasAnyDocument,
  hasSentReminder,
  isDemoMode = false,
}: OnboardingChecklistProps) {
  const [dismissed, setDismissed] = useState(
    Boolean(workspace.onboarding_checklist_dismissed)
  );
  const [collapsed, setCollapsed] = useState(isDemoMode);

  if (dismissed) return null;

  const hasLegalAndIban = Boolean(
    workspace.siren_siret?.trim() && workspace.bank_iban?.trim()
  );

  const steps = [
    {
      id: 'legal_iban',
      done: hasLegalAndIban,
      label: 'Identité légale & IBAN / BIC',
      href: '/settings',
      cta: 'Compléter',
    },
    {
      id: 'email_channel',
      done: hasCustomEmailOrVerifiedReplyTo,
      label: 'Boîte mail d’expédition',
      href: '/settings',
      cta: 'Configurer',
    },
    {
      id: 'first_doc',
      done: hasAnyDocument,
      label: '1er PDF, CSV ou devis',
      href: '/import',
      cta: 'Importer',
    },
    {
      id: 'first_send',
      done: hasSentReminder,
      label: 'Valider une 1re relance',
      href: '/dashboard',
      cta: 'Voir la file',
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;
  const pct = Math.round((completedCount / steps.length) * 100);

  const handleDismiss = async () => {
    setDismissed(true);
    if (isDemoMode) return;
    try {
      await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ onboarding_checklist_dismissed: true }),
      });
    } catch {
      // Non-blocking dismiss
    }
  };

  return (
    <div className="rounded-[6px] border border-[#E4E2DC] bg-[#FFFFFF] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-[5px] bg-[#EDF3F8] text-[#1E4D7B]">
            <Sparkles className="h-4 w-4" strokeWidth={1.5} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-[#0B1320]">
                Bien démarrer
              </h2>
              <span className="rounded-[4px] border border-[#E4E2DC] bg-[#F7F6F2] px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[#1E4D7B]">
                {completedCount} / {steps.length}
              </span>
            </div>
            <div className="mt-1.5 h-[2px] w-48 overflow-hidden rounded bg-[#F1F0EC]">
              <div
                className="h-full bg-[#1E4D7B] transition-all duration-200 ease-out"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <SmartTooltip content={collapsed ? 'Déplier la checklist' : 'Replier la checklist'}>
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-label={collapsed ? 'Déplier' : 'Replier'}
              className="rounded-[5px] border border-[#E4E2DC] p-1.5 text-[#526071] hover:bg-[#F1F0EC]"
            >
              {collapsed ? (
                <ChevronDown className="h-4 w-4" strokeWidth={1.5} />
              ) : (
                <ChevronUp className="h-4 w-4" strokeWidth={1.5} />
              )}
            </button>
          </SmartTooltip>
          <SmartTooltip content="Masquer">
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Masquer la checklist"
              className="rounded-[5px] border border-[#E4E2DC] p-1.5 text-[#526071] hover:bg-[#F1F0EC]"
            >
              <X className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </SmartTooltip>
        </div>
      </div>

      {!collapsed && (
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {steps.map((step) => (
            <Link
              key={step.id}
              href={step.href}
              className={`flex items-center justify-between gap-2 rounded-[5px] border px-3 py-2 text-xs transition-colors ${
                step.done
                  ? 'border-[#1F7A54]/25 bg-[#ECF6F1] text-[#1F5E42]'
                  : 'border-[#E4E2DC] bg-[#F7F6F2]/60 text-[#0B1320] hover:bg-[#FFFFFF]'
              }`}
            >
              <span className="flex items-center gap-2 font-medium">
                {step.done ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1F7A54]" strokeWidth={1.5} />
                ) : (
                  <Circle className="h-4 w-4 shrink-0 text-[#7B8794]" strokeWidth={1.5} />
                )}
                <span className={step.done ? 'line-through opacity-80' : ''}>{step.label}</span>
              </span>
              {!step.done && (
                <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#1E4D7B]">
                  {step.cta}
                  <ArrowRight className="h-3 w-3" strokeWidth={1.5} />
                </span>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
