'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, ChevronDown, ChevronUp, Circle, Sparkles, X } from 'lucide-react';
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
      label: 'Compléter l’identité légale & l’IBAN / BIC',
      href: '/settings',
      cta: 'Compléter',
    },
    {
      id: 'email_channel',
      done: hasCustomEmailOrVerifiedReplyTo,
      label: 'Choisir le mode d’envoi email (Avelonn / SMTP / Domaine)',
      href: '/settings',
      cta: 'Configurer',
    },
    {
      id: 'first_doc',
      done: hasAnyDocument,
      label: 'Importer un 1er PDF (IA Vision), CSV ou créer un devis / pense-bête RDV',
      href: '/import',
      cta: 'Importer',
    },
    {
      id: 'first_send',
      done: hasSentReminder,
      label: 'Valider et envoyer une 1re relance',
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
    <div className="rounded-3xl border border-border-subtle bg-surface-card p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-avelonn-violet-soft text-avelonn-violet">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-text-primary">
                Bien démarrer avec Avelonn Recover
              </h2>
              <span className="rounded-full bg-surface-frame px-2.5 py-0.5 font-mono text-[11px] font-bold text-avelonn-violet">
                {completedCount} / {steps.length} étapes
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-48 overflow-hidden rounded-full bg-surface-frame">
              <div
                className="h-full rounded-full bg-avelonn-violet transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? 'Déplier' : 'Replier'}
            className="rounded-lg border border-border-subtle p-1.5 text-text-secondary hover:bg-surface-frame"
          >
            {collapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Masquer la checklist"
            className="rounded-lg border border-border-subtle p-1.5 text-text-secondary hover:bg-surface-frame"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {steps.map((step) => (
            <Link
              key={step.id}
              href={step.href}
              className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs transition ${
                step.done
                  ? 'border-status-paid/25 bg-status-paid-bg/40 text-status-paid'
                  : 'border-border-subtle bg-surface-frame/50 text-text-primary hover:border-avelonn-violet/40 hover:bg-white'
              }`}
            >
              <span className="flex items-center gap-2 font-medium">
                {step.done ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-status-paid" />
                ) : (
                  <Circle className="h-4 w-4 shrink-0 text-text-secondary" />
                )}
                <span className={step.done ? 'line-through opacity-80' : ''}>{step.label}</span>
              </span>
              {!step.done && (
                <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-avelonn-violet">
                  {step.cta}
                  <ArrowRight className="h-3 w-3" />
                </span>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
