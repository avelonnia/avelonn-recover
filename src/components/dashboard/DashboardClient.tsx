'use client';

import { useCallback, useMemo, useState } from 'react';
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
  CalendarClock,
  SlidersHorizontal,
} from 'lucide-react';
import { toast } from 'sonner';
import { AnimatedCounter } from '@/components/ui/AnimatedCounter';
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
  className: string;
} {
  const daysDelta = diffDaysISO(rec.due_date, todayISO);
  if (rec.status === 'PAID' || rec.status === 'WON' || rec.status === 'CONVERTED') {
    return { label: rec.doc_type === 'INVOICE' ? 'Payée' : 'Accepté', className: 'bg-status-paid-bg text-status-paid' };
  }
  if (rec.amount_paid_cents > 0 && rec.balance_due_cents > 0) {
    return { label: 'Partiellement payée', className: 'bg-avelonn-amber-soft text-status-warn' };
  }
  if (rec.status === 'REPLIED' || rec.status === 'DISPUTED') {
    return { label: rec.status === 'DISPUTED' ? 'Litige signalé' : 'Réponse reçue', className: 'bg-rose-50 text-rose-700 border border-rose-200' };
  }
  if (rec.status === 'SNOOZED' || rec.reminders_paused) {
    return { label: 'En pause', className: 'bg-slate-100 text-slate-700' };
  }
  if (rec.status === 'STOPPED_MAX_ATTEMPTS') {
    return { label: 'Plafond atteint', className: 'bg-slate-800 text-white' };
  }
  if (rec.status === 'OVERDUE' || (rec.doc_type === 'INVOICE' && daysDelta > 0)) {
    return {
      label: daysDelta > 0 ? `En retard (+${daysDelta}\u00A0j)` : 'En retard',
      className: 'bg-rose-50 text-rose-700 border border-rose-200',
    };
  }
  if (rec.doc_type === 'QUOTE' && daysDelta > 0) {
    return {
      label: `Expiré (+${daysDelta}\u00A0j)`,
      className: 'bg-amber-50 text-amber-800 border border-amber-200',
    };
  }
  return { label: 'En attente', className: 'bg-slate-100 text-slate-700' };
}

function getFollowupStatusBadge(
  rec: DashboardReceivable,
  sentCount: number,
  maxAttempts: number,
  hasDraft: boolean,
  hasProblem: boolean
): { label: string; className: string } {
  if (hasProblem || rec.status === 'REPLIED' || rec.status === 'DISPUTED' || rec.contact?.email_bounced) {
    return {
      label: 'Réponse reçue — À vérifier',
      className: 'bg-rose-100 text-rose-800 border border-rose-200',
    };
  }
  if (rec.status === 'STOPPED_MAX_ATTEMPTS') {
    return {
      label: 'Escalade appel recommandée',
      className: 'bg-slate-900 text-white',
    };
  }
  if (rec.status === 'SNOOZED' && rec.snoozed_until) {
    return {
      label: `En pause jusqu’au ${formatDateISO(rec.snoozed_until, 'fr')}`,
      className: 'bg-slate-100 text-slate-600',
    };
  }
  if (rec.reminders_paused) {
    return { label: 'Relances en pause', className: 'bg-slate-100 text-slate-600' };
  }
  if (hasDraft && sentCount === 0) {
    return {
      label: `Jamais relancé · 0/${maxAttempts} · En attente d’approbation`,
      className: 'bg-avelonn-violet-soft text-avelonn-violet border border-avelonn-violet/25',
    };
  }
  if (hasDraft) {
    return {
      label: `Relance en attente d’approbation (${sentCount}/${maxAttempts})`,
      className: 'bg-avelonn-violet-soft text-avelonn-violet border border-avelonn-violet/25',
    };
  }
  if (sentCount === 0) {
    return {
      label: `Jamais relancé · 0/${maxAttempts}`,
      className: 'bg-amber-100 text-amber-900 border border-amber-300',
    };
  }
  return {
    label: `Relancé · ${sentCount}/${maxAttempts}`,
    className: 'bg-sky-50 text-sky-800 border border-sky-200',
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
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('PRIORITY');
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({
    WAITING: true,
  });

  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [expandedKeys, setExpandedKeys] = useState<string[]>([]);
  const [externalOpenKeys, setExternalOpenKeys] = useState<string[]>([]);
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
      title: 'Priorité haute — À vérifier / Réponses clients',
      subtitle: 'Réponses détectées, litiges ou adresses email invalides : envois suspendus automatiquement.',
      borderClass: 'border-l-4 border-l-rose-500',
      dotClass: 'bg-rose-500',
    },
    {
      id: 'UNREMINDED',
      title: 'Jamais relancés — Première action requise',
      subtitle: 'Documents émis ou échus sans aucune relance envoyée à ce jour.',
      borderClass: 'border-l-4 border-l-amber-500',
      dotClass: 'bg-amber-500',
    },
    {
      id: 'APPROVE',
      title: 'À approuver aujourd’hui',
      subtitle: 'Relances Co-pilote prêtes à partir dès votre validation en 1 clic.',
      borderClass: 'border-l-4 border-l-avelonn-violet',
      dotClass: 'bg-avelonn-violet',
    },
    {
      id: 'ESCALATION',
      title: 'Escalade téléphonique',
      subtitle: 'Plafond d’emails atteint sans réponse — un appel direct est recommandé.',
      borderClass: 'border-l-4 border-l-slate-800',
      dotClass: 'bg-slate-800',
    },
    {
      id: 'WAITING',
      title: 'En attente / Suivi programmé',
      subtitle: 'Dossiers déjà relancés en attente de la prochaine échéance ou mis en pause.',
      borderClass: 'border-l-4 border-l-slate-300',
      dotClass: 'bg-slate-400',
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

  const toggleExpandKey = (key: string) => {
    setExpandedKeys((prev) => (prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]));
  };

  const demoNotify = (actionText: string) => {
    toast.success(`${actionText} (Action simulée en mode Démo — passez à Solo / Pro pour l’activer sur vos vrais clients.)`);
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
      setExpandedKeys((prev) => [...prev, `draft:${newDraft.id}`]);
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
          <h1 className="text-2xl font-extrabold tracking-tight text-text-primary">
            Tableau de bord &amp; file d’actions
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Priorisez vos dossiers jamais relancés, approuvez les départs Co-pilote et suivez vos retours clients.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-3 rounded-2xl border border-border-subtle bg-white px-4 py-2 shadow-2xs">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                Progression du jour
              </div>
              <div className="text-xs font-bold text-text-primary">
                {handledTodayCount} / {dailyTotal} actions traitées aujourd’hui
              </div>
            </div>
            <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-avelonn-violet transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <Link
            href="/import"
            className="inline-flex items-center gap-2 rounded-full bg-avelonn-ink px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-avelonn-violet"
          >
            <FileUp className="h-4 w-4" />
            Importer (PDF / CSV)
          </Link>
        </div>
      </div>

      {/* Reassuring Reply Detection Banner */}
      <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs text-emerald-900">
        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
        <span>
          <strong>Protection anti-doublon :</strong> toute réponse client détectée place automatiquement le dossier en{' '}
          <span className="font-semibold">Réponse reçue — À vérifier</span> afin d’éviter toute relance après un paiement annoncé.
        </span>
      </div>

      {/* 3 Primary KPI Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-3xl border border-border-subtle bg-surface-card p-5 shadow-xs">
          <div className="text-xs font-semibold uppercase tracking-wide text-text-muted">En retard</div>
          <div className="mt-2 text-3xl font-extrabold tracking-tight text-text-primary">
            <AnimatedCounter value={kpis.overdueInvoicesCents} format={(v) => formatMoney(v, currency, 'fr')} />
          </div>
          <div className="mt-1 text-xs text-text-secondary">Factures échues en attente de règlement</div>
        </div>

        <div className="rounded-3xl border border-border-subtle bg-surface-card p-5 shadow-xs">
          <div className="text-xs font-semibold uppercase tracking-wide text-text-muted">
            Devis &amp; leads en jeu
          </div>
          <div className="mt-2 text-3xl font-extrabold tracking-tight text-text-primary">
            <AnimatedCounter value={kpis.quotesAndLeadsCents} format={(v) => formatMoney(v, currency, 'fr')} />
          </div>
          <div className="mt-1 text-xs text-text-secondary">Propositions commerciales et suivis RDV ouverts</div>
        </div>

        <div className="rounded-3xl border border-border-subtle bg-surface-card p-5 shadow-xs">
          <div className="text-xs font-semibold uppercase tracking-wide text-status-paid">
            Récupéré via Recover
          </div>
          <div className="mt-2 text-3xl font-extrabold tracking-tight text-status-paid">
            <AnimatedCounter value={kpis.recoveredCents} format={(v) => formatMoney(v, currency, 'fr')} />
          </div>
          <div className="mt-1 text-xs text-text-secondary">Factures payées et devis gagnés après suivi</div>
        </div>
      </div>

      {/* 3 Non-Reminded Sub-Counters */}
      <div className="grid gap-3 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => setFocusFilter('UNREMINDED')}
          className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-left transition ${
            focusFilter === 'UNREMINDED'
              ? 'border-amber-400 bg-amber-50'
              : 'border-border-subtle bg-white hover:border-amber-300'
          }`}
        >
          <div>
            <div className="text-xs font-semibold text-amber-900">Factures jamais relancées</div>
            <div className="mt-0.5 text-lg font-extrabold text-text-primary">
              {kpis.unremindedInvoicesCount} · {formatMoney(kpis.unremindedInvoicesCents, currency, 'fr')}
            </div>
          </div>
          <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900">
            Voir
          </span>
        </button>

        <button
          type="button"
          onClick={() => setFocusFilter('UNREMINDED')}
          className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-left transition ${
            focusFilter === 'UNREMINDED'
              ? 'border-amber-400 bg-amber-50'
              : 'border-border-subtle bg-white hover:border-amber-300'
          }`}
        >
          <div>
            <div className="text-xs font-semibold text-amber-900">Devis jamais relancés</div>
            <div className="mt-0.5 text-lg font-extrabold text-text-primary">
              {kpis.unremindedQuotesCount} · {formatMoney(kpis.unremindedQuotesCents, currency, 'fr')}
            </div>
          </div>
          <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900">
            Voir
          </span>
        </button>

        <button
          type="button"
          onClick={() => setFocusFilter('ALL')}
          className="flex items-center justify-between rounded-2xl border border-border-subtle bg-white px-4 py-3 text-left transition hover:border-sky-300"
        >
          <div>
            <div className="text-xs font-semibold text-sky-900">Relances en cours sans réponse</div>
            <div className="mt-0.5 text-lg font-extrabold text-text-primary">
              {kpis.activeNoReplyCount} · {formatMoney(kpis.activeNoReplyCents, currency, 'fr')}
            </div>
          </div>
          <span className="rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-800">
            Suivi
          </span>
        </button>
      </div>

      {/* Zero-State for completely blank real accounts */}
      {receivables.length === 0 && draftLogs.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border-subtle bg-surface-card p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-avelonn-violet-soft text-avelonn-violet">
            <FilePlus2 className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-text-primary">
            Votre espace Avelonn Recover est prêt
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-text-secondary">
            Importez votre première facture ou devis PDF (extraction IA Vision), ou créez un document dans Devis &amp; Factures pour démarrer vos relances.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link
              href="/import"
              className="inline-flex items-center gap-2 rounded-full bg-avelonn-ink px-5 py-2.5 text-xs font-semibold text-white hover:bg-avelonn-violet"
            >
              <FileUp className="h-4 w-4" />
              Importer un premier PDF
            </Link>
            <Link
              href="/quick-docs"
              className="inline-flex items-center gap-2 rounded-full border border-border-subtle bg-white px-5 py-2.5 text-xs font-semibold text-text-primary hover:bg-surface-hover"
            >
              Créer un devis ou une facture
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Filters & Sort Toolbar */}
          <div className="space-y-3 rounded-3xl border border-border-subtle bg-surface-card p-4 shadow-2xs">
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
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    focusFilter === pill.id
                      ? 'bg-avelonn-ink text-white'
                      : 'bg-surface-frame text-text-secondary hover:bg-surface-hover'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-2.5 md:flex-row md:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher par client, email ou n° (ex. FA-2026-048)…"
                  className="w-full rounded-xl border border-border-subtle bg-surface-frame py-2 pl-9 pr-3 text-xs text-text-primary outline-none focus:border-avelonn-violet"
                />
              </div>

              <select
                value={playbookFilter}
                onChange={(e) => setPlaybookFilter(e.target.value)}
                aria-label="Filtrer par playbook"
                className="rounded-xl border border-border-subtle bg-surface-frame px-3 py-2 text-xs font-medium text-text-primary"
              >
                <option value="ALL">Tous les playbooks</option>
                {playbooks.map((pb) => (
                  <option key={pb.id} value={pb.id}>
                    {formatPlaybookLabel(pb.playbook_type, 'fr')}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1.5">
                <SlidersHorizontal className="h-3.5 w-3.5 text-text-muted" />
                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  aria-label="Trier les actions"
                  className="rounded-xl border border-border-subtle bg-surface-frame px-3 py-2 text-xs font-medium text-text-primary"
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
            <div className="rounded-3xl border border-border-subtle bg-surface-card p-10 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <Check className="h-6 w-6" />
              </div>
              <h3 className="mt-3 text-base font-bold text-text-primary">
                Tout est à jour pour aujourd’hui
              </h3>
              <p className="mt-1 text-xs text-text-secondary">
                Aucune action ne correspond à vos filtres actuels.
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
                    className="rounded-full border border-border-subtle bg-white px-4 py-2 text-xs font-semibold text-text-primary"
                  >
                    Réinitialiser les filtres
                  </button>
                ) : null}
                <Link
                  href="/import"
                  className="rounded-full bg-avelonn-ink px-4 py-2 text-xs font-semibold text-white hover:bg-avelonn-violet"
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
                    className={`overflow-hidden rounded-3xl border border-border-subtle bg-surface-card shadow-2xs ${sec.borderClass}`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSection(sec.id)}
                      className="flex w-full flex-wrap items-center justify-between gap-3 bg-surface-frame/60 px-5 py-3.5 text-left transition hover:bg-surface-hover"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className={`h-2.5 w-2.5 rounded-full ${sec.dotClass}`} />
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-text-primary">{sec.title}</span>
                            <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-text-primary shadow-2xs">
                              {items.length}
                            </span>
                          </div>
                          <p className="text-xs text-text-secondary">{sec.subtitle}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-sm font-extrabold text-text-primary">
                          {formatMoney(sectionTotalCents, currency, 'fr')}
                        </span>
                        {isCollapsed ? (
                          <ChevronDown className="h-4 w-4 text-text-secondary" />
                        ) : (
                          <ChevronUp className="h-4 w-4 text-text-secondary" />
                        )}
                      </div>
                    </button>

                    {!isCollapsed && (
                      <div className="divide-y divide-border-subtle">
                        {items.map((entry) => {
                          const rec = entry.receivable;
                          const draft = entry.draft;
                          const problemLog = problemLogsByReceivable[rec.id];
                          const docBadge = getDocumentStatusBadge(rec, todayISO);
                          const followupBadge = getFollowupStatusBadge(
                            rec,
                            entry.sentCount,
                            entry.maxAttempts,
                            Boolean(draft),
                            Boolean(problemLog)
                          );
                          const isChecked = selectedKeys.includes(entry.key);
                          const isExpanded = expandedKeys.includes(entry.key);
                          const isExternalOpen = externalOpenKeys.includes(entry.key);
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

                          return (
                            <div
                              key={entry.key}
                              className={`p-4 transition sm:px-5 ${isChecked ? 'bg-avelonn-violet-soft/30' : 'bg-white'}`}
                            >
                              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                                {/* Left: checkbox + summary */}
                                <div className="flex items-start gap-3">
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() => toggleSelectKey(entry.key)}
                                    aria-label={`Sélectionner ${rec.doc_number}`}
                                    className="mt-1 h-4 w-4 rounded border-border-subtle accent-avelonn-violet"
                                  />

                                  <div className="min-w-0 space-y-1.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className={`h-2 w-2 rounded-full ${sec.dotClass}`} />
                                      <span className="text-sm font-extrabold text-text-primary">
                                        {formatDocTypeLabel(rec.doc_type, 'fr')} {rec.doc_number}
                                      </span>
                                      <span className="text-sm font-semibold text-text-secondary">
                                        · {contactName}
                                      </span>
                                      {preferredName && (
                                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-text-secondary">
                                          {preferredName} · {getToneLabel(rec.contact?.relation_tone)}
                                        </span>
                                      )}
                                    </div>

                                    {/* Distinct Document Badge + Follow-up Badge + Cycle */}
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${docBadge.className}`}>
                                        {docBadge.label}
                                      </span>
                                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${followupBadge.className}`}>
                                        {followupBadge.label}
                                      </span>
                                      {draft?.cycle_key && (
                                        <span className="rounded-full bg-surface-frame px-2.5 py-0.5 text-[11px] font-medium text-text-secondary">
                                          {formatCycleBadge(draft.cycle_key)}
                                        </span>
                                      )}
                                      {(rec.contact?.tags ?? []).map((t) => (
                                        <span
                                          key={t}
                                          className="rounded-full border border-border-subtle bg-white px-2 py-0.5 text-[10px] font-medium text-text-muted"
                                        >
                                          {t}
                                        </span>
                                      ))}
                                    </div>

                                    {/* Dates row */}
                                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-text-muted">
                                      <span>Échéance : {formatDateISO(rec.due_date, 'fr')}</span>
                                      {entry.lastSentAt && (
                                        <span>Dernière relance : {formatDateISO(entry.lastSentAt.slice(0, 10), 'fr')}</span>
                                      )}
                                      {rec.next_action_at && !rec.reminders_paused && (
                                        <span>Prochaine action : {formatDateISO(rec.next_action_at, 'fr')}</span>
                                      )}
                                    </div>

                                    {/* Relationship context or Problem alert */}
                                    {(problemLog || rec.contact?.email_bounced) && (
                                      <div className="flex items-center gap-1.5 text-xs font-medium text-rose-700">
                                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                        {problemLog?.error_message ||
                                          'Adresse email signalée en rebond ou réponse client reçue — vérifiez avant toute relance.'}
                                      </div>
                                    )}

                                    {(rec.contact?.relationship_context || rec.context_note) && (
                                      <p className="text-xs text-text-secondary">
                                        {rec.contact?.relationship_context || rec.context_note}
                                      </p>
                                    )}

                                    {/* Expandable draft email preview */}
                                    {draft && (
                                      <div className="mt-2 space-y-2.5 rounded-2xl border border-border-subtle bg-surface-frame p-3">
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
                                          <div className="text-xs font-semibold text-text-primary">
                                            Objet : {draft.subject_rendered}
                                          </div>
                                          <button
                                            type="button"
                                            onClick={() => toggleExpandKey(entry.key)}
                                            className="shrink-0 text-[11px] font-semibold text-avelonn-violet hover:underline"
                                          >
                                            {isExpanded ? 'Réduire' : 'Voir le message'}
                                          </button>
                                        </div>
                                        <p
                                          className={`whitespace-pre-line text-xs text-text-secondary ${
                                            isExpanded ? '' : 'line-clamp-2'
                                          }`}
                                        >
                                          {draft.body_rendered}
                                        </p>
                                        {(isExpanded || isExternalOpen) && (
                                          <ExternalSendControls
                                            toEmail={draft.recipient_email}
                                            subject={draft.subject_rendered}
                                            body={draft.body_rendered ?? ''}
                                            onMarkExternalSent={() => void handleMarkExternalSent(draft.id)}
                                            busy={batchBusy}
                                            isDemoMode={demoActive}
                                          />
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {/* Right: Amount + Action buttons */}
                                <div className="flex flex-col items-start gap-2.5 lg:items-end">
                                  <div className="text-lg font-extrabold text-text-primary">
                                    {formatMoney(rec.balance_due_cents, rec.currency, 'fr')}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-1.5 lg:justify-end">
                                    {/* Contextual Primary Action */}
                                    {entry.section === 'APPROVE' && draft ? (
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <button
                                          type="button"
                                          disabled={batchBusy}
                                          onClick={() => void handleApproveDrafts([draft.id])}
                                          className="inline-flex items-center gap-1.5 rounded-full bg-avelonn-ink px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-avelonn-violet disabled:opacity-60"
                                        >
                                          <Send className="h-3.5 w-3.5" />
                                          {draftSenderInfo.connection &&
                                          draftSenderInfo.connection.channel_type !== 'PLATFORM'
                                            ? `Envoyer depuis ${draftSenderInfo.senderEmail}`
                                            : 'Envoyer via Avelonn'}
                                        </button>
                                        {(!draftSenderInfo.connection ||
                                          draftSenderInfo.connection.channel_type === 'PLATFORM') && (
                                          <Link
                                            href="/settings#boites-mail"
                                            className="text-[11px] font-semibold text-avelonn-violet hover:underline"
                                          >
                                            Connecter ma boîte mail
                                          </Link>
                                        )}
                                      </div>
                                    ) : entry.section === 'UNREMINDED' ? (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => void handlePrepareFirstDraft(rec)}
                                        className="inline-flex items-center gap-1.5 rounded-full bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-700 disabled:opacity-60"
                                      >
                                        {isBusy ? (
                                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        ) : (
                                          <Sparkles className="h-3.5 w-3.5" />
                                        )}
                                        Préparer la 1re relance
                                      </button>
                                    ) : entry.section === 'REVIEW' ? (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() =>
                                          void handleReceivableAction(
                                            rec,
                                            { action: 'RESOLVE', newStatus: isInvoice ? 'OVERDUE' : 'PENDING' },
                                            'Dossier vérifié et remis en suivi normal.'
                                          )
                                        }
                                        className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60"
                                      >
                                        <UserCheck className="h-3.5 w-3.5" />
                                        Marquer vérifié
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
                                        className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-700 disabled:opacity-60"
                                      >
                                        <PhoneCall className="h-3.5 w-3.5" />
                                        Appel effectué
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => void handlePrepareFirstDraft(rec)}
                                        className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-white px-3 py-1.5 text-xs font-semibold text-text-primary hover:bg-surface-hover"
                                      >
                                        <Send className="h-3.5 w-3.5" />
                                        Relancer
                                      </button>
                                    )}

                                    {draft && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setExternalOpenKeys((prev) =>
                                              prev.includes(entry.key)
                                                ? prev.filter((k) => k !== entry.key)
                                                : [...prev, entry.key]
                                            )
                                          }
                                          className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-white px-2.5 py-1.5 text-xs font-semibold text-text-secondary hover:bg-surface-hover"
                                        >
                                          Messagerie externe
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingDraft(draft);
                                            setEditSubject(draft.subject_rendered);
                                            setEditBody(draft.body_rendered ?? '');
                                            setEditConnId(effectiveDraftConnId ?? null);
                                          }}
                                          className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-white px-2.5 py-1.5 text-xs font-semibold text-text-secondary hover:bg-surface-hover"
                                        >
                                          <Edit3 className="h-3.5 w-3.5" />
                                          Modifier
                                        </button>
                                      </>
                                    )}

                                    {rec.contact && (
                                      <button
                                        type="button"
                                        onClick={() => setContextContact(rec.contact)}
                                        className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-white px-2.5 py-1.5 text-xs font-semibold text-text-secondary hover:bg-surface-hover"
                                      >
                                        Contexte
                                      </button>
                                    )}

                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        void handleReceivableAction(
                                          rec,
                                          { action: 'RESOLVE', newStatus: isInvoice ? 'PAID' : 'WON' },
                                          isInvoice
                                            ? `${rec.doc_number} marquée payée — relances stoppées`
                                            : `${rec.doc_number} marqué accepté`,
                                          true
                                        )
                                      }
                                      className="inline-flex items-center gap-1 rounded-full bg-status-paid-bg px-2.5 py-1.5 text-xs font-semibold text-status-paid hover:brightness-95"
                                    >
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                      {isInvoice ? 'Marquer payée' : 'Accepté'}
                                    </button>

                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        void handleReceivableAction(
                                          rec,
                                          { action: 'SNOOZE', days: 3 },
                                          `${rec.doc_number} reporté de 3 jours`,
                                          true
                                        )
                                      }
                                      className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-white px-2.5 py-1.5 text-xs font-semibold text-text-secondary hover:bg-surface-hover"
                                    >
                                      <CalendarClock className="h-3.5 w-3.5" />
                                      +3&nbsp;j
                                    </button>

                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        void handleReceivableAction(
                                          rec,
                                          { action: 'SNOOZE', days: 7 },
                                          `${rec.doc_number} reporté de 7 jours`,
                                          true
                                        )
                                      }
                                      className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-white px-2.5 py-1.5 text-xs font-semibold text-text-secondary hover:bg-surface-hover"
                                    >
                                      <Clock className="h-3.5 w-3.5" />
                                      +7&nbsp;j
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
                                      }}
                                      className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-white px-2.5 py-1.5 text-xs font-semibold text-text-muted hover:text-text-primary"
                                    >
                                      <EyeOff className="h-3.5 w-3.5" />
                                      Ignorer
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })}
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
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            className="fixed bottom-5 left-1/2 z-40 flex -translate-x-1/2 flex-wrap items-center gap-2 rounded-full border border-slate-700 bg-avelonn-ink px-4 py-2.5 text-xs text-white shadow-2xl"
          >
            <span className="font-bold">{countLabel(selectedKeys.length)}</span>
            <span className="text-slate-400">·</span>

            {selectedDraftLogIds.length > 0 && (
              <button
                type="button"
                disabled={batchBusy}
                onClick={() => void handleApproveDrafts(selectedDraftLogIds)}
                className="inline-flex items-center gap-1 rounded-full bg-avelonn-violet px-3 py-1 font-semibold text-white hover:brightness-110"
              >
                <Send className="h-3 w-3" />
                Approuver &amp; envoyer ({selectedDraftLogIds.length})
              </button>
            )}

            <button
              type="button"
              disabled={batchBusy}
              onClick={() => void handleBulkSnooze()}
              className="rounded-full bg-white/10 px-3 py-1 font-semibold hover:bg-white/20"
            >
              Reporter (+7&nbsp;j)
            </button>

            <button
              type="button"
              disabled={batchBusy}
              onClick={() => void handleBulkMarkPaid()}
              className="rounded-full bg-emerald-600 px-3 py-1 font-semibold text-white hover:bg-emerald-500"
            >
              Marquer payée
            </button>

            <button
              type="button"
              onClick={() => setSelectedKeys([])}
              className="rounded-full px-2.5 py-1 text-slate-300 hover:text-white"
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
                className="fixed inset-0 bg-avelonn-ink/40 backdrop-blur-xs"
                onClick={() => setEditingDraft(null)}
              />
              <motion.div
                variants={modalSurface}
                initial="hidden"
                animate="visible"
                exit="exit"
                className="relative z-10 flex h-full w-full max-w-xl flex-col justify-between bg-surface-card p-6 shadow-2xl"
              >
                <form onSubmit={handleSaveEditedDraft} className="flex h-full flex-col justify-between">
                  <div className="space-y-4 overflow-y-auto pr-1">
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

                    <SendTransparencyBanner
                      workspace={workspace}
                      connections={emailConnections}
                      selectedConnectionId={editConnId}
                      onChangeConnectionId={setEditConnId}
                      toEmail={editingDraft.recipient_email}
                      isDemoMode={demoActive}
                    />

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
                        rows={10}
                        value={editBody}
                        onChange={(e) => setEditBody(e.target.value)}
                        className="w-full rounded-xl border border-border-subtle bg-surface-frame p-3 text-sm leading-relaxed"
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

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
                    {(!editSender.connection || editSender.connection.channel_type === 'PLATFORM') ? (
                      <Link
                        href="/settings#boites-mail"
                        className="text-xs font-semibold text-avelonn-violet hover:underline"
                      >
                        Connecter ma boîte mail
                      </Link>
                    ) : (
                      <span className="text-[11px] text-text-muted">
                        Envoi via {editSender.pill.label}
                      </span>
                    )}
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setEditingDraft(null)}
                        className="rounded-full border border-border-subtle px-4 py-2 text-xs font-semibold text-text-secondary"
                      >
                        Annuler
                      </button>
                      <button
                        type="submit"
                        disabled={batchBusy}
                        className="inline-flex items-center gap-2 rounded-full bg-avelonn-ink px-5 py-2 text-xs font-semibold text-white hover:bg-avelonn-violet"
                      >
                        {batchBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Send className="h-3.5 w-3.5" />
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
