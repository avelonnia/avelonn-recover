'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CheckCircle2,
  Clock,
  Send,
  Search,
  FileUp,
  Edit3,
  X,
  AlertCircle,
  Loader2,
  EyeOff,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  PhoneCall,
  Sparkles,
  UserCheck,
  FilePlus2,
  Check,
  SlidersHorizontal,
  Mail,
  Info,
  MessageSquare,
  MoreHorizontal,
} from 'lucide-react';
import { toast } from 'sonner';
import { AnimatedCounter } from '@/components/ui/AnimatedCounter';
import { SmartTooltip } from '@/components/ui/SmartTooltip';
import { HoverCard } from '@/components/ui/HoverCard';
import { HelpTip } from '@/components/ui/HelpTip';
import { TrialBanner } from '@/components/billing/TrialBanner';
import { OnboardingChecklist } from '@/components/dashboard/OnboardingChecklist';
import { ContactContextModal } from '@/components/contacts/ContactContextModal';
import {
  SendTransparencyBanner,
  ExternalSendControls,
  resolveEffectiveSenderInfo,
} from '@/components/email/SendTransparencyBanner';
import { formatMoney, toReportingCents } from '@/lib/billing/money';
import { formatDateISO, diffDaysISO, addDaysISO } from '@/lib/billing/dates';
import {
  DOC_TYPE_TO_PLAYBOOK,
  formatCycleBadge,
  formatDocTypeLabel,
  formatPlaybookLabel,
} from '@/lib/i18n';
import { modalSurface } from '@/lib/motion/presets';
import type {
  ContactRelationTone,
  ContactRow,
  EmailConnectionPublicRow,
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

export interface FollowupStat {
  sentCount: number;
  lastSentAt: string | null;
}

interface DashboardClientProps {
  workspace: WorkspaceRow;
  isDemoMode?: boolean;
  isDemo?: boolean;
  todayISO: string;
  playbooks: PlaybookRow[];
  initialReceivables?: DashboardReceivable[];
  receivables?: DashboardReceivable[];
  initialDraftLogs?: DashboardDraftLog[];
  draftLogs?: DashboardDraftLog[];
  problemLogsByReceivable: Record<string, ReminderLogRow>;
  followupStatsByReceivable?: Record<string, FollowupStat>;
  emailConnections?: EmailConnectionPublicRow[];
  initialSearchQuery?: string;
  hasCustomEmailOrVerifiedReplyTo?: boolean;
  hasAnyDocument?: boolean;
  hasSentReminder?: boolean;
  initialHandledTodayCount?: number;
}

type FocusFilter = 'ALL' | 'UNREMINDED' | 'TO_APPROVE' | 'OVERDUE' | 'CALLS' | 'REVIEW';
type SortMode = 'PRIORITY' | 'AMOUNT_DESC' | 'OLDEST' | 'UNREMINDED_FIRST';

interface ToDoEntry {
  kind: 'DRAFT' | 'RECEIVABLE';
  key: string;
  receivable: DashboardReceivable;
  draft: DashboardDraftLog | null;
  section: 'REVIEW' | 'UNREMINDED' | 'APPROVE' | 'ESCALATION' | 'WAITING';
  sentCount: number;
  maxAttempts: number;
  lastSentAt: string | null;
  priorityScore: number;
}

function getToneLabel(tone?: ContactRelationTone | null): string {
  switch (tone) {
    case 'TU':
      return 'Tutoiement';
    case 'FORMAL_VOUS':
      return 'Vouvoiement formel';
    default:
      return 'Vouvoiement chaleureux';
  }
}

function getDocumentStatusBadge(rec: DashboardReceivable, todayISO: string): {
  label: string;
  dotClass: string;
  className: string;
} {
  const daysDelta = diffDaysISO(rec.due_date, todayISO);
  if (rec.status === 'PAID' || rec.status === 'WON' || rec.status === 'CONVERTED') {
    return {
      label: rec.doc_type === 'INVOICE' ? 'Payée' : 'Accepté',
      dotClass: 'bg-[#1F7A54]',
      className: 'bg-[#ECF6F1] text-[#1F5E42]',
    };
  }
  if (rec.amount_paid_cents > 0 && rec.balance_due_cents > 0) {
    return {
      label: 'Partiellement payée',
      dotClass: 'bg-[#D97706]',
      className: 'bg-[#FDF6E9] text-[#8A5300]',
    };
  }
  if (rec.status === 'REPLIED' || rec.status === 'DISPUTED') {
    return {
      label: rec.status === 'DISPUTED' ? 'Litige signalé' : 'Réponse reçue',
      dotClass: 'bg-[#C24136]',
      className: 'bg-[#FCEEEA] text-[#9B2C2C]',
    };
  }
  if (rec.status === 'SNOOZED' || rec.reminders_paused) {
    return {
      label: 'En pause',
      dotClass: 'bg-[#64748B]',
      className: 'bg-[#F2F4F7] text-[var(--ink-secondary)]',
    };
  }
  if (rec.status === 'STOPPED_MAX_ATTEMPTS') {
    return {
      label: 'Plafond atteint',
      dotClass: 'bg-[var(--ink-primary)]',
      className: 'bg-[#F2F4F7] text-[var(--ink-primary)]',
    };
  }
  if (rec.status === 'OVERDUE' || (rec.doc_type === 'INVOICE' && daysDelta > 0)) {
    return {
      label: daysDelta > 0 ? `En retard (+${daysDelta}\u00A0j)` : 'En retard',
      dotClass: 'bg-[#C24136]',
      className: 'bg-[#FCEEEA] text-[#9B2C2C]',
    };
  }
  if (rec.doc_type === 'QUOTE' && daysDelta > 0) {
    return {
      label: `Expiré (+${daysDelta}\u00A0j)`,
      dotClass: 'bg-[#D97706]',
      className: 'bg-[#FDF6E9] text-[#8A5300]',
    };
  }
  return {
    label: 'En attente',
    dotClass: 'bg-[#64748B]',
    className: 'bg-[#F2F4F7] text-[var(--ink-secondary)]',
  };
}

function getFollowupStatusBadge(
  rec: DashboardReceivable,
  sentCount: number,
  maxAttempts: number,
  hasDraft: boolean,
  hasProblem: boolean
): { label: string; dotClass: string; className: string } {
  if (hasProblem || rec.status === 'REPLIED' || rec.status === 'DISPUTED' || rec.contact?.email_bounced) {
    return {
      label: rec.status === 'DISPUTED' ? 'Litige · À vérifier' : 'À vérifier',
      dotClass: 'bg-[#C24136]',
      className: 'bg-[#FCEEEA] text-[#9B2C2C]',
    };
  }
  if (rec.status === 'STOPPED_MAX_ATTEMPTS') {
    return {
      label: 'Escalade appel recommandée',
      dotClass: 'bg-[var(--ink-primary)]',
      className: 'bg-[#F2F4F7] text-[var(--ink-primary)]',
    };
  }
  if (rec.status === 'SNOOZED' && rec.snoozed_until) {
    return {
      label: `En pause jusqu’au ${formatDateISO(rec.snoozed_until, 'fr')}`,
      dotClass: 'bg-[#64748B]',
      className: 'bg-[#F2F4F7] text-[var(--ink-secondary)]',
    };
  }
  if (rec.reminders_paused) {
    return {
      label: 'Relances en pause',
      dotClass: 'bg-[#64748B]',
      className: 'bg-[#F2F4F7] text-[var(--ink-secondary)]',
    };
  }
  if (hasDraft && sentCount === 0) {
    return {
      label: `Jamais relancé · 0/${maxAttempts} · À approuver`,
      dotClass: 'bg-[var(--brand-accent)]',
      className: 'bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]',
    };
  }
  if (hasDraft) {
    return {
      label: `À approuver (${sentCount}/${maxAttempts})`,
      dotClass: 'bg-[var(--brand-accent)]',
      className: 'bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]',
    };
  }
  if (sentCount === 0) {
    return {
      label: `Jamais relancé · 0/${maxAttempts}`,
      dotClass: 'bg-[#D97706]',
      className: 'bg-[#FDF6E9] text-[#8A5300]',
    };
  }
  return {
    label: `Relancé · ${sentCount}/${maxAttempts}`,
    dotClass: 'bg-[var(--brand-accent)]',
    className: 'bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]',
  };
}

export function DashboardClient({
  workspace,
  isDemoMode = false,
  isDemo = false,
  todayISO,
  playbooks,
  initialReceivables,
  receivables: receivablesProp,
  initialDraftLogs,
  draftLogs: draftLogsProp,
  problemLogsByReceivable,
  followupStatsByReceivable = {},
  emailConnections = [],
  initialSearchQuery = '',
  hasCustomEmailOrVerifiedReplyTo = false,
  hasAnyDocument = true,
  hasSentReminder = false,
  initialHandledTodayCount = 0,
}: DashboardClientProps) {
  const router = useRouter();
  const demoActive = Boolean(isDemoMode || isDemo);

  const [receivables, setReceivables] = useState<DashboardReceivable[]>(
    initialReceivables ?? receivablesProp ?? []
  );
  const [draftLogs, setDraftLogs] = useState<DashboardDraftLog[]>(
    initialDraftLogs ?? draftLogsProp ?? []
  );
  const [localFollowups, setLocalFollowups] = useState<Record<string, FollowupStat>>(
    followupStatsByReceivable
  );
  const [handledTodayCount, setHandledTodayCount] = useState<number>(initialHandledTodayCount);

  const [focusFilter, setFocusFilter] = useState<FocusFilter>('ALL');
  const [playbookFilter, setPlaybookFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery);
  const [sortMode, setSortMode] = useState<SortMode>('PRIORITY');
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({
    WAITING: true,
  });

  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [detailEntryKey, setDetailEntryKey] = useState<string | null>(null);
  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const [draftConnOverrides, setDraftConnOverrides] = useState<Record<string, string | null>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);

  const [editingDraft, setEditingDraft] = useState<DashboardDraftLog | null>(null);
  const [editSubject, setEditSubject] = useState('');
  const [editBody, setEditBody] = useState('');
  const [editConnId, setEditConnId] = useState<string | null>(null);

  const [contextContact, setContextContact] = useState<ContactRow | null>(null);

  const playbookMap = useMemo(() => new Map(playbooks.map((p) => [p.id, p])), [playbooks]);
  const playbookByType = useMemo(
    () => new Map(playbooks.map((p) => [p.playbook_type, p])),
    [playbooks]
  );
  const currency = workspace.reporting_currency || 'EUR';

  // Primary KPIs
  const kpis = useMemo(() => {
    let overdueInvoicesCents = 0;
    let quotesAndLeadsCents = 0;
    let recoveredCents = 0;

    let unremindedInvoicesCount = 0;
    let unremindedInvoicesCents = 0;
    let unremindedQuotesCount = 0;
    let unremindedQuotesCents = 0;
    let activeNoReplyCount = 0;
    let activeNoReplyCents = 0;

    for (const r of receivables) {
      const amount = toReportingCents(
        r.status === 'PAID' || r.status === 'WON' ? r.total_cents : r.balance_due_cents,
        r.fx_rate_micro
      );
      const isClosed =
        r.status === 'PAID' ||
        r.status === 'WON' ||
        r.status === 'LOST' ||
        r.status === 'CONVERTED' ||
        r.status === 'ARCHIVED';
      const sentCount = localFollowups[r.id]?.sentCount ?? (r.last_contacted_at ? 1 : 0);

      if (r.doc_type === 'INVOICE' && (r.status === 'OVERDUE' || r.status === 'STOPPED_MAX_ATTEMPTS')) {
        overdueInvoicesCents += amount;
      }
      if (
        (r.doc_type === 'QUOTE' || r.doc_type === 'LEAD' || r.doc_type === 'CALL_FOLLOWUP') &&
        !isClosed
      ) {
        quotesAndLeadsCents += amount;
      }
      if (r.recovered_by_avelonn && (r.status === 'PAID' || r.status === 'WON' || r.status === 'CONVERTED')) {
        recoveredCents += toReportingCents(r.total_cents, r.fx_rate_micro);
      }

      if (!isClosed) {
        if (sentCount === 0) {
          if (r.doc_type === 'INVOICE') {
            unremindedInvoicesCount += 1;
            unremindedInvoicesCents += amount;
          } else if (r.doc_type === 'QUOTE') {
            unremindedQuotesCount += 1;
            unremindedQuotesCents += amount;
          }
        } else if (r.status !== 'REPLIED') {
          activeNoReplyCount += 1;
          activeNoReplyCents += amount;
        }
      }
    }

    return {
      overdueInvoicesCents,
      quotesAndLeadsCents,
      recoveredCents,
      unremindedInvoicesCount,
      unremindedInvoicesCents,
      unremindedQuotesCount,
      unremindedQuotesCents,
      activeNoReplyCount,
      activeNoReplyCents,
    };
  }, [receivables, localFollowups]);

  // Build unified prioritized To-Do entries
  const allEntries = useMemo<ToDoEntry[]>(() => {
    const entries: ToDoEntry[] = [];
    const draftReceivableIds = new Set<string>();

    for (const d of draftLogs) {
      if (!d.receivable) continue;
      draftReceivableIds.add(d.receivable.id);
      const pb = d.receivable.playbook_id ? playbookMap.get(d.receivable.playbook_id) : undefined;
      const maxAttempts = pb?.max_attempts ?? 5;
      const stat = localFollowups[d.receivable.id];
      const sentCount = stat?.sentCount ?? (d.receivable.last_contacted_at ? 1 : 0);
      const hasProblem =
        d.receivable.status === 'REPLIED' ||
        d.receivable.status === 'DISPUTED' ||
        Boolean(d.receivable.contact?.email_bounced) ||
        Boolean(problemLogsByReceivable[d.receivable.id]);

      const section: ToDoEntry['section'] = hasProblem ? 'REVIEW' : 'APPROVE';
      entries.push({
        kind: 'DRAFT',
        key: `draft:${d.id}`,
        receivable: d.receivable,
        draft: d,
        section,
        sentCount,
        maxAttempts,
        lastSentAt: stat?.lastSentAt ?? d.receivable.last_contacted_at,
        priorityScore: section === 'REVIEW' ? 100 : 80,
      });
    }

    for (const rec of receivables) {
      const isClosed =
        rec.status === 'PAID' ||
        rec.status === 'WON' ||
        rec.status === 'LOST' ||
        rec.status === 'CONVERTED' ||
        rec.status === 'ARCHIVED';
      if (isClosed) continue;
      if (draftReceivableIds.has(rec.id)) continue;

      const pb = rec.playbook_id ? playbookMap.get(rec.playbook_id) : undefined;
      const maxAttempts = pb?.max_attempts ?? 5;
      const stat = localFollowups[rec.id];
      const sentCount = stat?.sentCount ?? (rec.last_contacted_at ? 1 : 0);
      const hasProblem =
        rec.status === 'REPLIED' ||
        rec.status === 'DISPUTED' ||
        Boolean(rec.contact?.email_bounced) ||
        Boolean(problemLogsByReceivable[rec.id]);

      let section: ToDoEntry['section'] = 'WAITING';
      let priorityScore = 20;

      if (hasProblem) {
        section = 'REVIEW';
        priorityScore = 100;
      } else if (sentCount === 0 && !rec.reminders_paused && rec.status !== 'SNOOZED') {
        section = 'UNREMINDED';
        priorityScore = 90;
      } else if (rec.status === 'STOPPED_MAX_ATTEMPTS') {
        section = 'ESCALATION';
        priorityScore = 70;
      } else {
        section = 'WAITING';
        priorityScore = rec.status === 'OVERDUE' ? 50 : 20;
      }

      entries.push({
        kind: 'RECEIVABLE',
        key: `rec:${rec.id}`,
        receivable: rec,
        draft: null,
        section,
        sentCount,
        maxAttempts,
        lastSentAt: stat?.lastSentAt ?? rec.last_contacted_at,
        priorityScore,
      });
    }

    return entries;
  }, [draftLogs, receivables, playbookMap, localFollowups, problemLogsByReceivable]);

  const matchesFilters = useCallback(
    (entry: ToDoEntry) => {
      const rec = entry.receivable;
      if (playbookFilter !== 'ALL' && rec.playbook_id !== playbookFilter) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${rec.doc_number} ${rec.contact?.display_name ?? ''} ${rec.contact?.preferred_name ?? ''} ${rec.contact?.email_primary ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      switch (focusFilter) {
        case 'UNREMINDED':
          return entry.sentCount === 0;
        case 'TO_APPROVE':
          return entry.section === 'APPROVE';
        case 'OVERDUE':
          return rec.status === 'OVERDUE' || diffDaysISO(rec.due_date, todayISO) > 0;
        case 'CALLS':
          return entry.section === 'ESCALATION' || rec.doc_type === 'CALL_FOLLOWUP';
        case 'REVIEW':
          return entry.section === 'REVIEW';
        default:
          return true;
      }
    },
    [playbookFilter, searchQuery, focusFilter, todayISO]
  );

  const filteredAndSorted = useMemo(() => {
    const filtered = allEntries.filter(matchesFilters);
    return [...filtered].sort((a, b) => {
      if (sortMode === 'AMOUNT_DESC') {
        return b.receivable.balance_due_cents - a.receivable.balance_due_cents;
      }
      if (sortMode === 'OLDEST') {
        return a.receivable.due_date.localeCompare(b.receivable.due_date);
      }
      if (sortMode === 'UNREMINDED_FIRST') {
        if (a.sentCount === 0 && b.sentCount > 0) return -1;
        if (b.sentCount === 0 && a.sentCount > 0) return 1;
      }
      if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
      return b.receivable.balance_due_cents - a.receivable.balance_due_cents;
    });
  }, [allEntries, matchesFilters, sortMode]);

  const sectionsMeta: Array<{
    id: ToDoEntry['section'];
    title: string;
    subtitle: string;
    borderClass: string;
    dotClass: string;
  }> = [
    {
      id: 'REVIEW',
      title: 'À vérifier — Réponses clients',
      subtitle: 'Envois suspendus automatiquement',
      borderClass: 'border-l-2 border-l-[#C24136]',
      dotClass: 'bg-[#C24136]',
    },
    {
      id: 'UNREMINDED',
      title: 'Jamais relancés',
      subtitle: 'Première action requise',
      borderClass: 'border-l-2 border-l-[#D97706]',
      dotClass: 'bg-[#D97706]',
    },
    {
      id: 'APPROVE',
      title: 'À approuver aujourd’hui',
      subtitle: 'Prêtes au départ en 1 clic',
      borderClass: 'border-l-2 border-l-[var(--brand-accent)]',
      dotClass: 'bg-[var(--brand-accent)]',
    },
    {
      id: 'ESCALATION',
      title: 'Escalade téléphonique',
      subtitle: 'Plafond d’emails atteint',
      borderClass: 'border-l-2 border-l-[var(--ink-primary)]',
      dotClass: 'bg-[var(--ink-primary)]',
    },
    {
      id: 'WAITING',
      title: 'En attente / Suivi programmé',
      subtitle: 'Prochaine échéance ou en pause',
      borderClass: 'border-l-2 border-l-[var(--border-hairline)]',
      dotClass: 'bg-[#64748B]',
    },
  ];

  const activeTodoCount = allEntries.filter((e) => e.section !== 'WAITING').length;
  const dailyTotal = Math.max(activeTodoCount + handledTodayCount, 1);
  const progressPct = Math.min(100, Math.round((handledTodayCount / dailyTotal) * 100));

  const toggleSection = (sectionId: string) => {
    setCollapsedSections((prev) => ({ ...prev, [sectionId]: !prev[sectionId] }));
  };

  const toggleSelectKey = (key: string) => {
    setSelectedKeys((prev) => (prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]));
  };

  const detailEntry = useMemo(
    () => (detailEntryKey ? allEntries.find((e) => e.key === detailEntryKey) ?? null : null),
    [detailEntryKey, allEntries]
  );

  const demoNotify = (actionText: string) => {
    toast.success(`${actionText} (Action simulée en mode Démo — passez à Standard / Pro pour l’activer sur vos vrais clients.)`);
  };

  const handleRestoreStatus = async (receivableId: string, previousStatus: ReceivableRow['status']) => {
    if (demoActive) {
      setReceivables((prev) =>
        prev.map((r) =>
          r.id === receivableId ? { ...r, status: previousStatus, reminders_paused: false, snoozed_until: null } : r
        )
      );
      toast.success('Action annulée (Démo).');
      return;
    }
    const res = await fetch(`/api/receivables/${receivableId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'RESTORE_STATUS', previousStatus }),
    });
    if (res.ok) {
      toast.success('Action annulée.');
      router.refresh();
    } else {
      toast.error('Impossible d’annuler cette action.');
    }
  };

  const handleReceivableAction = async (
    rec: DashboardReceivable,
    payload: Record<string, unknown>,
    successMsg: string,
    undoable = false
  ) => {
    const prevStatus = rec.status;

    if (demoActive) {
      setReceivables((prev) =>
        prev.map((r) => {
          if (r.id !== rec.id) return r;
          if (payload.action === 'RESOLVE') {
            const newStatus = payload.newStatus as ReceivableRow['status'];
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
            const days = Number(payload.days ?? 7);
            return { ...r, status: 'SNOOZED', snoozed_until: addDaysISO(todayISO, days) };
          }
          if (payload.action === 'CALL_DONE') {
            return { ...r, status: 'PENDING', last_contacted_at: new Date().toISOString() };
          }
          if (payload.action === 'TOGGLE_PAUSE') {
            return { ...r, reminders_paused: Boolean(payload.paused) };
          }
          return r;
        })
      );
      if (payload.action === 'RESOLVE' || payload.action === 'SNOOZE' || payload.action === 'TOGGLE_PAUSE') {
        setDraftLogs((prev) => prev.filter((d) => d.receivable_id !== rec.id));
      }
      setHandledTodayCount((c) => c + 1);

      if (undoable) {
        toast.success(`${successMsg} (Simulé en mode Démo)`, {
          duration: 5000,
          action: {
            label: 'Annuler',
            onClick: () => void handleRestoreStatus(rec.id, prevStatus),
          },
        });
      } else {
        demoNotify(successMsg);
      }
      return;
    }

    setBusyKey(`rec:${rec.id}`);
    try {
      const res = await fetch(`/api/receivables/${rec.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Action impossible pour le moment.');
        return;
      }
      setHandledTodayCount((c) => c + 1);
      if (undoable) {
        toast.success(successMsg, {
          duration: 5000,
          action: {
            label: 'Annuler',
            onClick: () => void handleRestoreStatus(rec.id, prevStatus),
          },
        });
      } else {
        toast.success(successMsg);
      }
      router.refresh();
    } catch {
      toast.error('Erreur réseau.');
    } finally {
      setBusyKey(null);
    }
  };

  const handlePrepareFirstDraft = async (rec: DashboardReceivable) => {
    if (demoActive) {
      const firstName = rec.contact?.preferred_name || rec.contact?.first_name || '';
      const greeting = firstName ? `Bonjour ${firstName},` : 'Bonjour,';
      const newDraft: DashboardDraftLog = {
        id: `demo-draft-${rec.id}`,
        workspace_id: workspace.id,
        receivable_id: rec.id,
        rule_id: null,
        cycle_key: rec.doc_type === 'QUOTE' ? 'QT_J+3' : 'INV_J0',
        trigger_type: 'MANUAL',
        recipient_email: rec.contact?.email_primary ?? 'client@exemple.fr',
        cc_emails: rec.contact?.email_cc ?? [],
        bcc_emails: [],
        subject_rendered:
          rec.doc_type === 'QUOTE'
            ? `Votre devis ${rec.doc_number} — ${workspace.company_name}`
            : `Rappel d’échéance — facture ${rec.doc_number}`,
        body_rendered: `${greeting}\n\n${
          rec.doc_type === 'QUOTE'
            ? `Avez-vous eu l’occasion de consulter notre devis ${rec.doc_number} (${formatMoney(rec.balance_due_cents, rec.currency, 'fr')}) ?`
            : `Sauf erreur de notre part, la facture ${rec.doc_number} (${formatMoney(rec.balance_due_cents, rec.currency, 'fr')}) est arrivée à échéance le ${formatDateISO(rec.due_date, 'fr')}.`
        }\n\nSi vous avez déjà effectué ce règlement, merci de répondre simplement à ce message pour nous en informer.\n\n${workspace.signature_text || 'Bien cordialement,'}`,
        scheduled_for: todayISO,
        resend_message_id: null,
        status: 'DRAFT_REVIEW',
        skip_reason: null,
        error_message: null,
        approved_at: null,
        approved_by: null,
        sent_at: null,
        delivered_at: null,
        opened_at: null,
        bounced_at: null,
        created_at: new Date().toISOString(),
        receivable: rec,
      };
      setDraftLogs((prev) => [newDraft, ...prev]);
      setDetailEntryKey(`draft:${newDraft.id}`);
      demoNotify(`1re relance préparée pour ${rec.doc_number}`);
      return;
    }

    setBusyKey(`rec:${rec.id}`);
    try {
      const res = await fetch(`/api/receivables/${rec.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'PREPARE_FIRST_DRAFT' }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Impossible de préparer la relance.');
        return;
      }
      toast.success('1re relance préparée dans « À approuver aujourd’hui ».');
      router.refresh();
    } catch {
      toast.error('Erreur réseau.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleApproveDrafts = async (logIds: string[]) => {
    if (!logIds.length) return;
    if (demoActive) {
      const targetLogs = draftLogs.filter((d) => logIds.includes(d.id));
      setDraftLogs((prev) => prev.filter((d) => !logIds.includes(d.id)));
      setSelectedKeys((prev) => prev.filter((k) => !logIds.includes(k.replace('draft:', ''))));
      setLocalFollowups((prev) => {
        const next = { ...prev };
        for (const l of targetLogs) {
          if (!l.receivable_id) continue;
          const cur = next[l.receivable_id] ?? { sentCount: 0, lastSentAt: null };
          next[l.receivable_id] = {
            sentCount: cur.sentCount + 1,
            lastSentAt: new Date().toISOString(),
          };
        }
        return next;
      });
      setHandledTodayCount((c) => c + logIds.length);
      demoNotify(
        `${logIds.length} ${logIds.length > 1 ? 'relances approuvées' : 'relance approuvée'}`
      );
      return;
    }

    setBatchBusy(true);
    try {
      const res = await fetch('/api/receivables/approve-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: logIds.map((logId) => ({
            logId,
            emailConnectionId: draftConnOverrides[logId] ?? undefined,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Échec de l’envoi groupé.');
        return;
      }
      const sentCount = (json.results as Array<{ status: string }>).filter((r) => r.status === 'SENT').length;
      setHandledTodayCount((c) => c + sentCount);
      setSelectedKeys([]);
      toast.success(
        `${sentCount} ${sentCount > 1 ? 'relances approuvées et envoyées' : 'relance approuvée et envoyée'}\u00A0!`
      );
      router.refresh();
    } catch {
      toast.error('Erreur réseau.');
    } finally {
      setBatchBusy(false);
    }
  };

  const handleMarkExternalSent = async (
    logId: string,
    subjectOverride?: string,
    bodyOverride?: string
  ) => {
    if (demoActive) {
      const target = draftLogs.find((d) => d.id === logId);
      setDraftLogs((prev) => prev.filter((d) => d.id !== logId));
      setSelectedKeys((prev) => prev.filter((k) => k !== `draft:${logId}`));
      if (target?.receivable_id) {
        const recId = target.receivable_id;
        setLocalFollowups((prev) => {
          const cur = prev[recId] ?? { sentCount: 0, lastSentAt: null };
          return {
            ...prev,
            [recId]: {
              sentCount: cur.sentCount + 1,
              lastSentAt: new Date().toISOString(),
            },
          };
        });
      }
      setHandledTodayCount((c) => c + 1);
      if (editingDraft?.id === logId) setEditingDraft(null);
      demoNotify('Relance enregistrée comme envoyée depuis votre messagerie externe');
      return;
    }

    setBatchBusy(true);
    try {
      const res = await fetch('/api/receivables/approve-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'MARK_EXTERNAL_SENT',
          logId,
          subjectOverride,
          bodyOverride,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Impossible d’enregistrer cet envoi manuel.');
        return;
      }
      setDraftLogs((prev) => prev.filter((d) => d.id !== logId));
      setSelectedKeys((prev) => prev.filter((k) => k !== `draft:${logId}`));
      setHandledTodayCount((c) => c + 1);
      if (editingDraft?.id === logId) setEditingDraft(null);
      toast.success('Envoi externe enregistré dans l’historique\u00A0!');
      router.refresh();
    } catch {
      toast.error('Erreur réseau.');
    } finally {
      setBatchBusy(false);
    }
  };

  const handleDiscardDraft = async (logId: string) => {
    if (demoActive) {
      setDraftLogs((prev) => prev.filter((d) => d.id !== logId));
      setSelectedKeys((prev) => prev.filter((k) => k !== `draft:${logId}`));
      demoNotify('Relance ignorée');
      return;
    }
    setBatchBusy(true);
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
      setSelectedKeys((prev) => prev.filter((k) => k !== `draft:${logId}`));
      toast.success('Relance ignorée.');
      router.refresh();
    } finally {
      setBatchBusy(false);
    }
  };

  const handleSaveEditedDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDraft) return;
    if (demoActive) {
      const recId = editingDraft.receivable_id;
      setDraftLogs((prev) => prev.filter((d) => d.id !== editingDraft.id));
      setSelectedKeys((prev) => prev.filter((k) => k !== `draft:${editingDraft.id}`));
      if (recId) {
        setLocalFollowups((prev) => {
          const cur = prev[recId] ?? { sentCount: 0, lastSentAt: null };
          return {
            ...prev,
            [recId]: {
              sentCount: cur.sentCount + 1,
              lastSentAt: new Date().toISOString(),
            },
          };
        });
      }
      setHandledTodayCount((c) => c + 1);
      setEditingDraft(null);
      demoNotify('Relance personnalisée simulée');
      return;
    }
    setBatchBusy(true);
    try {
      const res = await fetch('/api/receivables/approve-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: [
            {
              logId: editingDraft.id,
              emailConnectionId: editConnId ?? undefined,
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
      setHandledTodayCount((c) => c + 1);
      setEditingDraft(null);
      toast.success('Relance personnalisée envoyée\u00A0!');
      router.refresh();
    } finally {
      setBatchBusy(false);
    }
  };

  // Bulk actions from floating bar
  const selectedEntries = useMemo(
    () => allEntries.filter((e) => selectedKeys.includes(e.key)),
    [allEntries, selectedKeys]
  );
  const selectedDraftLogIds = useMemo(
    () => selectedEntries.filter((e) => e.draft).map((e) => e.draft!.id),
    [selectedEntries]
  );

  const handleBulkSnooze = async () => {
    if (!selectedEntries.length) return;
    setBatchBusy(true);
    try {
      for (const entry of selectedEntries) {
        await handleReceivableAction(
          entry.receivable,
          { action: 'SNOOZE', days: 7 },
          `${entry.receivable.doc_number} reporté de 7 jours`,
          false
        );
      }
      setSelectedKeys([]);
    } finally {
      setBatchBusy(false);
    }
  };

  const handleBulkMarkPaid = async () => {
    if (!selectedEntries.length) return;
    setBatchBusy(true);
    try {
      for (const entry of selectedEntries) {
        const isInv = entry.receivable.doc_type === 'INVOICE';
        await handleReceivableAction(
          entry.receivable,
          { action: 'RESOLVE', newStatus: isInv ? 'PAID' : 'WON' },
          `${entry.receivable.doc_number} soldé`,
          false
        );
      }
      setSelectedKeys([]);
    } finally {
      setBatchBusy(false);
    }
  };

  const handleContactSaved = (updated: ContactRow) => {
    setReceivables((prev) =>
      prev.map((r) => (r.contact_id === updated.id ? { ...r, contact: updated } : r))
    );
    setDraftLogs((prev) =>
      prev.map((d) =>
        d.receivable && d.receivable.contact_id === updated.id
          ? { ...d, receivable: { ...d.receivable, contact: updated } }
          : d
      )
    );
  };

  const visibleEntries = useMemo(() => {
    const out: ToDoEntry[] = [];
    for (const sec of sectionsMeta) {
      if (collapsedSections[sec.id]) continue;
      for (const e of filteredAndSorted) {
        if (e.section === sec.id) out.push(e);
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredAndSorted, collapsedSections]);

  useEffect(() => {
    if (!openMenuKey) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-todo-menu]')) return;
      setOpenMenuKey(null);
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [openMenuKey]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (openMenuKey) {
          setOpenMenuKey(null);
          return;
        }
        if (editingDraft) {
          setEditingDraft(null);
          return;
        }
        if (detailEntryKey) {
          setDetailEntryKey(null);
          return;
        }
      }
      if (editingDraft || contextContact) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (visibleEntries.length === 0) return;

      const key = e.key.toLowerCase();
      const currentIdx = focusedKey ? visibleEntries.findIndex((x) => x.key === focusedKey) : -1;

      if (key === 'j' || e.key === 'ArrowDown') {
        e.preventDefault();
        const nextIdx = currentIdx < visibleEntries.length - 1 ? currentIdx + 1 : 0;
        setFocusedKey(visibleEntries[nextIdx].key);
        return;
      }
      if (key === 'k' || e.key === 'ArrowUp') {
        e.preventDefault();
        const prevIdx = currentIdx > 0 ? currentIdx - 1 : visibleEntries.length - 1;
        setFocusedKey(visibleEntries[prevIdx].key);
        return;
      }

      const activeEntry = currentIdx >= 0 ? visibleEntries[currentIdx] : visibleEntries[0];
      if (!activeEntry) return;

      if (e.key === ' ') {
        e.preventDefault();
        setFocusedKey(activeEntry.key);
        setDetailEntryKey((prev) => (prev === activeEntry.key ? null : activeEntry.key));
        return;
      }
      if (key === 'r') {
        e.preventDefault();
        setFocusedKey(activeEntry.key);
        void handleReceivableAction(
          activeEntry.receivable,
          { action: 'SNOOZE', days: 7 },
          `${activeEntry.receivable.doc_number} reporté de 7 jours`,
          true
        );
        return;
      }
      if (key === 'p') {
        e.preventDefault();
        setFocusedKey(activeEntry.key);
        const isInv = activeEntry.receivable.doc_type === 'INVOICE';
        void handleReceivableAction(
          activeEntry.receivable,
          { action: 'RESOLVE', newStatus: isInv ? 'PAID' : 'WON' },
          isInv
            ? `${activeEntry.receivable.doc_number} marquée payée — relances stoppées`
            : `${activeEntry.receivable.doc_number} marqué accepté`,
          true
        );
        return;
      }
      if (key === 'e' && activeEntry.draft) {
        e.preventDefault();
        const pb =
          (activeEntry.receivable.playbook_id
            ? playbookMap.get(activeEntry.receivable.playbook_id)
            : undefined) ?? playbookByType.get(DOC_TYPE_TO_PLAYBOOK[activeEntry.receivable.doc_type]);
        const effConn =
          draftConnOverrides[activeEntry.draft.id] !== undefined
            ? draftConnOverrides[activeEntry.draft.id]
            : activeEntry.draft.email_connection_id ?? pb?.email_connection_id ?? null;
        setFocusedKey(activeEntry.key);
        setEditingDraft(activeEntry.draft);
        setEditSubject(activeEntry.draft.subject_rendered);
        setEditBody(activeEntry.draft.body_rendered ?? '');
        setEditConnId(effConn);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const countLabel = (n: number) => `${n}\u00A0${n > 1 ? 'sélectionnées' : 'sélectionnée'}`;

  return (
    <div className="space-y-6 pb-20">
      {/* Real Trial Banner (automatically hidden when isDemoMode === true) */}
      <TrialBanner
        planTier={workspace.plan_tier}
        stripeStatus={workspace.stripe_subscription_status}
        trialStartedAt={workspace.trial_started_at}
        trialEndsAt={workspace.trial_ends_at}
        isDemoMode={demoActive}
      />

      {/* Interactive Onboarding Checklist */}
      <OnboardingChecklist
        workspace={workspace}
        hasCustomEmailOrVerifiedReplyTo={hasCustomEmailOrVerifiedReplyTo}
        hasAnyDocument={hasAnyDocument}
        hasSentReminder={hasSentReminder}
        isDemoMode={demoActive}
      />

      {/* Page Header & Daily Progress */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
              Tableau de bord
            </h1>
            <HelpTip
              title="File d’actions priorisées"
              description="Traitez d’abord les réponses clients à vérifier, puis les dossiers jamais relancés et les départs Co-pilote. Raccourcis : ↑↓ / J K naviguer, Espace déplier, R reporter +7 j, P payée, E modifier."
              guideHref="/aide"
            />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2.5 text-sm text-[var(--ink-secondary)]">
            <span>File d’actions priorisées</span>
            <SmartTooltip
              content="Protection anti-doublon : toute réponse client détectée place automatiquement le dossier en À vérifier pour stopper les relances."
              clickToToggle
            >
              <span className="inline-flex cursor-help items-center gap-1.5 rounded-full border border-[#1F7A54]/30 bg-[#ECF6F1] px-2.5 py-0.5 text-xs font-semibold text-[#1F5E42]">
                <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.6} />
                Anti-doublon actif
              </span>
            </SmartTooltip>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-3 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                Aujourd’hui
              </div>
              <div className="tabular-nums text-xs font-semibold text-[var(--ink-primary)]">
                {handledTodayCount} / {dailyTotal} traitées
              </div>
            </div>
            <div className="h-[3px] w-24 overflow-hidden rounded-full bg-[var(--bg-canvas)]">
              <div
                className="h-full rounded-full bg-[var(--brand-accent)] transition-all duration-200 ease-out"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <Link
            href="/import"
            className="inline-flex items-center gap-2 rounded-[6px] bg-[var(--brand-accent)] px-4 py-2 text-xs font-semibold text-[var(--brand-accent-ink)] transition-colors hover:bg-[var(--brand-accent-hover)]"
          >
            <FileUp className="h-4 w-4" strokeWidth={1.6} />
            Importer (PDF / CSV)
          </Link>
        </div>
      </div>

      {/* 3 Primary KPI Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-secondary)]">
              En retard
            </span>
            <SmartTooltip
              content="Somme des soldes restants sur les factures échues en attente de règlement."
              clickToToggle
            >
              <button
                type="button"
                aria-label="Règle de calcul En retard"
                className="text-[var(--ink-muted)] hover:text-[var(--brand-accent-text)]"
              >
                <Info className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            </SmartTooltip>
          </div>
          <div className="mt-2 tabular-nums text-3xl font-bold tracking-tight text-[var(--ink-primary)]">
            <AnimatedCounter value={kpis.overdueInvoicesCents} format={(v) => formatMoney(v, currency, 'fr')} />
          </div>
        </div>

        <div className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-secondary)]">
              Devis en jeu
            </span>
            <SmartTooltip
              content="Montant total des devis dormants, leads et suivis post-RDV encore ouverts."
              clickToToggle
            >
              <button
                type="button"
                aria-label="Règle de calcul Devis en jeu"
                className="text-[var(--ink-muted)] hover:text-[var(--brand-accent-text)]"
              >
                <Info className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            </SmartTooltip>
          </div>
          <div className="mt-2 tabular-nums text-3xl font-bold tracking-tight text-[var(--ink-primary)]">
            <AnimatedCounter value={kpis.quotesAndLeadsCents} format={(v) => formatMoney(v, currency, 'fr')} />
          </div>
        </div>

        <div className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#1F5E42]">
              Récupéré
            </span>
            <SmartTooltip
              content="Cumul des factures réglées et devis acceptés après au moins une relance Avelonn Recover."
              clickToToggle
            >
              <button
                type="button"
                aria-label="Règle de calcul Récupéré"
                className="text-[#1F5E42] hover:text-[#1F5E42]"
              >
                <Info className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            </SmartTooltip>
          </div>
          <div className="mt-2 tabular-nums text-3xl font-bold tracking-tight text-[#1F5E42]">
            <AnimatedCounter value={kpis.recoveredCents} format={(v) => formatMoney(v, currency, 'fr')} />
          </div>
        </div>
      </div>

      {/* 3 Non-Reminded Sub-Counters */}
      <div className="grid gap-3 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => setFocusFilter('UNREMINDED')}
          className={`flex items-center justify-between rounded-[6px] border px-4 py-3 text-left transition-colors ${
            focusFilter === 'UNREMINDED'
              ? 'border-[#D97706] bg-[#FDF6E9]'
              : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#8A5300]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" />
              Factures jamais relancées
            </div>
            <div className="mt-1 tabular-nums text-base font-bold text-[var(--ink-primary)]">
              {kpis.unremindedInvoicesCount} · {formatMoney(kpis.unremindedInvoicesCents, currency, 'fr')}
            </div>
          </div>
          <span className="rounded-[5px] bg-[#FDF6E9] px-2 py-1 text-xs font-semibold text-[#8A5300]">
            Voir
          </span>
        </button>

        <button
          type="button"
          onClick={() => setFocusFilter('UNREMINDED')}
          className={`flex items-center justify-between rounded-[6px] border px-4 py-3 text-left transition-colors ${
            focusFilter === 'UNREMINDED'
              ? 'border-[#D97706] bg-[#FDF6E9]'
              : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#8A5300]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" />
              Devis jamais relancés
            </div>
            <div className="mt-1 tabular-nums text-base font-bold text-[var(--ink-primary)]">
              {kpis.unremindedQuotesCount} · {formatMoney(kpis.unremindedQuotesCents, currency, 'fr')}
            </div>
          </div>
          <span className="rounded-[5px] bg-[#FDF6E9] px-2 py-1 text-xs font-semibold text-[#8A5300]">
            Voir
          </span>
        </button>

        <button
          type="button"
          onClick={() => setFocusFilter('ALL')}
          className="flex items-center justify-between rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 text-left transition-colors hover:bg-[var(--bg-hover)]"
        >
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-accent-text)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand-accent)]" />
              Relances sans réponse
            </div>
            <div className="mt-1 tabular-nums text-base font-bold text-[var(--ink-primary)]">
              {kpis.activeNoReplyCount} · {formatMoney(kpis.activeNoReplyCents, currency, 'fr')}
            </div>
          </div>
          <span className="rounded-[5px] bg-[var(--brand-accent-soft)] px-2 py-1 text-xs font-semibold text-[var(--brand-accent-text)]">
            Suivi
          </span>
        </button>
      </div>

      {/* Zero-State for completely blank real accounts */}
      {receivables.length === 0 && draftLogs.length === 0 ? (
        <div className="rounded-[6px] border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] p-10 text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--brand-accent-text)]">
            <FilePlus2 className="h-5 w-5" strokeWidth={1.5} />
          </div>
          <h2 className="mt-3 text-base font-bold text-[var(--ink-primary)]">
            Aucun dossier en cours
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-[var(--ink-secondary)]">
            Déposez un PDF ou créez un document pour démarrer vos relances.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <Link
              href="/import"
              className="inline-flex items-center gap-2 rounded-[5px] bg-[var(--brand-accent)] px-4 py-2 text-xs font-semibold text-[var(--brand-accent-ink)] hover:bg-[var(--brand-accent-hover)]"
            >
              <FileUp className="h-4 w-4" strokeWidth={1.5} />
              Importer un PDF
            </Link>
            <Link
              href="/quick-docs"
              className="inline-flex items-center gap-2 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
            >
              Créer un devis ou une facture
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Filters & Sort Toolbar */}
          <div className="space-y-3 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'ALL', label: 'Tout' },
                    { id: 'UNREMINDED', label: 'Non relancés' },
                    { id: 'TO_APPROVE', label: 'À approuver' },
                    { id: 'OVERDUE', label: 'En retard' },
                    { id: 'CALLS', label: 'Appels' },
                    { id: 'REVIEW', label: 'À vérifier' },
                  ] as Array<{ id: FocusFilter; label: string }>
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setFocusFilter(pill.id)}
                    className={`rounded-[5px] px-3 py-1.5 text-xs font-semibold transition-colors ${
                      focusFilter === pill.id
                        ? 'bg-[var(--ink-primary)] text-white'
                        : 'border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
              <span className="hidden items-center gap-1.5 text-xs text-[var(--ink-muted)] lg:inline-flex">
                <kbd className="rounded-[3px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-1 py-0.5 font-mono text-xs">
                  J/K
                </kbd>
                <span>naviguer</span>
                <kbd className="rounded-[3px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-1 py-0.5 font-mono text-xs">
                  Espace
                </kbd>
                <span>aperçu</span>
                <kbd className="rounded-[3px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-1 py-0.5 font-mono text-xs">
                  P
                </kbd>
                <span>payée</span>
              </span>
            </div>

            <div className="flex flex-col gap-2.5 md:flex-row md:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" strokeWidth={1.5} />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher par client, email ou n° (ex. FA-2026-048)…"
                  className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] py-2 pl-9 pr-3 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
                />
              </div>

              <select
                value={playbookFilter}
                onChange={(e) => setPlaybookFilter(e.target.value)}
                aria-label="Filtrer par playbook"
                className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--ink-primary)]"
              >
                <option value="ALL">Tous les playbooks</option>
                {playbooks.map((pb) => (
                  <option key={pb.id} value={pb.id}>
                    {formatPlaybookLabel(pb.playbook_type, 'fr')}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1.5">
                <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--ink-muted)]" strokeWidth={1.5} />
                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  aria-label="Trier les actions"
                  className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--ink-primary)]"
                >
                  <option value="PRIORITY">Tri : Priorité</option>
                  <option value="AMOUNT_DESC">Tri : Montant décroissant</option>
                  <option value="OLDEST">Tri : Plus ancien</option>
                  <option value="UNREMINDED_FIRST">Tri : Jamais relancés d’abord</option>
                </select>
              </div>
            </div>
          </div>

          {/* Empty filtered state */}
          {filteredAndSorted.length === 0 ? (
            <div className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-10 text-center">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[#ECF6F1] text-[#1F5E42]">
                <Check className="h-5 w-5" strokeWidth={1.5} />
              </div>
              <h3 className="mt-3 text-base font-bold text-[var(--ink-primary)]">
                Tout est à jour pour aujourd’hui
              </h3>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                Aucune action pour ces filtres.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {focusFilter !== 'ALL' || searchQuery || playbookFilter !== 'ALL' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setFocusFilter('ALL');
                      setSearchQuery('');
                      setPlaybookFilter('ALL');
                    }}
                    className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    Réinitialiser les filtres
                  </button>
                ) : null}
                <Link
                  href="/import"
                  className="rounded-[5px] bg-[var(--brand-accent)] px-4 py-2 text-xs font-semibold text-[var(--brand-accent-ink)] hover:bg-[var(--brand-accent-hover)]"
                >
                  Importer un document
                </Link>
              </div>
            </div>
          ) : (
            /* 5 Collapsible Priority Sections */
            <div className="space-y-4">
              {sectionsMeta.map((sec) => {
                const items = filteredAndSorted.filter((e) => e.section === sec.id);
                if (items.length === 0) return null;

                const sectionTotalCents = items.reduce(
                  (acc, it) => acc + toReportingCents(it.receivable.balance_due_cents, it.receivable.fx_rate_micro),
                  0
                );
                const isCollapsed = Boolean(collapsedSections[sec.id]);

                return (
                  <section
                    key={sec.id}
                    className={`rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] ${sec.borderClass}`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSection(sec.id)}
                      className={`flex w-full flex-wrap items-center justify-between gap-3 bg-[var(--bg-canvas)] px-5 py-3 text-left transition-colors hover:bg-[var(--bg-hover)] ${
                        isCollapsed ? 'rounded-[6px]' : 'rounded-t-[6px]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className={`h-1.5 w-1.5 rounded-full ${sec.dotClass}`} />
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-[var(--ink-primary)]">{sec.title}</span>
                            <span className="rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 tabular-nums text-xs font-semibold text-[var(--ink-primary)]">
                              {items.length}
                            </span>
                          </div>
                          <p className="text-xs text-[var(--ink-secondary)]">{sec.subtitle}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="tabular-nums text-sm font-bold text-[var(--ink-primary)]">
                          {formatMoney(sectionTotalCents, currency, 'fr')}
                        </span>
                        {isCollapsed ? (
                          <ChevronDown className="h-4 w-4 text-[var(--ink-secondary)]" strokeWidth={1.5} />
                        ) : (
                          <ChevronUp className="h-4 w-4 text-[var(--ink-secondary)]" strokeWidth={1.5} />
                        )}
                      </div>
                    </button>

                    {!isCollapsed && (
                      <div className="divide-y divide-[var(--border-hairline)]">
                        <AnimatePresence initial={false}>
                          {items.map((entry) => {
                            const rec = entry.receivable;
                            const draft = entry.draft;
                            const problemLog = problemLogsByReceivable[rec.id];
                            const followupBadge = getFollowupStatusBadge(
                              rec,
                              entry.sentCount,
                              entry.maxAttempts,
                              Boolean(draft),
                              Boolean(problemLog)
                            );
                            const isChecked = selectedKeys.includes(entry.key);
                            const isBusy = busyKey === entry.key || busyKey === `rec:${rec.id}`;
                            const isInvoice = rec.doc_type === 'INVOICE';
                            const contactName = rec.contact?.display_name || 'Contact sans nom';
                            const preferredName = rec.contact?.preferred_name || rec.contact?.first_name;
                            const matchedPlaybook =
                              (rec.playbook_id ? playbookMap.get(rec.playbook_id) : undefined) ??
                              playbookByType.get(DOC_TYPE_TO_PLAYBOOK[rec.doc_type]);
                            const effectiveDraftConnId = draft
                              ? draftConnOverrides[draft.id] !== undefined
                                ? draftConnOverrides[draft.id]
                                : draft.email_connection_id ?? matchedPlaybook?.email_connection_id ?? null
                              : null;
                            const draftSenderInfo = resolveEffectiveSenderInfo({
                              workspace,
                              connections: emailConnections,
                              selectedConnectionId: effectiveDraftConnId,
                            });

                            const isFocusedRow = focusedKey === entry.key;
                            const isMenuOpen = openMenuKey === entry.key;
                            const hasEmailAlert = Boolean(rec.contact?.email_bounced || problemLog);

                            return (
                              <motion.div
                                key={entry.key}
                                layout="position"
                                initial={{ opacity: 0, y: 4 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -4 }}
                                transition={{ duration: 0.18, ease: 'easeOut' }}
                                className={`px-4 py-3.5 transition-colors sm:px-5 ${
                                  isChecked
                                    ? 'bg-[var(--brand-accent-soft)]/70'
                                    : isFocusedRow
                                    ? 'bg-[var(--brand-accent-soft)]/35'
                                    : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)]'
                                }`}
                              >
                                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                  {/* Left: Checkbox + Client/Ref + 1 Status Pill (+ critical alert if any) */}
                                  <div className="flex min-w-0 items-center gap-3">
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() => toggleSelectKey(entry.key)}
                                      aria-label={`Sélectionner ${rec.doc_number}`}
                                      className="h-4 w-4 shrink-0 rounded-[3px] border-[var(--border-hairline)] accent-[var(--brand-accent)]"
                                    />

                                    <span className={`h-2 w-2 shrink-0 rounded-full ${sec.dotClass}`} />

                                    <div className="min-w-0 flex-1">
                                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                        <HoverCard
                                          trigger={
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setFocusedKey(entry.key);
                                                setDetailEntryKey(entry.key);
                                              }}
                                              className="inline-flex min-w-0 flex-wrap items-center gap-1.5 text-left transition-colors hover:text-[var(--brand-accent-text)]"
                                            >
                                              <span className="truncate text-[14px] font-semibold tracking-tight text-[var(--ink-primary)]">
                                                {contactName}
                                              </span>
                                              <span className="text-[var(--ink-muted)]">·</span>
                                              <span className="font-mono text-[13px] font-medium tabular-nums text-[var(--ink-secondary)]">
                                                {rec.doc_number}
                                              </span>
                                            </button>
                                          }
                                        >
                                          <div className="space-y-2 text-xs">
                                            <div className="flex items-start justify-between gap-2">
                                              <div>
                                                <div className="font-bold text-[var(--ink-primary)]">{contactName}</div>
                                                <div className="tabular-nums text-xs text-[var(--ink-muted)]">
                                                  {formatDocTypeLabel(rec.doc_type, 'fr')} {rec.doc_number} · Échéance{' '}
                                                  {formatDateISO(rec.due_date, 'fr')}
                                                </div>
                                              </div>
                                              <span className="tabular-nums font-bold text-[var(--ink-primary)]">
                                                {formatMoney(rec.balance_due_cents, rec.currency, 'fr')}
                                              </span>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-1.5">
                                              {preferredName && (
                                                <span className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 text-xs text-[var(--ink-secondary)]">
                                                  {preferredName} · {getToneLabel(rec.contact?.relation_tone)}
                                                </span>
                                              )}
                                            </div>
                                            {(rec.contact?.relationship_context || rec.context_note) && (
                                              <p className="border-t border-[var(--border-hairline)] pt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
                                                {rec.contact?.relationship_context || rec.context_note}
                                              </p>
                                            )}
                                          </div>
                                        </HoverCard>

                                        {/* Single unified status badge */}
                                        <span
                                          className={`inline-flex items-center gap-1.5 rounded-[5px] px-2 py-0.5 text-xs font-semibold ${followupBadge.className}`}
                                        >
                                          <span className={`h-1.5 w-1.5 rounded-full ${followupBadge.dotClass}`} />
                                          {followupBadge.label}
                                        </span>

                                        {/* Short critical alert only when bounced/error */}
                                        {hasEmailAlert && (
                                          <span className="inline-flex items-center gap-1 rounded-[5px] bg-[#FCEEEA] px-2 py-0.5 text-xs font-semibold text-[#9B2C2C]">
                                            <AlertCircle className="h-3 w-3 shrink-0" strokeWidth={1.7} />
                                            {rec.contact?.email_bounced ? 'Email invalide' : 'À contrôler'}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  {/* Right: Bold Amount € + 1 Primary Button + ⋯ Menu */}
                                  <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setFocusedKey(entry.key);
                                        setDetailEntryKey(entry.key);
                                      }}
                                      className="tabular-nums text-[15px] font-bold tracking-tight text-[var(--ink-primary)] hover:text-[var(--brand-accent-text)]"
                                    >
                                      {formatMoney(rec.balance_due_cents, rec.currency, 'fr')}
                                    </button>

                                    <div className="flex items-center gap-1.5">
                                      {/* Single Contextual Primary Action */}
                                      {entry.section === 'APPROVE' && draft ? (
                                        <SmartTooltip
                                          content={`De : ${draftSenderInfo.senderEmail} → À : ${draft.recipient_email}`}
                                        >
                                          <button
                                            type="button"
                                            disabled={batchBusy}
                                            onClick={() => void handleApproveDrafts([draft.id])}
                                            className="inline-flex items-center gap-1.5 rounded-[5px] bg-[var(--brand-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--brand-accent-ink)] transition-colors hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
                                          >
                                            <Send className="h-3.5 w-3.5" strokeWidth={1.6} />
                                            Approuver
                                          </button>
                                        </SmartTooltip>
                                      ) : entry.section === 'UNREMINDED' ? (
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() => void handlePrepareFirstDraft(rec)}
                                          className="inline-flex items-center gap-1.5 rounded-[5px] bg-[var(--brand-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--brand-accent-ink)] transition-colors hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
                                        >
                                          {isBusy ? (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                          ) : (
                                            <Sparkles className="h-3.5 w-3.5" strokeWidth={1.6} />
                                          )}
                                          Préparer
                                        </button>
                                      ) : entry.section === 'REVIEW' ? (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setFocusedKey(entry.key);
                                            setDetailEntryKey(entry.key);
                                          }}
                                          className="inline-flex items-center gap-1.5 rounded-[5px] bg-[var(--brand-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--brand-accent-ink)] transition-colors hover:bg-[var(--brand-accent-hover)]"
                                        >
                                          <UserCheck className="h-3.5 w-3.5" strokeWidth={1.6} />
                                          Vérifier
                                        </button>
                                      ) : entry.section === 'ESCALATION' ? (
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() =>
                                            void handleReceivableAction(
                                              rec,
                                              { action: 'CALL_DONE' },
                                              'Appel téléphonique enregistré.'
                                            )
                                          }
                                          className="inline-flex items-center gap-1.5 rounded-[5px] bg-[var(--brand-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--brand-accent-ink)] transition-colors hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
                                        >
                                          <PhoneCall className="h-3.5 w-3.5" strokeWidth={1.6} />
                                          Appel fait
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() => void handlePrepareFirstDraft(rec)}
                                          className="inline-flex items-center gap-1.5 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                                        >
                                          <Send className="h-3.5 w-3.5" strokeWidth={1.6} />
                                          Relancer
                                        </button>
                                      )}

                                      {/* Progressive Disclosure ⋯ Menu */}
                                      <div className="relative" data-todo-menu="true">
                                        <button
                                          type="button"
                                          aria-label={`Actions pour ${rec.doc_number}`}
                                          aria-expanded={isMenuOpen}
                                          onClick={() =>
                                            setOpenMenuKey((prev) => (prev === entry.key ? null : entry.key))
                                          }
                                          className={`inline-flex items-center justify-center rounded-[5px] border p-1.5 transition-colors ${
                                            isMenuOpen
                                              ? 'border-[var(--brand-accent)] bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]'
                                              : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]'
                                          }`}
                                        >
                                          <MoreHorizontal className="h-4 w-4" strokeWidth={1.6} />
                                        </button>

                                        <AnimatePresence>
                                          {isMenuOpen && (
                                            <motion.div
                                              initial={{ opacity: 0, scale: 0.97, y: -4 }}
                                              animate={{ opacity: 1, scale: 1, y: 0 }}
                                              exit={{ opacity: 0, scale: 0.97, y: -4 }}
                                              transition={{ duration: 0.14, ease: 'easeOut' }}
                                              className="absolute right-0 z-30 mt-1.5 w-56 origin-top-right rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 shadow-lg"
                                            >
                                              <button
                                                type="button"
                                                disabled={isBusy}
                                                onClick={() => {
                                                  setOpenMenuKey(null);
                                                  void handleReceivableAction(
                                                    rec,
                                                    { action: 'RESOLVE', newStatus: isInvoice ? 'PAID' : 'WON' },
                                                    isInvoice
                                                      ? `${rec.doc_number} marquée payée — relances stoppées`
                                                      : `${rec.doc_number} marqué accepté`,
                                                    true
                                                  );
                                                }}
                                                className="flex w-full items-center gap-2 rounded-[5px] px-2.5 py-2 text-left text-xs font-semibold text-[#1F5E42] hover:bg-[#ECF6F1]"
                                              >
                                                <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.6} />
                                                {isInvoice ? 'Marquer payée' : 'Marquer accepté'}
                                              </button>

                                              {draft && (
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    setOpenMenuKey(null);
                                                    setEditingDraft(draft);
                                                    setEditSubject(draft.subject_rendered);
                                                    setEditBody(draft.body_rendered ?? '');
                                                    setEditConnId(effectiveDraftConnId ?? null);
                                                  }}
                                                  className="flex w-full items-center gap-2 rounded-[5px] px-2.5 py-2 text-left text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                                                >
                                                  <Edit3 className="h-3.5 w-3.5 text-[var(--ink-secondary)]" strokeWidth={1.6} />
                                                  Modifier l’email
                                                </button>
                                              )}

                                              {entry.section === 'REVIEW' && (
                                                <button
                                                  type="button"
                                                  disabled={isBusy}
                                                  onClick={() => {
                                                    setOpenMenuKey(null);
                                                    void handleReceivableAction(
                                                      rec,
                                                      { action: 'RESOLVE', newStatus: isInvoice ? 'OVERDUE' : 'PENDING' },
                                                      'Dossier vérifié et remis en suivi normal.'
                                                    );
                                                  }}
                                                  className="flex w-full items-center gap-2 rounded-[5px] px-2.5 py-2 text-left text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                                                >
                                                  <UserCheck className="h-3.5 w-3.5 text-[var(--ink-secondary)]" strokeWidth={1.6} />
                                                  Reprendre le suivi normal
                                                </button>
                                              )}

                                              <button
                                                type="button"
                                                disabled={isBusy}
                                                onClick={() => {
                                                  setOpenMenuKey(null);
                                                  void handleReceivableAction(
                                                    rec,
                                                    { action: 'SNOOZE', days: 7 },
                                                    `${rec.doc_number} reporté de 7 jours`,
                                                    true
                                                  );
                                                }}
                                                className="flex w-full items-center gap-2 rounded-[5px] px-2.5 py-2 text-left text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                                              >
                                                <Clock className="h-3.5 w-3.5 text-[var(--ink-secondary)]" strokeWidth={1.6} />
                                                Reporter (+7&nbsp;j)
                                              </button>

                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setOpenMenuKey(null);
                                                  setFocusedKey(entry.key);
                                                  setDetailEntryKey(entry.key);
                                                }}
                                                className="flex w-full items-center gap-2 rounded-[5px] px-2.5 py-2 text-left text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                                              >
                                                <Mail className="h-3.5 w-3.5 text-[var(--ink-secondary)]" strokeWidth={1.6} />
                                                Voir la fiche détaillée
                                              </button>

                                              {rec.contact && (
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    setOpenMenuKey(null);
                                                    setContextContact(rec.contact);
                                                  }}
                                                  className="flex w-full items-center gap-2 rounded-[5px] px-2.5 py-2 text-left text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                                                >
                                                  <MessageSquare className="h-3.5 w-3.5 text-[var(--ink-secondary)]" strokeWidth={1.6} />
                                                  Contexte &amp; notes client
                                                </button>
                                              )}

                                              <div className="my-1 border-t border-[var(--border-hairline)]" />

                                              <button
                                                type="button"
                                                disabled={isBusy}
                                                onClick={() => {
                                                  setOpenMenuKey(null);
                                                  if (draft) {
                                                    void handleDiscardDraft(draft.id);
                                                  } else {
                                                    void handleReceivableAction(
                                                      rec,
                                                      { action: 'RESOLVE', newStatus: 'ARCHIVED' },
                                                      `${rec.doc_number} ignoré`,
                                                      true
                                                    );
                                                  }
                                                }}
                                                className="flex w-full items-center gap-2 rounded-[5px] px-2.5 py-2 text-left text-xs font-medium text-[#9B2C2C] hover:bg-[#FCEEEA]"
                                              >
                                                <EyeOff className="h-3.5 w-3.5" strokeWidth={1.6} />
                                                Ignorer
                                              </button>
                                            </motion.div>
                                          )}
                                        </AnimatePresence>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </motion.div>
                            );
                          })}
                        </AnimatePresence>
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Floating Multi-Select Bulk Action Bar */}
      <AnimatePresence>
        {selectedKeys.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 18 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="fixed bottom-5 left-1/2 z-40 flex -translate-x-1/2 flex-wrap items-center gap-2 rounded-[6px] border border-[var(--brand-accent)]/40 bg-[var(--ink-primary)] px-4 py-2.5 text-xs text-white"
          >
            <span className="tabular-nums font-bold">{countLabel(selectedKeys.length)}</span>
            <span className="text-[var(--ink-muted)]">·</span>

            {selectedDraftLogIds.length > 0 && (
              <button
                type="button"
                disabled={batchBusy}
                onClick={() => void handleApproveDrafts(selectedDraftLogIds)}
                className="inline-flex items-center gap-1 rounded-[5px] bg-[var(--brand-accent)] px-3 py-1 font-semibold text-[#FFFFFF] hover:bg-[#163B5F]"
              >
                <Send className="h-3 w-3" strokeWidth={1.5} />
                Approuver ({selectedDraftLogIds.length})
              </button>
            )}

            <button
              type="button"
              disabled={batchBusy}
              onClick={() => void handleBulkSnooze()}
              className="rounded-[5px] bg-white/10 px-3 py-1 font-semibold hover:bg-white/20"
            >
              Reporter (+7&nbsp;j)
            </button>

            <button
              type="button"
              disabled={batchBusy}
              onClick={() => void handleBulkMarkPaid()}
              className="rounded-[5px] bg-[#1F7A54] px-3 py-1 font-semibold text-[#FFFFFF] hover:bg-[#1F5E42]"
            >
              Payée
            </button>

            <button
              type="button"
              onClick={() => setSelectedKeys([])}
              className="rounded-[5px] px-2.5 py-1 text-[var(--ink-muted)] hover:text-[#FFFFFF]"
            >
              Désélectionner
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Contact Context & Familiarity Modal */}
      <ContactContextModal
        key={contextContact?.id ?? 'closed'}
        open={Boolean(contextContact)}
        contact={contextContact}
        isDemoMode={demoActive}
        onClose={() => setContextContact(null)}
        onSaved={handleContactSaved}
      />

      {/* Progressive Disclosure Slide-over Detail Drawer (220ms ease-out) */}
      <AnimatePresence>
        {detailEntry && (() => {
          const rec = detailEntry.receivable;
          const draft = detailEntry.draft;
          const problemLog = problemLogsByReceivable[rec.id];
          const docBadge = getDocumentStatusBadge(rec, todayISO);
          const followupBadge = getFollowupStatusBadge(
            rec,
            detailEntry.sentCount,
            detailEntry.maxAttempts,
            Boolean(draft),
            Boolean(problemLog)
          );
          const isInvoice = rec.doc_type === 'INVOICE';
          const contactName = rec.contact?.display_name || 'Contact sans nom';
          const preferredName = rec.contact?.preferred_name || rec.contact?.first_name;
          const matchedPlaybook =
            (rec.playbook_id ? playbookMap.get(rec.playbook_id) : undefined) ??
            playbookByType.get(DOC_TYPE_TO_PLAYBOOK[rec.doc_type]);
          const effectiveDraftConnId = draft
            ? draftConnOverrides[draft.id] !== undefined
              ? draftConnOverrides[draft.id]
              : draft.email_connection_id ?? matchedPlaybook?.email_connection_id ?? null
            : null;
          const isBusy = busyKey === detailEntry.key || busyKey === `rec:${rec.id}`;

          return (
            <div className="fixed inset-0 z-50 flex justify-end">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="fixed inset-0 bg-[#111018]/35"
                onClick={() => setDetailEntryKey(null)}
              />
              <motion.div
                initial={{ x: 36, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: 36, opacity: 0 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
                role="dialog"
                aria-modal="true"
                aria-label={`Détail ${rec.doc_number}`}
                className="relative z-10 flex h-full w-full max-w-xl flex-col justify-between border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6"
              >
                <div className="space-y-5 overflow-y-auto pr-1">
                  {/* Drawer Header */}
                  <div className="flex items-start justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                          {formatDocTypeLabel(rec.doc_type, 'fr')}
                        </span>
                        <span className="font-mono text-xs font-bold text-[var(--ink-primary)]">
                          {rec.doc_number}
                        </span>
                      </div>
                      <h2 className="mt-1 text-xl font-bold tracking-tight text-[var(--ink-primary)]">
                        {contactName}
                      </h2>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-[5px] px-2.5 py-0.5 text-xs font-semibold ${docBadge.className}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${docBadge.dotClass}`} />
                          {docBadge.label}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-[5px] px-2.5 py-0.5 text-xs font-semibold ${followupBadge.className}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${followupBadge.dotClass}`} />
                          {followupBadge.label}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <div className="text-right">
                        <div className="text-xs font-medium text-[var(--ink-muted)]">Solde dû</div>
                        <div className="tabular-nums text-xl font-bold tracking-tight text-[var(--ink-primary)]">
                          {formatMoney(rec.balance_due_cents, rec.currency, 'fr')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDetailEntryKey(null)}
                        aria-label="Fermer la fiche"
                        className="rounded-[5px] p-1 text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]"
                      >
                        <X className="h-5 w-5" strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>

                  {/* Critical bounce / reply notice */}
                  {(problemLog || rec.contact?.email_bounced) && (
                    <div className="flex items-start gap-2.5 rounded-[6px] border border-[#C24136]/30 bg-[#FCEEEA] p-3.5 text-xs font-medium text-[#9B2C2C]">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#9B2C2C]" strokeWidth={1.6} />
                      <div>
                        <div className="font-bold">Attention requise avant toute relance</div>
                        <p className="mt-0.5">
                          {problemLog?.error_message ||
                            'Adresse email en rebond ou réponse reçue — vérifiez le dossier.'}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Dates & Metadata */}
                  <div className="grid grid-cols-2 gap-3 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 text-xs sm:grid-cols-3">
                    <div>
                      <div className="text-xs font-semibold text-[var(--ink-muted)]">Échéance</div>
                      <div className="mt-0.5 tabular-nums font-semibold text-[var(--ink-primary)]">
                        {formatDateISO(rec.due_date, 'fr')}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-[var(--ink-muted)]">Dernière relance</div>
                      <div className="mt-0.5 tabular-nums font-semibold text-[var(--ink-primary)]">
                        {detailEntry.lastSentAt
                          ? formatDateISO(detailEntry.lastSentAt.slice(0, 10), 'fr')
                          : 'Aucune'}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-[var(--ink-muted)]">Prochaine action</div>
                      <div className="mt-0.5 tabular-nums font-semibold text-[var(--ink-primary)]">
                        {rec.next_action_at && !rec.reminders_paused
                          ? formatDateISO(rec.next_action_at, 'fr')
                          : 'En pause'}
                      </div>
                    </div>
                  </div>

                  {/* Familiarity, Tone, Tags & Context */}
                  <div className="space-y-3 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--ink-primary)]">
                        Contexte &amp; familiarité
                      </span>
                      {rec.contact && (
                        <button
                          type="button"
                          onClick={() => setContextContact(rec.contact)}
                          className="text-xs font-semibold text-[var(--brand-accent-text)] hover:underline"
                        >
                          Modifier le contexte
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {preferredName && (
                        <span className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 font-medium text-[var(--ink-primary)]">
                          Prénom : {preferredName}
                        </span>
                      )}
                      <span className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 font-medium text-[var(--ink-secondary)]">
                        {getToneLabel(rec.contact?.relation_tone)}
                      </span>
                      {draft?.cycle_key && (
                        <span className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 font-medium text-[var(--ink-secondary)]">
                          {formatCycleBadge(draft.cycle_key)}
                        </span>
                      )}
                      {(rec.contact?.tags ?? []).map((t) => (
                        <span
                          key={t}
                          className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-secondary)]"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                    {(rec.contact?.relationship_context || rec.context_note) && (
                      <p className="rounded-[5px] bg-[var(--bg-canvas)] p-3 text-xs leading-relaxed text-[var(--ink-secondary)]">
                        {rec.contact?.relationship_context || rec.context_note}
                      </p>
                    )}
                  </div>

                  {/* Draft Email Preview & External Sending */}
                  {draft && (
                    <div className="space-y-3 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
                      <SendTransparencyBanner
                        workspace={workspace}
                        connections={emailConnections}
                        selectedConnectionId={effectiveDraftConnId}
                        onChangeConnectionId={(cid) =>
                          setDraftConnOverrides((prev) => ({ ...prev, [draft.id]: cid }))
                        }
                        toEmail={draft.recipient_email}
                        isDemoMode={demoActive}
                        compact
                      />
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-bold text-[var(--ink-primary)]">
                          Objet : {draft.subject_rendered}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDraft(draft);
                            setEditSubject(draft.subject_rendered);
                            setEditBody(draft.body_rendered ?? '');
                            setEditConnId(effectiveDraftConnId ?? null);
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-accent-text)] hover:underline"
                        >
                          <Edit3 className="h-3.5 w-3.5" strokeWidth={1.5} />
                          Modifier
                        </button>
                      </div>
                      <p className="whitespace-pre-line rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-xs leading-relaxed text-[var(--ink-secondary)]">
                        {draft.body_rendered}
                      </p>
                      <ExternalSendControls
                        toEmail={draft.recipient_email}
                        subject={draft.subject_rendered}
                        body={draft.body_rendered ?? ''}
                        onMarkExternalSent={() => {
                          void handleMarkExternalSent(draft.id);
                          setDetailEntryKey(null);
                        }}
                        busy={batchBusy}
                        isDemoMode={demoActive}
                      />
                    </div>
                  )}
                </div>

                {/* Drawer Footer Quick Actions */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        void handleReceivableAction(
                          rec,
                          { action: 'RESOLVE', newStatus: isInvoice ? 'PAID' : 'WON' },
                          isInvoice
                            ? `${rec.doc_number} marquée payée — relances stoppées`
                            : `${rec.doc_number} marqué accepté`,
                          true
                        );
                        setDetailEntryKey(null);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#1F7A54] px-3.5 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#1F5E42]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.6} />
                      {isInvoice ? 'Marquer payée' : 'Marquer accepté'}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        void handleReceivableAction(
                          rec,
                          { action: 'SNOOZE', days: 7 },
                          `${rec.doc_number} reporté de 7 jours`,
                          true
                        );
                        setDetailEntryKey(null);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]"
                    >
                      <Clock className="h-3.5 w-3.5" strokeWidth={1.5} />
                      Reporter +7&nbsp;j
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        if (draft) {
                          void handleDiscardDraft(draft.id);
                        } else {
                          void handleReceivableAction(
                            rec,
                            { action: 'RESOLVE', newStatus: 'ARCHIVED' },
                            `${rec.doc_number} ignoré`,
                            true
                          );
                        }
                        setDetailEntryKey(null);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[#9B2C2C] hover:bg-[#FCEEEA]"
                    >
                      <EyeOff className="h-3.5 w-3.5" strokeWidth={1.5} />
                      Ignorer
                    </button>
                  </div>

                  {detailEntry.section === 'APPROVE' && draft ? (
                    <button
                      type="button"
                      disabled={batchBusy}
                      onClick={() => {
                        void handleApproveDrafts([draft.id]);
                        setDetailEntryKey(null);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-[5px] bg-[var(--brand-accent)] px-4 py-2 text-xs font-semibold text-[var(--brand-accent-ink)] hover:bg-[var(--brand-accent-hover)]"
                    >
                      <Send className="h-3.5 w-3.5" strokeWidth={1.6} />
                      Approuver &amp; envoyer
                    </button>
                  ) : detailEntry.section === 'REVIEW' ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        void handleReceivableAction(
                          rec,
                          { action: 'RESOLVE', newStatus: isInvoice ? 'OVERDUE' : 'PENDING' },
                          'Dossier vérifié et remis en suivi normal.'
                        );
                        setDetailEntryKey(null);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-[5px] bg-[var(--brand-accent)] px-4 py-2 text-xs font-semibold text-[var(--brand-accent-ink)] hover:bg-[var(--brand-accent-hover)]"
                    >
                      <UserCheck className="h-3.5 w-3.5" strokeWidth={1.6} />
                      Valider la vérification
                    </button>
                  ) : null}
                </div>
              </motion.div>
            </div>
          );
        })()}
      </AnimatePresence>

      {/* Draft Edit Drawer */}
      <AnimatePresence>
        {editingDraft && (() => {
          const editSender = resolveEffectiveSenderInfo({
            workspace,
            connections: emailConnections,
            selectedConnectionId: editConnId,
          });
          return (
            <div className="fixed inset-0 z-50 flex justify-end">
              <div
                className="fixed inset-0 bg-[#111018]/35"
                onClick={() => setEditingDraft(null)}
              />
              <motion.div
                variants={modalSurface}
                initial="hidden"
                animate="visible"
                exit="exit"
                className="relative z-10 flex h-full w-full max-w-xl flex-col justify-between border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6"
              >
                <form onSubmit={handleSaveEditedDraft} className="flex h-full flex-col justify-between">
                  <div className="space-y-4 overflow-y-auto pr-1">
                    <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
                      <h2 className="text-lg font-bold text-[var(--ink-primary)]">Modifier avant envoi</h2>
                      <button
                        type="button"
                        onClick={() => setEditingDraft(null)}
                        aria-label="Fermer"
                        className="rounded-[5px] p-1 text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]"
                      >
                        <X className="h-5 w-5" strokeWidth={1.5} />
                      </button>
                    </div>

                    <SendTransparencyBanner
                      workspace={workspace}
                      connections={emailConnections}
                      selectedConnectionId={editConnId}
                      onChangeConnectionId={setEditConnId}
                      toEmail={editingDraft.recipient_email}
                      isDemoMode={demoActive}
                    />

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Objet</label>
                      <input
                        required
                        value={editSubject}
                        onChange={(e) => setEditSubject(e.target.value)}
                        className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Message</label>
                      <textarea
                        required
                        rows={10}
                        value={editBody}
                        onChange={(e) => setEditBody(e.target.value)}
                        className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-sm leading-relaxed text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
                      />
                    </div>

                    <ExternalSendControls
                      toEmail={editingDraft.recipient_email}
                      subject={editSubject}
                      body={editBody}
                      onMarkExternalSent={() =>
                        handleMarkExternalSent(editingDraft.id, editSubject.trim(), editBody.trim())
                      }
                      busy={batchBusy}
                      isDemoMode={demoActive}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4">
                    {(!editSender.connection || editSender.connection.channel_type === 'PLATFORM') ? (
                      <Link
                        href="/settings#boites-mail"
                        className="text-xs font-semibold text-[var(--brand-accent-text)] hover:underline"
                      >
                        Connecter ma boîte mail
                      </Link>
                    ) : (
                      <span className="text-xs text-[var(--ink-muted)]">
                        {editSender.pill.label}
                      </span>
                    )}
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setEditingDraft(null)}
                        className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]"
                      >
                        Annuler
                      </button>
                      <button
                        type="submit"
                        disabled={batchBusy}
                        className="inline-flex items-center gap-2 rounded-[5px] bg-[var(--brand-accent)] px-4 py-2 text-xs font-semibold text-[var(--brand-accent-ink)] hover:bg-[var(--brand-accent-hover)]"
                      >
                        {batchBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Send className="h-3.5 w-3.5" strokeWidth={1.5} />
                        )}
                        {editSender.connection && editSender.connection.channel_type !== 'PLATFORM'
                          ? `Envoyer depuis ${editSender.senderEmail}`
                          : 'Envoyer via Avelonn'}
                      </button>
                    </div>
                  </div>
                </form>
              </motion.div>
            </div>
          );
        })()}
      </AnimatePresence>
    </div>
  );
}
