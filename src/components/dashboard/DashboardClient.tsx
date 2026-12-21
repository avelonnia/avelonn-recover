'use client';

import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CheckCircle2,
  Clock,
  PauseCircle,
  PlayCircle,
  Send,
  Search,
  RotateCcw,
  FileUp,
  Edit3,
  X,
  MessageSquareCheck,
  AlertCircle,
  Loader2,
  EyeOff,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { AnimatedCounter } from '@/components/ui/AnimatedCounter';
import { TrialBanner } from '@/components/billing/TrialBanner';
import { formatMoney, toReportingCents } from '@/lib/billing/money';
import { formatDateISO, diffDaysISO, addDaysISO } from '@/lib/billing/dates';
import { formatCycleBadge, formatDocTypeLabel, formatPlaybookLabel } from '@/lib/i18n';
import { SPRING_TACTILE, modalSurface, cardHoverProps } from '@/lib/motion/presets';
import type {
  ContactRow,
  PlaybookRow,
  ReceivableRow,
  ReminderLogRow,
  WorkspaceRow,
} from '@/lib/types';

export interface DashboardReceivable extends ReceivableRow {
  contact: ContactRow | null;
}

export interface DashboardDraftLog extends ReminderLogRow {
  receivable: DashboardReceivable | null;
}

interface DashboardClientProps {
  workspace: WorkspaceRow;
  isDemo?: boolean;
  todayISO: string;
  playbooks: PlaybookRow[];
  receivables: DashboardReceivable[];
  draftLogs: DashboardDraftLog[];
  problemLogsByReceivable: Record<string, ReminderLogRow>;
}

type TabKey = 'approve' | 'urgent' | 'pending' | 'blocked';

export function DashboardClient({
  workspace,
  isDemo = false,
  todayISO,
  playbooks,
  receivables: initialReceivables,
  draftLogs: initialDraftLogs,
  problemLogsByReceivable,
}: DashboardClientProps) {
  const router = useRouter();
  const locale = workspace.default_locale === 'en' ? 'en' : 'fr';
  const reportingCurrency = workspace.reporting_currency || 'EUR';

  const [receivables, setReceivables] = useState<DashboardReceivable[]>(initialReceivables);
  const [draftLogs, setDraftLogs] = useState<DashboardDraftLog[]>(initialDraftLogs);
  const [activeTab, setActiveTab] = useState<TabKey>(initialDraftLogs.length > 0 ? 'approve' : 'urgent');
  const [searchQuery, setSearchQuery] = useState('');
  const [playbookFilter, setPlaybookFilter] = useState<string>('ALL');
  const [selectedDraftIds, setSelectedDraftIds] = useState<string[]>(() => initialDraftLogs.map((d) => d.id));
  const [expandedDraftIds, setExpandedDraftIds] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [batchSending, setBatchSending] = useState(false);

  // Punctual edit drawer state
  const [editingDraft, setEditingDraft] = useState<DashboardDraftLog | null>(null);
  const [editSubject, setEditSubject] = useState('');
  const [editBody, setEditBody] = useState('');

  // KPI calculations (reporting currency in cents)
  const kpis = useMemo(() => {
    let overdueCents = 0;
    let pipelineCents = 0;
    let recoveredCents = 0;

    for (const r of receivables) {
      const repBalance = toReportingCents(r.balance_due_cents, r.fx_rate_micro);
      const repTotal = toReportingCents(r.total_cents, r.fx_rate_micro);

      if (r.doc_type === 'INVOICE' && r.status === 'OVERDUE') {
        overdueCents += repBalance;
      } else if (
        r.doc_type !== 'INVOICE' &&
        ['PENDING', 'OVERDUE', 'SNOOZED'].includes(r.status)
      ) {
        pipelineCents += repBalance;
      }

      if (r.recovered_by_avelonn && ['PAID', 'WON', 'CONVERTED'].includes(r.status)) {
        recoveredCents += repTotal;
      }
    }
    return { overdueCents, pipelineCents, recoveredCents };
  }, [receivables]);

  const playbookById = useMemo(
    () => new Map(playbooks.map((p) => [p.id, p])),
    [playbooks]
  );

  // Partition items per tab
  const urgentItems = useMemo(
    () => receivables.filter((r) => r.status === 'OVERDUE' || r.status === 'STOPPED_MAX_ATTEMPTS'),
    [receivables]
  );
  const pendingItems = useMemo(
    () => receivables.filter((r) => r.status === 'PENDING' || r.status === 'SNOOZED'),
    [receivables]
  );
  const blockedItems = useMemo(
    () =>
      receivables.filter(
        (r) =>
          r.status === 'DISPUTED' ||
          r.status === 'REPLIED' ||
          Boolean(r.contact?.email_bounced) ||
          Boolean(problemLogsByReceivable[r.id])
      ),
    [receivables, problemLogsByReceivable]
  );

  // Filter logic
  const matchesFilter = useCallback(
    (rec: DashboardReceivable | null) => {
      if (!rec) return false;
      if (playbookFilter !== 'ALL' && rec.playbook_id !== playbookFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${rec.doc_number} ${rec.contact?.display_name ?? ''} ${rec.contact?.email_primary ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    },
    [playbookFilter, searchQuery]
  );

  const filteredDrafts = useMemo(() => draftLogs.filter((d) => matchesFilter(d.receivable)), [draftLogs, matchesFilter]);
  const filteredUrgent = useMemo(() => urgentItems.filter(matchesFilter), [urgentItems, matchesFilter]);
  const filteredPending = useMemo(() => pendingItems.filter(matchesFilter), [pendingItems, matchesFilter]);
  const filteredBlocked = useMemo(() => blockedItems.filter(matchesFilter), [blockedItems, matchesFilter]);

  const currentCounts = useMemo(() => {
    switch (activeTab) {
      case 'approve':
        return { shown: filteredDrafts.length, total: draftLogs.length };
      case 'urgent':
        return { shown: filteredUrgent.length, total: urgentItems.length };
      case 'pending':
        return { shown: filteredPending.length, total: pendingItems.length };
      case 'blocked':
        return { shown: filteredBlocked.length, total: blockedItems.length };
    }
  }, [
    activeTab,
    filteredDrafts.length,
    draftLogs.length,
    filteredUrgent.length,
    urgentItems.length,
    filteredPending.length,
    pendingItems.length,
    filteredBlocked.length,
    blockedItems.length,
  ]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setPlaybookFilter('ALL');
  };

  const toggleExpandDraft = (id: string) => {
    setExpandedDraftIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleDiscardDraft = async (logId: string) => {
    if (isDemo) {
      setDraftLogs((prev) => prev.filter((d) => d.id !== logId));
      setSelectedDraftIds((prev) => prev.filter((id) => id !== logId));
      toast.success('Relance ignorée (Mode Essai).');
      return;
    }
    setBatchSending(true);
    try {
      const res = await fetch('/api/receivables/approve-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'DISCARD', logId }),
      });
      if (!res.ok) {
        toast.error('Impossible d’ignorer cette relance.');
        return;
      }
      setDraftLogs((prev) => prev.filter((d) => d.id !== logId));
      setSelectedDraftIds((prev) => prev.filter((id) => id !== logId));
      toast.success('Relance ignorée.');
      router.refresh();
    } finally {
      setBatchSending(false);
    }
  };

  const handleAction = async (
    receivableId: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) => {
    if (isDemo) {
      setReceivables((prev) =>
        prev.map((r) => {
          if (r.id !== receivableId) return r;
          if (payload.action === 'RESOLVE') {
            const newStatus = payload.newStatus as DashboardReceivable['status'];
            return {
              ...r,
              status: newStatus,
              balance_due_cents: newStatus === 'PAID' ? 0 : r.balance_due_cents,
              recovered_by_avelonn: ['PAID', 'WON', 'CONVERTED'].includes(newStatus)
                ? true
                : r.recovered_by_avelonn,
              reminders_paused: true,
            };
          }
          if (payload.action === 'SNOOZE') {
            return { ...r, status: 'SNOOZED', snoozed_until: addDaysISO(todayISO, 7) };
          }
          if (payload.action === 'TOGGLE_PAUSE') {
            return { ...r, reminders_paused: Boolean(payload.paused) };
          }
          return r;
        })
      );
      if (payload.action === 'RESOLVE' || payload.action === 'SNOOZE' || payload.action === 'TOGGLE_PAUSE') {
        setDraftLogs((prev) => prev.filter((d) => d.receivable_id !== receivableId));
      }
      toast.success(`${successMsg} (Mode Essai)`);
      return;
    }

    setBusyId(receivableId);
    try {
      const res = await fetch(`/api/receivables/${receivableId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Action impossible.');
        return;
      }
      toast.success(successMsg);
      router.refresh();
    } catch {
      toast.error('Erreur réseau.');
    } finally {
      setBusyId(null);
    }
  };

  const handleBatchApprove = async (ids: string[]) => {
    if (!ids.length) return;
    if (isDemo) {
      setDraftLogs((prev) => prev.filter((d) => !ids.includes(d.id)));
      setSelectedDraftIds((prev) => prev.filter((id) => !ids.includes(id)));
      toast.success(
        `${ids.length} ${ids.length > 1 ? 'relances approuvées et simulées' : 'relance approuvée et simulée'} (Mode Essai).`
      );
      return;
    }
    setBatchSending(true);
    try {
      const res = await fetch('/api/receivables/approve-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: ids.map((logId) => ({ logId })) }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Échec de l’envoi groupé.');
        return;
      }
      const sentCount = (json.results as Array<{ status: string }>).filter((r) => r.status === 'SENT').length;
      toast.success(
        `${sentCount} ${sentCount > 1 ? 'relances approuvées et envoyées' : 'relance approuvée et envoyée'}\u00A0!`
      );
      router.refresh();
    } catch {
      toast.error('Erreur réseau.');
    } finally {
      setBatchSending(false);
    }
  };

  const handleSaveEditedDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDraft) return;
    if (isDemo) {
      setDraftLogs((prev) => prev.filter((d) => d.id !== editingDraft.id));
      setSelectedDraftIds((prev) => prev.filter((id) => id !== editingDraft.id));
      setEditingDraft(null);
      toast.success('Relance personnalisée envoyée (Mode Essai)\u00A0!');
      return;
    }
    setBatchSending(true);
    try {
      const res = await fetch('/api/receivables/approve-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: [
            {
              logId: editingDraft.id,
              subjectOverride: editSubject.trim(),
              bodyOverride: editBody.trim(),
            },
          ],
        }),
      });
      if (!res.ok) {
        toast.error('Échec de l’envoi du brouillon.');
        return;
      }
      toast.success('Relance personnalisée envoyée\u00A0!');
      setEditingDraft(null);
      router.refresh();
    } finally {
      setBatchSending(false);
    }
  };

  const tabs: Array<{ id: TabKey; label: string; count: number }> = [
    { id: 'approve', label: 'À approuver aujourd’hui', count: draftLogs.length },
    { id: 'urgent', label: 'Urgents / En retard', count: urgentItems.length },
    { id: 'pending', label: 'En attente / Suivi', count: pendingItems.length },
    { id: 'blocked', label: 'Bloqués / À vérifier', count: blockedItems.length },
  ];

  const renderReceivableActions = (rec: DashboardReceivable) => {
    const isBusy = busyId === rec.id;
    const isInvoice = rec.doc_type === 'INVOICE';
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={isBusy}
          onClick={() =>
            handleAction(
              rec.id,
              { action: 'RESOLVE', newStatus: isInvoice ? 'PAID' : 'WON' },
              isInvoice ? 'Facture marquée payée — séquence stoppée' : 'Dossier marqué accepté / gagné'
            )
          }
          className="inline-flex items-center gap-1 rounded-full bg-status-paid-bg px-2.5 py-1 text-xs font-semibold text-status-paid hover:brightness-95"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          {isInvoice ? 'Marquer payée' : 'Accepté / Gagné'}
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={() => handleAction(rec.id, { action: 'RESOLVE', newStatus: 'REPLIED' }, 'Marqué comme répondu.')}
          className="inline-flex items-center gap-1 rounded-full bg-status-info-bg px-2.5 py-1 text-xs font-semibold text-status-info hover:brightness-95"
        >
          <MessageSquareCheck className="h-3.5 w-3.5" />
          Répondu
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={() => handleAction(rec.id, { action: 'SNOOZE', days: 7 }, 'Reporté de 7 jours.')}
          className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-white px-2.5 py-1 text-xs font-semibold text-text-secondary hover:bg-surface-hover"
        >
          <Clock className="h-3.5 w-3.5" />
          Reporter (+7&nbsp;j)
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={() =>
            handleAction(
              rec.id,
              { action: 'TOGGLE_PAUSE', paused: !rec.reminders_paused },
              rec.reminders_paused ? 'Relances reprises.' : 'Relances mises en pause.'
            )
          }
          className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-white px-2.5 py-1 text-xs font-semibold text-text-secondary hover:bg-surface-hover"
        >
          {rec.reminders_paused ? <PlayCircle className="h-3.5 w-3.5" /> : <PauseCircle className="h-3.5 w-3.5" />}
          {rec.reminders_paused ? 'Reprendre' : 'Pause'}
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={() => handleAction(rec.id, { action: 'RESOLVE', newStatus: 'ARCHIVED' }, 'Dossier ignoré et archivé.')}
          className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-white px-2.5 py-1 text-xs font-semibold text-text-secondary hover:bg-surface-hover"
        >
          <EyeOff className="h-3.5 w-3.5" />
          Ignorer
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={() => handleAction(rec.id, { action: 'MANUAL_SEND' }, 'Relance manuelle envoyée\u00A0!')}
          className="inline-flex items-center gap-1 rounded-full bg-avelonn-ink px-2.5 py-1 text-xs font-semibold text-white hover:bg-avelonn-violet"
        >
          <Send className="h-3.5 w-3.5" />
          Relancer
        </button>
      </div>
    );
  };

  const renderReceivablesList = (items: DashboardReceivable[], emptyText: string) => {
    if (items.length === 0) {
      return (
        <div className="rounded-3xl border border-dashed border-border-subtle bg-surface-card p-10 text-center">
          <p className="text-sm font-medium text-text-secondary">{emptyText}</p>
          <Link
            href="/import"
            className="mt-4 inline-flex items-center gap-2 rounded-full bg-avelonn-violet px-4 py-2 text-xs font-semibold text-white hover:bg-avelonn-violet-deep"
          >
            <FileUp className="h-3.5 w-3.5" />
            Importer un document
          </Link>
        </div>
      );
    }

    return (
      <>
        {/* Desktop Table */}
        <div className="hidden overflow-hidden rounded-3xl border border-border-subtle bg-surface-card md:block">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border-subtle bg-surface-frame text-xs font-semibold text-text-secondary">
              <tr>
                <th className="px-4 py-3">Dossier / Client</th>
                <th className="px-4 py-3">Playbook</th>
                <th className="px-4 py-3">Échéance</th>
                <th className="px-4 py-3 text-right">Reste dû</th>
                <th className="px-4 py-3 text-right">Actions rapides</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {items.map((rec) => {
                const pb = rec.playbook_id ? playbookById.get(rec.playbook_id) : null;
                const delay = diffDaysISO(todayISO, rec.due_date);
                return (
                  <tr key={rec.id} className="hover:bg-surface-hover/60">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-text-primary">
                          {rec.doc_number}
                        </span>
                        <span className="rounded-full bg-surface-frame px-2 py-0.5 text-xs font-medium text-text-secondary">
                          {formatDocTypeLabel(rec.doc_type, locale)}
                        </span>
                        {rec.reminders_paused && (
                          <span className="rounded-full bg-status-warn-bg px-2 py-0.5 text-xs font-semibold text-status-warn">
                            Pause
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-text-secondary">
                        {rec.contact?.display_name} · {rec.contact?.email_primary}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium text-text-secondary">
                      {pb ? formatPlaybookLabel(pb.playbook_type, locale) : '—'}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-mono text-xs tabular-nums text-text-primary">
                        {formatDateISO(rec.due_date, locale)}
                      </div>
                      {delay > 0 && (
                        <div className="text-xs font-semibold text-status-overdue">+{delay}&nbsp;j</div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-sm font-semibold tabular-nums text-text-primary">
                      {formatMoney(rec.balance_due_cents, rec.currency, locale)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="flex justify-end">{renderReceivableActions(rec)}</div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards (< 768px) */}
        <div className="space-y-3 md:hidden">
          {items.map((rec) => {
            const delay = diffDaysISO(todayISO, rec.due_date);
            return (
              <div key={rec.id} className="rounded-2xl border border-border-subtle bg-surface-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs font-bold text-text-primary">{rec.doc_number}</div>
                    <div className="text-sm font-semibold text-text-primary">{rec.contact?.display_name}</div>
                    <div className="text-xs text-text-secondary">{rec.contact?.email_primary}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-sm font-bold tabular-nums text-text-primary">
                      {formatMoney(rec.balance_due_cents, rec.currency, locale)}
                    </div>
                    {delay > 0 && (
                      <div className="text-xs font-semibold text-status-overdue">+{delay}&nbsp;j</div>
                    )}
                  </div>
                </div>
                <div className="mt-3 border-t border-border-subtle pt-3">
                  {renderReceivableActions(rec)}
                </div>
              </div>
            );
          })}
        </div>
      </>
    );
  };

  const selectedCount = selectedDraftIds.length;

  return (
    <div className="space-y-6">
      <TrialBanner
        planTier={workspace.plan_tier}
        stripeStatus={workspace.stripe_subscription_status}
        trialStartedAt={workspace.trial_started_at}
        trialEndsAt={workspace.trial_ends_at}
        isDemo={isDemo}
        userEmail={workspace.reply_to_email}
        recoverableAmountLabel={formatMoney(kpis.overdueCents + kpis.pipelineCents, reportingCurrency, locale)}
      />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Tableau de bord des oublis</h1>
          <p className="mt-1 text-sm text-text-secondary">
            Approuvez vos relances en attente et suivez chaque euro en jeu en un coup d’œil.
          </p>
        </div>
        <Link
          href="/import"
          className="inline-flex items-center gap-2 rounded-full bg-avelonn-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-avelonn-violet"
        >
          <FileUp className="h-4 w-4" />
          Importer PDF / CSV
        </Link>
      </div>

      {/* 3 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <motion.div {...cardHoverProps} className="rounded-3xl border border-border-subtle bg-surface-card p-5">
          <div className="text-xs font-semibold text-text-secondary">Montant en retard</div>
          <div className="mt-2 text-2xl font-bold text-status-overdue">
            <AnimatedCounter
              value={kpis.overdueCents}
              format={(v) => formatMoney(v, reportingCurrency, locale)}
            />
          </div>
          <div className="mt-1 text-xs text-text-secondary">
            Factures échues ouvertes
          </div>
        </motion.div>

        <motion.div {...cardHoverProps} className="rounded-3xl border border-border-subtle bg-surface-card p-5">
          <div className="text-xs font-semibold text-text-secondary">Devis &amp; leads en jeu</div>
          <div className="mt-2 text-2xl font-bold text-avelonn-violet">
            <AnimatedCounter
              value={kpis.pipelineCents}
              format={(v) => formatMoney(v, reportingCurrency, locale)}
            />
          </div>
          <div className="mt-1 text-xs text-text-secondary">
            Opportunités en cours de suivi
          </div>
        </motion.div>

        <motion.div {...cardHoverProps} className="rounded-3xl border border-border-subtle bg-surface-card p-5">
          <div className="text-xs font-semibold text-text-secondary">Récupéré via Recover</div>
          <div className="mt-2 text-2xl font-bold text-status-paid">
            <AnimatedCounter
              value={kpis.recoveredCents}
              format={(v) => formatMoney(v, reportingCurrency, locale)}
            />
          </div>
          <div className="mt-1 text-xs text-text-secondary">
            Encaissé après au moins 1 relance
          </div>
        </motion.div>
      </div>

      {/* Reassuring auto-stop info bar */}
      <div className="flex items-center gap-2.5 rounded-2xl border border-status-paid/25 bg-status-paid-bg/50 px-4 py-2.5 text-xs text-status-paid">
        <ShieldCheck className="h-4 w-4 shrink-0" />
        <span>
          Toute réponse client détectée place automatiquement le dossier dans{' '}
          <strong>« Bloqués / À vérifier »</strong> afin d’éviter une relance après paiement annoncé.
        </span>
      </div>

      {/* 4 Tabs with layoutId */}
      <div className="flex flex-wrap gap-2 rounded-2xl border border-border-subtle bg-surface-card p-1.5">
        {tabs.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`relative rounded-xl px-4 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                active ? 'text-white' : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="recover-active-tab"
                  transition={SPRING_TACTILE}
                  className="absolute inset-0 rounded-xl bg-avelonn-ink"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-2">
                {t.label}
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-xs tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-surface-frame text-text-secondary'
                  }`}
                >
                  {t.count}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Filter Bar + Counter */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-surface-card px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-text-secondary" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher client, numéro..."
              className="w-56 rounded-xl border border-border-subtle bg-surface-frame py-2 pr-3 pl-9 text-xs outline-none focus:border-avelonn-violet focus:bg-white sm:w-64"
            />
          </div>
          <select
            value={playbookFilter}
            onChange={(e) => setPlaybookFilter(e.target.value)}
            className="rounded-xl border border-border-subtle bg-surface-frame px-3 py-2 text-xs font-medium text-text-primary"
          >
            <option value="ALL">Tous les Playbooks</option>
            {playbooks.map((pb) => (
              <option key={pb.id} value={pb.id}>
                {formatPlaybookLabel(pb.playbook_type, locale)}
              </option>
            ))}
          </select>
          {(searchQuery || playbookFilter !== 'ALL') && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle px-3 py-2 text-xs font-semibold text-text-secondary hover:bg-surface-hover"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Réinitialiser
            </button>
          )}
        </div>
        <div className="font-mono text-xs tabular-nums text-text-secondary">
          {currentCounts.shown} affichés sur {currentCounts.total}
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'approve' && (
        <div className="space-y-4">
          {filteredDrafts.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-avelonn-violet/30 bg-avelonn-violet-soft/60 px-4 py-3">
              <div className="text-xs font-semibold text-avelonn-violet-deep">
                {selectedCount}{' '}
                {selectedCount > 1 ? 'relances sélectionnées' : 'relance sélectionnée'} en attente d’approbation Co-pilote
              </div>
              <button
                type="button"
                disabled={batchSending || selectedCount === 0}
                onClick={() => handleBatchApprove(selectedDraftIds)}
                className="inline-flex items-center gap-2 rounded-full bg-avelonn-ink px-4 py-2 text-xs font-semibold text-white hover:bg-avelonn-violet disabled:opacity-50"
              >
                {batchSending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                Approuver &amp; envoyer ({selectedCount})
              </button>
            </div>
          )}

          {filteredDrafts.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-border-subtle bg-surface-card p-10 text-center">
              <p className="text-sm font-medium text-text-secondary">
                Aucun brouillon Co-pilote en attente aujourd’hui.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredDrafts.map((draft) => {
                const checked = selectedDraftIds.includes(draft.id);
                const expanded = expandedDraftIds.includes(draft.id);
                const rec = draft.receivable;
                const isInvoice = rec?.doc_type === 'INVOICE';
                return (
                  <div
                    key={draft.id}
                    className="space-y-3 rounded-2xl border border-border-subtle bg-surface-card p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <label className="flex flex-1 items-start gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedDraftIds([...selectedDraftIds, draft.id]);
                            } else {
                              setSelectedDraftIds(selectedDraftIds.filter((x) => x !== draft.id));
                            }
                          }}
                          className="mt-1 h-4 w-4 accent-avelonn-violet"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-text-primary">
                              {draft.subject_rendered}
                            </span>
                            <span className="rounded-full bg-avelonn-violet-soft px-2.5 py-0.5 text-xs font-semibold text-avelonn-violet">
                              {formatCycleBadge(draft.cycle_key, locale)}
                            </span>
                          </div>
                          <div className="mt-1 text-xs text-text-secondary">
                            À : {draft.recipient_email} · Dossier {rec?.doc_number} (
                            {rec
                              ? formatMoney(rec.balance_due_cents, rec.currency, locale)
                              : ''}
                            )
                          </div>
                          <div className="mt-2 rounded-xl bg-surface-frame p-3 text-xs leading-relaxed text-text-primary">
                            <p className={expanded ? 'whitespace-pre-line' : 'line-clamp-3 whitespace-pre-line'}>
                              {draft.body_rendered}
                            </p>
                            <button
                              type="button"
                              onClick={() => toggleExpandDraft(draft.id)}
                              className="mt-2 inline-flex items-center gap-1 font-semibold text-avelonn-violet hover:underline"
                            >
                              {expanded ? (
                                <>
                                  Masquer l’email complet <ChevronUp className="h-3.5 w-3.5" />
                                </>
                              ) : (
                                <>
                                  Voir l’email complet <ChevronDown className="h-3.5 w-3.5" />
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </label>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDraft(draft);
                            setEditSubject(draft.subject_rendered);
                            setEditBody(draft.body_rendered ?? '');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle px-3 py-1.5 text-xs font-semibold text-text-primary hover:bg-surface-hover"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Modifier
                        </button>
                        <button
                          type="button"
                          disabled={batchSending}
                          onClick={() => handleBatchApprove([draft.id])}
                          className="inline-flex items-center gap-1.5 rounded-full bg-avelonn-ink px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-avelonn-violet"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Envoyer
                        </button>
                      </div>
                    </div>

                    {/* Quick resolution actions directly on each draft card */}
                    {rec && (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3">
                        <span className="text-xs font-medium text-text-secondary">Actions rapides dossier :</span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleAction(
                                rec.id,
                                { action: 'RESOLVE', newStatus: isInvoice ? 'PAID' : 'WON' },
                                isInvoice ? 'Facture marquée payée — séquence stoppée' : 'Devis marqué accepté'
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-full bg-status-paid-bg px-2.5 py-1 text-xs font-semibold text-status-paid hover:brightness-95"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {isInvoice ? 'Marquer payée' : 'Accepté'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleAction(rec.id, { action: 'SNOOZE', days: 7 }, 'Dossier mis en pause (+7 jours).')
                            }
                            className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-white px-2.5 py-1 text-xs font-semibold text-text-secondary hover:bg-surface-hover"
                          >
                            <Clock className="h-3.5 w-3.5" />
                            Mettre en pause / Reporter (+7&nbsp;j)
                          </button>
                          <button
                            type="button"
                            disabled={batchSending}
                            onClick={() => handleDiscardDraft(draft.id)}
                            className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-white px-2.5 py-1 text-xs font-semibold text-text-secondary hover:bg-surface-hover"
                          >
                            <EyeOff className="h-3.5 w-3.5" />
                            Ignorer
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'urgent' &&
        renderReceivablesList(filteredUrgent, 'Aucune facture urgente ou relance bloquée au maximum.')}

      {activeTab === 'pending' &&
        renderReceivablesList(filteredPending, 'Aucun dossier en attente de suivi.')}

      {activeTab === 'blocked' && (
        <div className="space-y-3">
          {filteredBlocked.length > 0 && (
            <div className="flex items-center gap-2 rounded-2xl border border-avelonn-amber/40 bg-avelonn-amber-soft px-4 py-3 text-xs font-medium text-status-warn">
              <AlertCircle className="h-4 w-4 shrink-0" />
              Ces dossiers nécessitent une vérification (rebond email, litige, ou réponse client reçue).
            </div>
          )}
          {renderReceivablesList(filteredBlocked, 'Aucun dossier bloqué ou en erreur.')}
        </div>
      )}

      {/* Punctual Edit Drawer */}
      <AnimatePresence>
        {editingDraft && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <div
              className="fixed inset-0 bg-avelonn-ink/40 backdrop-blur-xs"
              onClick={() => setEditingDraft(null)}
            />
            <motion.div
              variants={modalSurface}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="relative z-10 flex h-full w-full max-w-lg flex-col justify-between bg-surface-card p-6 shadow-2xl"
            >
              <form onSubmit={handleSaveEditedDraft} className="flex h-full flex-col justify-between">
                <div className="space-y-4 overflow-y-auto">
                  <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                    <h2 className="text-lg font-bold text-text-primary">Modifier avant envoi</h2>
                    <button
                      type="button"
                      onClick={() => setEditingDraft(null)}
                      className="rounded-lg p-1 text-text-secondary hover:bg-surface-hover"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <div className="text-xs text-text-secondary">
                    Destinataire : <strong>{editingDraft.recipient_email}</strong>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-text-secondary">Objet</label>
                    <input
                      required
                      value={editSubject}
                      onChange={(e) => setEditSubject(e.target.value)}
                      className="w-full rounded-xl border border-border-subtle bg-surface-frame px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-text-secondary">Message</label>
                    <textarea
                      required
                      rows={12}
                      value={editBody}
                      onChange={(e) => setEditBody(e.target.value)}
                      className="w-full rounded-xl border border-border-subtle bg-surface-frame p-3 text-sm leading-relaxed"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-3 border-t border-border-subtle pt-4">
                  <button
                    type="button"
                    onClick={() => setEditingDraft(null)}
                    className="rounded-full border border-border-subtle px-4 py-2 text-xs font-semibold text-text-secondary"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={batchSending}
                    className="inline-flex items-center gap-2 rounded-full bg-avelonn-ink px-5 py-2 text-xs font-semibold text-white hover:bg-avelonn-violet"
                  >
                    {batchSending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                    Approuver &amp; envoyer ce mail
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
