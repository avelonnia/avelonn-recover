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
    <div className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-[5px] bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]">
            <Sparkles className="h-4 w-4" strokeWidth={1.5} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-[var(--ink-primary)]">
                Bien démarrer
              </h2>
              <span className="rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-[var(--brand-accent-text)]">
                {completedCount} / {steps.length}
              </span>
            </div>
            <div className="mt-1.5 h-[2px] w-48 overflow-hidden rounded bg-[var(--bg-sidebar)]">
              <div
                className="h-full bg-[var(--brand-accent)] transition-all duration-200 ease-out"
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
              className="rounded-[5px] border border-[var(--border-hairline)] p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]"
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
              className="rounded-[5px] border border-[var(--border-hairline)] p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]"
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
                  ? 'border-[#1F7A54]/30 bg-[#ECF6F1] text-[#1F5E42]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)]/60 text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <span className="flex items-center gap-2 font-medium">
                {step.done ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1F5E42]" strokeWidth={1.5} />
                ) : (
                  <Circle className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" strokeWidth={1.5} />
                )}
                <span className={step.done ? 'line-through opacity-80' : ''}>{step.label}</span>
              </span>
              {!step.done && (
                <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[var(--brand-accent-text)]">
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
