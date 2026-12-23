'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  CreditCard,
  FilePlus2,
  FileText,
  Info,
  Lock,
  MessageSquare,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { formatMoney, parseAmountToCents } from '@/lib/billing/money';
import { addDaysISO, formatDateISO, todayInTimezoneISO } from '@/lib/billing/dates';
import {
  ALLOWED_VAT_RATES_BPS,
  computeDocumentTotals,
  computeLineTotals,
  formatVatRateLabel,
} from '@/lib/billing/invoice-math';
import { validateBic, validateIbanMod97 } from '@/lib/billing/sepa';
import { HelpTip } from '@/components/ui/HelpTip';
import { SmartTooltip } from '@/components/ui/SmartTooltip';
import { HoverCard } from '@/components/ui/HoverCard';
import { ContactContextModal } from '@/components/contacts/ContactContextModal';
import type {
  ContactRow,
  PaymentMethodType,
  QuickDocKind,
  QuickDocStatus,
  QuickDocumentLine,
  QuickDocumentRow,
  ReceivableRow,
  WorkspaceRow,
} from '@/lib/types';

export interface QuickDocFollowupInfo {
  sentCount: number;
  hasDraftPending: boolean;
  receivableStatus: ReceivableRow['status'];
}

interface Props {
  workspace: WorkspaceRow;
  initialDocs: QuickDocumentRow[];
  followupByReceivableId?: Record<string, QuickDocFollowupInfo>;
  contactsById?: Record<string, ContactRow>;
  isDemoMode?: boolean;
  isDemo?: boolean;
}

interface LineDraft {
  label: string;
  quantityInput: string;
  unit: string;
  unitPriceInput: string;
  discountPctInput: string;
  vatRateBps: number;
}

const EMPTY_LINE = (vatExempt: boolean): LineDraft => ({
  label: '',
  quantityInput: '1',
  unit: 'unité',
  unitPriceInput: '',
  discountPctInput: '0',
  vatRateBps: vatExempt ? 0 : 2000,
});

function parseFrenchDecimal(raw: string, fallback = 0): number {
  const cleaned = raw.trim().replace(',', '.').replace(/[^\d.-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

function endOfMonthISO(isoDate: string): string {
  const [y, m] = isoDate.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0));
  return lastDay.toISOString().slice(0, 10);
}

function formatDocKindLabel(kind: QuickDocKind): string {
  if (kind === 'QUOTE') return 'Devis';
  if (kind === 'CREDIT_NOTE') return 'Avoir';
  return 'Facture';
}

function formatStatusBadge(status: QuickDocStatus, kind: QuickDocKind): { label: string; dot: string; cls: string } {
  const isQuote = kind === 'QUOTE';
  switch (status) {
    case 'DRAFT':
      return { label: 'Brouillon', dot: 'bg-[#64748B]', cls: 'bg-[#F2F4F7] text-[var(--ink-secondary)]' };
    case 'ISSUED':
    case 'SENT':
      return { label: isQuote ? 'Émis' : 'Émise', dot: 'bg-[var(--brand-accent)]', cls: 'bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]' };
    case 'TRANSFERRED_TO_RECOVER':
      return { label: 'Suivi Recover', dot: 'bg-[var(--brand-accent)]', cls: 'bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]' };
    case 'ACCEPTED':
      return { label: 'Accepté', dot: 'bg-[#1F7A54]', cls: 'bg-[#ECF6F1] text-[#1F5E42]' };
    case 'CONVERTED':
      return { label: 'Converti', dot: 'bg-[var(--brand-accent)]', cls: 'bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]' };
    case 'DECLINED':
      return { label: 'Refusé', dot: 'bg-[#C24136]', cls: 'bg-[#FCEEEA] text-[#9B2C2C]' };
    case 'EXPIRED':
      return { label: 'Expiré', dot: 'bg-[#64748B]', cls: 'bg-[#F2F4F7] text-[var(--ink-secondary)]' };
    case 'PARTIALLY_PAID':
      return { label: 'Partiellement payée', dot: 'bg-[#D97706]', cls: 'bg-[#FDF6E9] text-[#8A5300]' };
    case 'PAID':
      return { label: 'Payée', dot: 'bg-[#1F7A54]', cls: 'bg-[#ECF6F1] text-[#1F5E42]' };
    case 'OVERDUE':
      return { label: 'En retard', dot: 'bg-[#C24136]', cls: 'bg-[#FCEEEA] text-[#9B2C2C]' };
    case 'CREDITED':
      return { label: 'Annulée par avoir', dot: 'bg-[#64748B]', cls: 'bg-[#F2F4F7] text-[var(--ink-secondary)]' };
    default:
      return { label: status, dot: 'bg-[#64748B]', cls: 'bg-[#F2F4F7] text-[var(--ink-secondary)]' };
  }
}

export function QuickDocsClient({
  workspace,
  initialDocs,
  followupByReceivableId = {},
  contactsById: initialContactsById = {},
  isDemoMode = false,
  isDemo = false,
}: Props) {
  const demoActive = Boolean(isDemoMode || isDemo);
  const todayISO = useMemo(() => todayInTimezoneISO(workspace.reminder_timezone), [workspace.reminder_timezone]);
  const vatExempt293b = Boolean(workspace.vat_exempt_293b);
  const sepaReady =
    Boolean(workspace.show_sepa_qr_on_pdf) &&
    Boolean(workspace.bank_iban && validateIbanMod97(workspace.bank_iban)) &&
    Boolean(workspace.bank_bic && validateBic(workspace.bank_bic));

  const [docs, setDocs] = useState<QuickDocumentRow[]>(initialDocs);
  const [followupsMap, setFollowupsMap] = useState<Record<string, QuickDocFollowupInfo>>(followupByReceivableId);
  const [contactsMap, setContactsMap] = useState<Record<string, ContactRow>>(initialContactsById);
  const [contextContact, setContextContact] = useState<ContactRow | null>(null);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);

  const [docKind, setDocKind] = useState<'QUOTE' | 'INVOICE'>('QUOTE');
  const [clientName, setClientName] = useState('');
  const [clientFirstName, setClientFirstName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientAddress, setClientAddress] = useState('');
  const [clientSiren, setClientSiren] = useState('');
  const [clientVat, setClientVat] = useState('');
  const [purchaseOrderRef, setPurchaseOrderRef] = useState('');
  const [issueDate, setIssueDate] = useState(todayISO);
  const [dueDate, setDueDate] = useState(() => addDaysISO(todayISO, 30));
  const [paymentTermsText, setPaymentTermsText] = useState('30 jours à réception');
  const [notes, setNotes] = useState('Bon pour accord, date et signature.');
  const [lines, setLines] = useState<LineDraft[]>(() => [EMPTY_LINE(vatExempt293b)]);

  const [filterKind, setFilterKind] = useState<'ALL' | 'QUOTE' | 'INVOICE' | 'CREDIT_NOTE'>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [partialPaymentDocId, setPartialPaymentDocId] = useState<string | null>(null);
  const [partialAmountInput, setPartialAmountInput] = useState('');
  const [partialMethod, setPartialMethod] = useState<PaymentMethodType>('VIREMENT');
  const [partialDate, setPartialDate] = useState(todayISO);

  const [loading, setLoading] = useState(false);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);
  const [showBillingNotice, setShowBillingNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const parsedLines: QuickDocumentLine[] = useMemo(() => {
    return lines.map((line) => {
      const qty = Math.max(0.01, parseFrenchDecimal(line.quantityInput, 1));
      const unitCents = parseAmountToCents(line.unitPriceInput) ?? 0;
      const disc = Math.max(0, Math.min(100, parseFrenchDecimal(line.discountPctInput, 0)));
      return {
        label: line.label || 'Prestation',
        quantity: qty,
        unit: line.unit || undefined,
        unit_price_cents: unitCents,
        discount_pct: disc,
        vat_rate_bps: vatExempt293b ? 0 : line.vatRateBps,
      };
    });
  }, [lines, vatExempt293b]);

  const totals = useMemo(
    () => computeDocumentTotals(parsedLines, vatExempt293b),
    [parsedLines, vatExempt293b]
  );

  function switchDocKind(next: 'QUOTE' | 'INVOICE') {
    setDocKind(next);
    setEditingDraftId(null);
    if (next === 'QUOTE' && notes.trim() === 'Règlement par virement SEPA (IBAN ou QR code ci-dessous).') {
      setNotes('Bon pour accord, date et signature.');
    } else if (next === 'INVOICE' && notes.trim() === 'Bon pour accord, date et signature.') {
      setNotes('Règlement par virement SEPA (IBAN ou QR code ci-dessous).');
    }
  }

  function applyDueShortcut(days: number | 'EOM', label: string) {
    const base = issueDate || todayISO;
    setDueDate(days === 'EOM' ? endOfMonthISO(base) : addDaysISO(base, days));
    setPaymentTermsText(label);
  }

  function addLine() {
    setLines((prev) => [...prev, EMPTY_LINE(vatExempt293b)]);
  }

  function updateLine(index: number, patch: Partial<LineDraft>) {
    setLines((prev) => prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)));
  }

  function removeLine(index: number) {
    setLines((prev) => (prev.length > 1 ? prev.filter((_, idx) => idx !== index) : prev));
  }

  function resetEditor() {
    setEditingDraftId(null);
    setClientName('');
    setClientFirstName('');
    setClientEmail('');
    setClientAddress('');
    setClientSiren('');
    setClientVat('');
    setPurchaseOrderRef('');
    setIssueDate(todayISO);
    setDueDate(addDaysISO(todayISO, 30));
    setPaymentTermsText('30 jours à réception');
    setLines([EMPTY_LINE(vatExempt293b)]);
  }

  function loadDraftIntoEditor(doc: QuickDocumentRow) {
    setEditingDraftId(doc.id);
    setDocKind(doc.doc_kind === 'QUOTE' ? 'QUOTE' : 'INVOICE');
    setClientName(doc.client_name ?? '');
    setClientFirstName(doc.client_first_name ?? '');
    setClientEmail(doc.client_email ?? '');
    setClientAddress(doc.client_address ?? '');
    setClientSiren(doc.client_siren ?? '');
    setClientVat(doc.client_vat ?? '');
    setPurchaseOrderRef(doc.purchase_order_ref ?? '');
    setIssueDate(doc.issue_date);
    setDueDate(doc.due_date ?? addDaysISO(doc.issue_date, 30));
    setPaymentTermsText(doc.payment_terms_text ?? '30 jours à réception');
    setNotes(doc.notes ?? '');
    const loadedLines: LineDraft[] = (doc.lines_json ?? []).map((l) => ({
      label: l.label,
      quantityInput: String(l.quantity).replace('.', ','),
      unit: l.unit ?? 'unité',
      unitPriceInput: (l.unit_price_cents / 100).toFixed(2).replace('.', ','),
      discountPctInput: String(l.discount_pct ?? 0).replace('.', ','),
      vatRateBps: vatExempt293b ? 0 : l.vat_rate_bps ?? 2000,
    }));
    setLines(loadedLines.length > 0 ? loadedLines : [EMPTY_LINE(vatExempt293b)]);
    setSuccessMsg('Brouillon chargé dans l’éditeur.');
    setErrorMsg(null);
  }

  function buildNextDemoNumber(kind: 'QUOTE' | 'INVOICE' | 'CREDIT_NOTE'): string {
    const prefix = kind === 'QUOTE' ? 'DV' : kind === 'CREDIT_NOTE' ? 'AV' : 'FA';
    const year = issueDate.slice(0, 4) || '2026';
    const count = docs.filter((d) => d.doc_kind === kind && d.doc_number).length + 1;
    return `${prefix}-${year}-${String(count).padStart(3, '0')}`;
  }

  async function handleSubmit(mode: 'DRAFT' | 'ISSUE' | 'ISSUE_AND_FOLLOW') {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!clientName.trim() || !clientEmail.trim()) {
      setErrorMsg('Renseignez la raison sociale / le nom du client et son email.');
      return;
    }

    const payloadLines = lines.map((l) => ({
      label: l.label.trim(),
      quantity: Math.max(0.01, parseFrenchDecimal(l.quantityInput, 1)),
      unit: l.unit.trim() || undefined,
      unitPriceInput: l.unitPriceInput,
      discount_pct: Math.max(0, Math.min(100, parseFrenchDecimal(l.discountPctInput, 0))),
      vat_rate_bps: vatExempt293b ? 0 : l.vatRateBps,
    }));

    if (payloadLines.some((l) => !l.label || parseAmountToCents(l.unitPriceInput) === null)) {
      setErrorMsg('Vérifiez la désignation et le prix unitaire HT de chaque ligne.');
      return;
    }

    if (demoActive) {
      const isDraft = mode === 'DRAFT';
      const demoNum = isDraft ? null : buildNextDemoNumber(docKind);
      const linkedId = mode === 'ISSUE_AND_FOLLOW' ? `demo-linked-${docs.length + 1}` : null;
      const demoDoc: QuickDocumentRow = {
        id: editingDraftId ?? `70000000-0000-4000-8000-${String(docs.length + 10).padStart(12, '0')}`,
        workspace_id: workspace.id,
        contact_id: null,
        doc_kind: docKind,
        doc_number: demoNum,
        temp_reference: demoNum ?? 'BROUILLON',
        issue_date: issueDate,
        due_date: dueDate,
        currency: workspace.reporting_currency,
        lines_json: parsedLines,
        subtotal_ht_cents: totals.subtotalHtCents,
        vat_total_cents: totals.vatTotalCents,
        vat_breakdown_json: totals.vatBreakdown,
        total_cents: totals.totalTtcCents,
        amount_paid_cents: 0,
        payments_json: [],
        client_name: clientName.trim(),
        client_first_name: clientFirstName.trim() || null,
        client_email: clientEmail.trim().toLowerCase(),
        client_address: clientAddress.trim() || null,
        client_siren: clientSiren.trim() || null,
        client_vat: clientVat.trim() || null,
        purchase_order_ref: purchaseOrderRef.trim() || null,
        payment_terms_text: paymentTermsText.trim() || null,
        notes: notes.trim() || null,
        status: isDraft ? 'DRAFT' : mode === 'ISSUE_AND_FOLLOW' ? 'TRANSFERRED_TO_RECOVER' : 'ISSUED',
        is_locked: !isDraft && docKind !== 'QUOTE',
        linked_receivable_id: linkedId,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      setDocs((prev) =>
        editingDraftId ? prev.map((d) => (d.id === editingDraftId ? demoDoc : d)) : [demoDoc, ...prev]
      );
      if (linkedId) {
        setFollowupsMap((prev) => ({
          ...prev,
          [linkedId]: {
            sentCount: 0,
            hasDraftPending: false,
            receivableStatus: 'PENDING',
          },
        }));
      }
      setSuccessMsg(
        `${
          isDraft
            ? 'Brouillon enregistré'
            : mode === 'ISSUE_AND_FOLLOW'
            ? `${demoNum} validé et injecté dans Recover`
            : `${demoNum} validé et numéroté`
        } — Action simulée en mode Démo : passez à Standard / Pro pour l’activer sur vos vrais clients.`
      );
      resetEditor();
      return;
    }

    setLoading(true);
    try {
      if (editingDraftId && mode === 'DRAFT') {
        const res = await fetch('/api/quick-docs', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'UPDATE_DRAFT',
            docId: editingDraftId,
            payload: {
              clientName: clientName.trim(),
              clientFirstName: clientFirstName.trim(),
              clientEmail: clientEmail.trim(),
              clientAddress: clientAddress.trim(),
              clientSiren: clientSiren.trim(),
              clientVat: clientVat.trim(),
              purchaseOrderRef: purchaseOrderRef.trim(),
              paymentTermsText: paymentTermsText.trim(),
              currency: workspace.reporting_currency,
              issueDate,
              dueDate,
              notes: notes.trim(),
              lines: payloadLines,
            },
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'UPDATE_FAILED');
        setDocs((prev) => prev.map((d) => (d.id === editingDraftId ? data.doc : d)));
        setSuccessMsg('Brouillon mis à jour.');
        resetEditor();
        return;
      }

      if (editingDraftId && mode !== 'DRAFT') {
        const updRes = await fetch('/api/quick-docs', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'UPDATE_DRAFT',
            docId: editingDraftId,
            payload: {
              clientName: clientName.trim(),
              clientFirstName: clientFirstName.trim(),
              clientEmail: clientEmail.trim(),
              clientAddress: clientAddress.trim(),
              clientSiren: clientSiren.trim(),
              clientVat: clientVat.trim(),
              purchaseOrderRef: purchaseOrderRef.trim(),
              paymentTermsText: paymentTermsText.trim(),
              currency: workspace.reporting_currency,
              issueDate,
              dueDate,
              notes: notes.trim(),
              lines: payloadLines,
            },
          }),
        });
        if (!updRes.ok) throw new Error('UPDATE_FAILED');

        const issueRes = await fetch('/api/quick-docs', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'ISSUE_AND_FOLLOW',
            docId: editingDraftId,
            followInRecover: mode === 'ISSUE_AND_FOLLOW',
          }),
        });
        const issueData = await issueRes.json();
        if (!issueRes.ok) throw new Error(issueData.error || 'ISSUE_FAILED');
        setDocs((prev) => prev.map((d) => (d.id === editingDraftId ? issueData.doc : d)));
        setSuccessMsg(
          mode === 'ISSUE_AND_FOLLOW'
            ? `${issueData.doc.doc_number} validé et injecté dans Recover.`
            : `${issueData.doc.doc_number} validé et numéroté.`
        );
        resetEditor();
        return;
      }

      const res = await fetch('/api/quick-docs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          docKind,
          mode,
          clientName: clientName.trim(),
          clientFirstName: clientFirstName.trim(),
          clientEmail: clientEmail.trim(),
          clientAddress: clientAddress.trim(),
          clientSiren: clientSiren.trim(),
          clientVat: clientVat.trim(),
          purchaseOrderRef: purchaseOrderRef.trim(),
          paymentTermsText: paymentTermsText.trim(),
          currency: workspace.reporting_currency,
          issueDate,
          dueDate,
          notes: notes.trim(),
          lines: payloadLines,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'CREATE_FAILED');
      setDocs((prev) => [data.doc, ...prev]);
      setSuccessMsg(
        mode === 'DRAFT'
          ? 'Brouillon enregistré.'
          : mode === 'ISSUE_AND_FOLLOW'
          ? `${data.doc.doc_number} validé, numéroté et suivi dans Recover.`
          : `${data.doc.doc_number} validé et numéroté.`
      );
      resetEditor();
    } catch {
      setErrorMsg('Impossible d’enregistrer ce document. Vérifiez les champs saisis.');
    } finally {
      setLoading(false);
    }
  }

  async function runDocAction(
    doc: QuickDocumentRow,
    actionPayload: Record<string, unknown>,
    demoUpdater: (current: QuickDocumentRow[]) => QuickDocumentRow[],
    okText: string
  ) {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (demoActive) {
      setDocs((prev) => demoUpdater(prev));
      setSuccessMsg(`${okText} — Action simulée en mode Démo : passez à Standard / Pro pour l’activer sur vos vrais clients.`);
      setPartialPaymentDocId(null);
      return;
    }

    setBusyDocId(doc.id);
    try {
      const res = await fetch('/api/quick-docs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...actionPayload, docId: doc.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ACTION_FAILED');
      setDocs((prev) => {
        const mapped = prev.map((d) => (d.id === doc.id ? data.doc : d));
        return data.newDoc ? [data.newDoc, ...mapped] : mapped;
      });
      setSuccessMsg(okText);
      setPartialPaymentDocId(null);
    } catch {
      setErrorMsg('L’opération a échoué. Réessayez.');
    } finally {
      setBusyDocId(null);
    }
  }

  async function deleteDraftDoc(doc: QuickDocumentRow) {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (doc.is_locked) return;

    if (demoActive) {
      setDocs((prev) => prev.filter((d) => d.id !== doc.id));
      setSuccessMsg('Brouillon supprimé — Action simulée en mode Démo : passez à Standard / Pro pour l’activer sur vos vrais clients.');
      return;
    }

    setBusyDocId(doc.id);
    try {
      const res = await fetch(`/api/quick-docs?id=${encodeURIComponent(doc.id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('DELETE_FAILED');
      setDocs((prev) => prev.filter((d) => d.id !== doc.id));
      setSuccessMsg('Brouillon supprimé.');
    } catch {
      setErrorMsg('Suppression impossible.');
    } finally {
      setBusyDocId(null);
    }
  }

  async function handleLaunchFollowup(doc: QuickDocumentRow) {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (demoActive) {
      const recId = doc.linked_receivable_id || `demo-rec-${doc.id}`;
      setDocs((prev) =>
        prev.map((d) =>
          d.id === doc.id
            ? {
                ...d,
                linked_receivable_id: recId,
                status: d.status === 'ISSUED' ? 'TRANSFERRED_TO_RECOVER' : d.status,
              }
            : d
        )
      );
      setFollowupsMap((prev) => ({
        ...prev,
        [recId]: {
          sentCount: prev[recId]?.sentCount ?? 0,
          hasDraftPending: true,
          receivableStatus: prev[recId]?.receivableStatus ?? 'PENDING',
        },
      }));
      setSuccessMsg(
        `Relance préparée dans « À approuver aujourd’hui » pour ${doc.doc_number ?? 'ce document'} — Action simulée en mode Démo.`
      );
      return;
    }

    setBusyDocId(doc.id);
    try {
      let targetRecId = doc.linked_receivable_id;
      if (!targetRecId) {
        const res = await fetch('/api/quick-docs', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ docId: doc.id, action: 'ISSUE_AND_FOLLOW', followInRecover: true }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'FOLLOW_FAILED');
        setDocs((prev) => prev.map((d) => (d.id === doc.id ? data.doc : d)));
        targetRecId = data.doc.linked_receivable_id;
      }
      if (targetRecId) {
        const draftRes = await fetch(`/api/receivables/${targetRecId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'PREPARE_FIRST_DRAFT' }),
        });
        if (!draftRes.ok) throw new Error('DRAFT_FAILED');
        setFollowupsMap((prev) => ({
          ...prev,
          [targetRecId!]: {
            sentCount: prev[targetRecId!]?.sentCount ?? 0,
            hasDraftPending: true,
            receivableStatus: prev[targetRecId!]?.receivableStatus ?? 'PENDING',
          },
        }));
      }
      setSuccessMsg('Relance préparée et prête à approuver dans votre Tableau de bord.');
    } catch {
      setErrorMsg('Impossible de lancer la relance pour ce document.');
    } finally {
      setBusyDocId(null);
    }
  }

  function getFollowupBadge(doc: QuickDocumentRow): { label: string; dot: string; cls: string } {
    if (doc.status === 'DRAFT') {
      return { label: 'Brouillon non suivi', dot: 'bg-[#64748B]', cls: 'bg-[#F2F4F7] text-[var(--ink-secondary)]' };
    }
    if (doc.status === 'PAID' || doc.status === 'ACCEPTED' || doc.status === 'CONVERTED' || doc.status === 'CREDITED') {
      return { label: 'Suivi terminé', dot: 'bg-[#1F7A54]', cls: 'bg-[#ECF6F1] text-[#1F5E42]' };
    }
    const info = doc.linked_receivable_id ? followupsMap[doc.linked_receivable_id] : undefined;
    if (!info) {
      return { label: 'Jamais relancé · 0', dot: 'bg-[#D97706]', cls: 'bg-[#FDF6E9] text-[#8A5300]' };
    }
    if (info.receivableStatus === 'REPLIED' || info.receivableStatus === 'DISPUTED') {
      return { label: 'Réponse reçue — À vérifier', dot: 'bg-[#C24136]', cls: 'bg-[#FCEEEA] text-[#9B2C2C]' };
    }
    if (info.hasDraftPending) {
      return {
        label: info.sentCount === 0 ? 'Relance en attente (0/5)' : `Relance en attente (${info.sentCount})`,
        dot: 'bg-[var(--brand-accent)]',
        cls: 'bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]',
      };
    }
    if (info.sentCount === 0) {
      return { label: 'Jamais relancé · 0', dot: 'bg-[#D97706]', cls: 'bg-[#FDF6E9] text-[#8A5300]' };
    }
    return { label: `Relancé · ${info.sentCount}×`, dot: 'bg-[var(--brand-accent)]', cls: 'bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]' };
  }

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return docs.filter((doc) => {
      const normalizedKind = doc.doc_kind === 'QUICK_INVOICE' ? 'INVOICE' : doc.doc_kind;
      if (filterKind !== 'ALL' && normalizedKind !== filterKind) return false;
      if (filterStatus !== 'ALL' && doc.status !== filterStatus) return false;
      if (q) {
        const hay = `${doc.doc_number ?? ''} ${doc.temp_reference ?? ''} ${doc.client_name ?? ''} ${doc.client_email ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [docs, filterKind, filterStatus, searchQuery]);

  const inputCls =
    'w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
              Devis &amp; Factures
            </h1>
            <HelpTip
              title="Devis, Factures & Suivi Recover"
              description="Créez des documents séquentiels (DV / FA / AV), générez un PDF avec QR code SEPA direct 0 %, et déclenchez le suivi Co-pilote en 1 clic."
              guideHref="/aide"
            />
            <SmartTooltip content="Déjà sur Pennylane / Tiime ? Cliquez pour lire le rappel Import PDF / Factur-X.">
              <button
                type="button"
                onClick={() => setShowBillingNotice((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
              >
                <Info className="h-3.5 w-3.5 text-[var(--brand-accent-text)]" strokeWidth={1.5} />
                Déjà sur Pennylane / Tiime&nbsp;?
              </button>
            </SmartTooltip>
          </div>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Devis, factures et avoirs
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 rounded-[5px] px-3 py-1.5 font-medium ${
              sepaReady
                ? 'bg-[#ECF6F1] text-[#1F5E42]'
                : 'bg-[#FDF6E9] text-[#8A5300]'
            }`}
          >
            <QrCode className="h-3.5 w-3.5" strokeWidth={1.5} />
            {sepaReady ? 'QR SEPA actif sur PDF' : 'IBAN / QR SEPA à configurer'}
          </span>
          <Link
            href="/settings"
            className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
          >
            Identité &amp; IBAN
          </Link>
        </div>
      </div>

      {/* Collapsible external billing & Factur-X / PDP reminder */}
      {showBillingNotice && (
        <div className="flex items-start justify-between gap-3 rounded-[6px] border border-[var(--border-hairline)] border-l-2 border-l-[var(--brand-accent)] bg-[var(--bg-surface)] px-4 py-3 text-xs text-[var(--ink-secondary)]">
          <div className="space-y-1">
            <p className="font-semibold text-[var(--ink-primary)]">
              Vous utilisez déjà Pennylane, Tiime, Freebe ou Indy&nbsp;?
            </p>
            <p>
              Gardez votre logiciel actuel et importez simplement vos PDF via <Link href="/import" className="font-semibold text-[var(--brand-accent-text)] underline">Importer (IA Vision)</Link> ou le transfert BCC. Générateur PDF conforme aux mentions de base B2B — pour les obligations de facturation électronique structurée (Factur-X / PDP), vérifiez votre éligibilité selon votre statut et votre outil comptable.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowBillingNotice(false)}
            aria-label="Fermer le rappel"
            className="shrink-0 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          >
            Masquer
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-[6px] border border-[#C24136]/30 bg-[#FCEEEA] px-4 py-3 text-sm text-[#9B2C2C]">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="rounded-[6px] border border-[#1F7A54]/30 bg-[#ECF6F1] px-4 py-3 text-sm text-[#1F5E42]">
          {successMsg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Creation / Draft Editor */}
        <section className="space-y-5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
            <div className="inline-flex rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-0.5">
              <button
                type="button"
                onClick={() => switchDocKind('QUOTE')}
                className={`rounded-[4px] px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  docKind === 'QUOTE' ? 'bg-[var(--bg-surface)] font-semibold text-[var(--ink-primary)]' : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                Devis (DV)
              </button>
              <button
                type="button"
                onClick={() => switchDocKind('INVOICE')}
                className={`rounded-[4px] px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  docKind === 'INVOICE' ? 'bg-[var(--bg-surface)] font-semibold text-[var(--ink-primary)]' : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                Facture (FA)
              </button>
            </div>
            {editingDraftId && (
              <button
                type="button"
                onClick={resetEditor}
                className="text-xs font-medium text-[var(--brand-accent-text)] hover:underline"
              >
                Annuler l’édition du brouillon
              </button>
            )}
          </div>

          {/* Client details */}
          <div className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">Client</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                  Raison sociale / Nom *
                </label>
                <input
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Studio Lumière SAS"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                  Prénom du contact
                </label>
                <input
                  value={clientFirstName}
                  onChange={(e) => setClientFirstName(e.target.value)}
                  placeholder="Claire"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                  Email *
                </label>
                <input
                  type="email"
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  placeholder="claire@studiolumiere.fr"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                  N° de bon de commande (opt.)
                </label>
                <input
                  value={purchaseOrderRef}
                  onChange={(e) => setPurchaseOrderRef(e.target.value)}
                  placeholder="BC-2026-042"
                  className={inputCls}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                  Adresse de facturation
                </label>
                <input
                  value={clientAddress}
                  onChange={(e) => setClientAddress(e.target.value)}
                  placeholder="42 avenue de la République, 75011 Paris"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                  SIREN / SIRET client (opt.)
                </label>
                <input
                  value={clientSiren}
                  onChange={(e) => setClientSiren(e.target.value)}
                  placeholder="812 340 198"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                  N° TVA intra (opt.)
                </label>
                <input
                  value={clientVat}
                  onChange={(e) => setClientVat(e.target.value)}
                  placeholder="FR11812340198"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
            </div>
          </div>

          {/* Dates & Terms */}
          <div className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">Dates &amp; échéance</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">Date d’émission</label>
                <input
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                  {docKind === 'QUOTE' ? 'Date de validité' : 'Date d’échéance'}
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'Comptant', val: 0 as const, terms: 'Paiement comptant à réception' },
                { label: 'J+15', val: 15 as const, terms: '15 jours à réception' },
                { label: 'J+30', val: 30 as const, terms: '30 jours à réception' },
                { label: 'J+45', val: 45 as const, terms: '45 jours à réception' },
                { label: 'J+60', val: 60 as const, terms: '60 jours à réception' },
                { label: 'Fin de mois', val: 'EOM' as const, terms: 'Fin de mois' },
              ].map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => applyDueShortcut(chip.val, chip.terms)}
                  className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--brand-accent)] hover:text-[var(--brand-accent-text)]"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          {/* Lines */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">Lignes</h2>
              <button
                type="button"
                onClick={addLine}
                className="inline-flex items-center gap-1 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                Ajouter une ligne
              </button>
            </div>

            <div className="space-y-2.5">
              {lines.map((line, idx) => {
                const lineCalc = computeLineTotals(parsedLines[idx], vatExempt293b);
                return (
                  <div
                    key={idx}
                    className="space-y-2 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        value={line.label}
                        onChange={(e) => updateLine(idx, { label: e.target.value })}
                        placeholder="Désignation de la prestation ou du produit"
                        className="flex-1 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
                      />
                      {lines.length > 1 && (
                        <SmartTooltip content="Supprimer la ligne">
                          <button
                            type="button"
                            onClick={() => removeLine(idx)}
                            aria-label="Supprimer la ligne"
                            className="rounded-[5px] p-1.5 text-[var(--ink-secondary)] hover:bg-[#FCEEEA] hover:text-[#9B2C2C]"
                          >
                            <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                          </button>
                        </SmartTooltip>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
                      <div>
                        <label className="block text-xs text-[var(--ink-secondary)]">Qté</label>
                        <input
                          value={line.quantityInput}
                          onChange={(e) => updateLine(idx, { quantityInput: e.target.value })}
                          className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-xs tabular-nums text-[var(--ink-primary)]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[var(--ink-secondary)]">Unité</label>
                        <input
                          value={line.unit}
                          onChange={(e) => updateLine(idx, { unit: e.target.value })}
                          placeholder="jour"
                          className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--ink-primary)]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[var(--ink-secondary)]">PU HT</label>
                        <input
                          value={line.unitPriceInput}
                          onChange={(e) => updateLine(idx, { unitPriceInput: e.target.value })}
                          placeholder="950,00"
                          className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-xs tabular-nums text-[var(--ink-primary)]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[var(--ink-secondary)]">Remise %</label>
                        <input
                          value={line.discountPctInput}
                          onChange={(e) => updateLine(idx, { discountPctInput: e.target.value })}
                          placeholder="0"
                          className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-xs tabular-nums text-[var(--ink-primary)]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[var(--ink-secondary)]">TVA</label>
                        <select
                          value={vatExempt293b ? 0 : line.vatRateBps}
                          disabled={vatExempt293b}
                          onChange={(e) => updateLine(idx, { vatRateBps: Number(e.target.value) })}
                          className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--ink-primary)] disabled:bg-[#F2F4F7]"
                        >
                          {ALLOWED_VAT_RATES_BPS.map((rate) => (
                            <option key={rate} value={rate}>
                              {formatVatRateLabel(rate)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex flex-col justify-end text-right">
                        <span className="text-xs text-[var(--ink-secondary)]">Total HT</span>
                        <span className="tabular-nums text-xs font-semibold text-[var(--ink-primary)]">
                          {formatMoney(lineCalc.lineHtCents, workspace.reporting_currency, 'fr')}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Totals & Notes */}
          <div className="grid gap-4 border-t border-[var(--border-hairline)] pt-4 sm:grid-cols-2">
            <div className="space-y-2.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">Conditions de règlement</label>
                <input
                  value={paymentTermsText}
                  onChange={(e) => setPaymentTermsText(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">Notes / Mentions</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>

            <div className="space-y-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 text-sm">
              <div className="flex justify-between text-[var(--ink-secondary)]">
                <span>Total HT</span>
                <span className="tabular-nums font-medium text-[var(--ink-primary)]">
                  {formatMoney(totals.subtotalHtCents, workspace.reporting_currency, 'fr')}
                </span>
              </div>
              {vatExempt293b ? (
                <p className="text-xs font-medium text-[#8A5300]">
                  TVA non applicable, art. 293 B du CGI.
                </p>
              ) : (
                totals.vatBreakdown.map((v) => (
                  <div key={v.rate_bps} className="flex justify-between text-xs text-[var(--ink-secondary)]">
                    <span>TVA {formatVatRateLabel(v.rate_bps)}</span>
                    <span className="tabular-nums">{formatMoney(v.vat_cents, workspace.reporting_currency, 'fr')}</span>
                  </div>
                ))
              )}
              <div className="flex justify-between border-t border-[var(--border-hairline)] pt-2 text-base font-bold text-[var(--ink-primary)]">
                <span>Total TTC</span>
                <span className="tabular-nums">{formatMoney(totals.totalTtcCents, workspace.reporting_currency, 'fr')}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
            <button
              type="button"
              disabled={loading}
              onClick={() => handleSubmit('DRAFT')}
              className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
            >
              Enregistrer brouillon
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleSubmit('ISSUE')}
              className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
            >
              Valider &amp; Numéroter
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleSubmit('ISSUE_AND_FOLLOW')}
              className="inline-flex items-center gap-1.5 rounded-[5px] bg-[var(--brand-accent)] px-4 py-2 text-xs font-semibold text-[var(--brand-accent-ink)] transition-colors hover:bg-[var(--brand-accent-hover)] disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.5} />
              Valider &amp; Suivre
            </button>
          </div>
        </section>

        {/* History & Quick Actions */}
        <section className="space-y-4 lg:col-span-5">
          <div className="space-y-3 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    { key: 'ALL', label: 'Tous' },
                    { key: 'QUOTE', label: 'Devis' },
                    { key: 'INVOICE', label: 'Factures' },
                    { key: 'CREDIT_NOTE', label: 'Avoirs' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setFilterKind(tab.key)}
                    className={`rounded-[5px] px-2.5 py-1 text-xs font-semibold transition-colors ${
                      filterKind === tab.key
                        ? 'bg-[var(--ink-primary)] text-white'
                        : 'border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs text-[var(--ink-primary)]"
              >
                <option value="ALL">Tous les statuts</option>
                <option value="DRAFT">Brouillon</option>
                <option value="ISSUED">Émis / Émise</option>
                <option value="TRANSFERRED_TO_RECOVER">Suivi Recover</option>
                <option value="PARTIALLY_PAID">Partiellement payée</option>
                <option value="PAID">Payée</option>
                <option value="OVERDUE">En retard</option>
                <option value="CONVERTED">Converti</option>
                <option value="CREDITED">Annulée par avoir</option>
              </select>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--ink-muted)]" strokeWidth={1.5} />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher par numéro (FA-2026…) ou client"
                className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] py-1.5 pl-8 pr-3 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
              />
            </div>
          </div>

          <div className="space-y-3">
            {filteredDocs.length === 0 ? (
              <div className="rounded-[6px] border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center">
                <FilePlus2 className="mx-auto h-5 w-5 text-[var(--ink-muted)]" strokeWidth={1.5} />
                <p className="mt-2 text-xs text-[var(--ink-secondary)]">
                  Aucun document pour ces filtres.
                </p>
              </div>
            ) : (
              filteredDocs.map((doc) => {
                const badge = formatStatusBadge(doc.status, doc.doc_kind);
                const followupBadge = getFollowupBadge(doc);
                const normalizedKind = doc.doc_kind === 'QUICK_INVOICE' ? 'INVOICE' : doc.doc_kind;
                const amountPaid = doc.amount_paid_cents ?? 0;
                const remaining = Math.max(0, doc.total_cents - amountPaid);
                const docLabel = doc.doc_number ?? doc.temp_reference ?? 'BROUILLON';
                const isBusy = busyDocId === doc.id;
                const linkedContact = doc.contact_id ? contactsMap[doc.contact_id] ?? null : null;
                const canFollowup =
                  doc.status !== 'DRAFT' &&
                  doc.status !== 'PAID' &&
                  doc.status !== 'ACCEPTED' &&
                  doc.status !== 'CONVERTED' &&
                  doc.status !== 'CREDITED' &&
                  normalizedKind !== 'CREDIT_NOTE' &&
                  remaining > 0;

                return (
                  <div
                    key={doc.id}
                    className="space-y-3 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-xs font-semibold text-[var(--ink-primary)]">
                            {formatDocKindLabel(doc.doc_kind)}
                          </span>
                          <HoverCard
                            trigger={
                              <span className="cursor-default tabular-nums text-sm font-bold text-[var(--ink-primary)] hover:text-[var(--brand-accent-text)]">
                                {docLabel}
                              </span>
                            }
                          >
                            <div className="space-y-1.5 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-[var(--ink-primary)]">{doc.client_name ?? 'Client'}</span>
                                <span className="tabular-nums font-bold text-[var(--ink-primary)]">
                                  {formatMoney(doc.total_cents, doc.currency, 'fr')}
                                </span>
                              </div>
                              <div className="text-xs text-[var(--ink-secondary)]">{followupBadge.label}</div>
                              {linkedContact?.relationship_context && (
                                <p className="border-t border-[var(--border-hairline)] pt-1.5 text-xs text-[var(--ink-secondary)]">
                                  {linkedContact.relationship_context}
                                </p>
                              )}
                            </div>
                          </HoverCard>
                          {doc.is_locked && (
                            <SmartTooltip content="Document verrouillé (inaltérable)">
                              <span className="inline-flex">
                                <Lock className="h-3.5 w-3.5 text-[var(--ink-muted)]" strokeWidth={1.5} />
                              </span>
                            </SmartTooltip>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs font-medium text-[var(--ink-secondary)]">
                          {doc.client_name ?? 'Client'}
                        </p>
                        <p className="tabular-nums text-xs text-[var(--ink-muted)]">
                          Émis le {formatDateISO(doc.issue_date, 'fr')}
                          {doc.due_date ? ` · Échéance ${formatDateISO(doc.due_date, 'fr')}` : ''}
                        </p>
                      </div>

                      <div className="space-y-1 text-right">
                        <div className="flex flex-wrap justify-end gap-1">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-[5px] px-2 py-0.5 text-xs font-semibold ${badge.cls}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
                            {badge.label}
                          </span>
                          <span
                            title="Statut de suivi & relance"
                            className={`inline-flex items-center gap-1.5 rounded-[5px] px-2 py-0.5 text-xs font-semibold ${followupBadge.cls}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${followupBadge.dot}`} />
                            {followupBadge.label}
                          </span>
                        </div>
                        <p className="tabular-nums text-sm font-bold text-[var(--ink-primary)]">
                          {formatMoney(doc.total_cents, doc.currency, 'fr')}
                        </p>
                        {normalizedKind === 'INVOICE' && amountPaid > 0 && remaining > 0 && (
                          <p className="tabular-nums text-xs text-[#8A5300]">
                            Reste : {formatMoney(remaining, doc.currency, 'fr')}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Action Bar */}
                    <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border-hairline)] pt-2.5 text-xs">
                      {!demoActive ? (
                        <SmartTooltip content="Télécharger le PDF">
                          <a
                            href={`/api/quick-docs/${doc.id}/pdf`}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`Télécharger le PDF ${docLabel}`}
                            className="inline-flex items-center gap-1 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                          >
                            <FileText className="h-3.5 w-3.5 text-[var(--ink-secondary)]" strokeWidth={1.5} />
                            PDF
                          </a>
                        </SmartTooltip>
                      ) : (
                        <SmartTooltip content="Aperçu PDF">
                          <button
                            type="button"
                            onClick={() =>
                              setSuccessMsg(
                                `Aperçu PDF disponible après connexion pour ${docLabel} (incluant mentions légales et QR code SEPA) — Action simulée en mode Démo.`
                              )
                            }
                            aria-label={`Aperçu PDF ${docLabel}`}
                            className="inline-flex items-center gap-1 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                          >
                            <FileText className="h-3.5 w-3.5 text-[var(--ink-secondary)]" strokeWidth={1.5} />
                            PDF
                          </button>
                        </SmartTooltip>
                      )}

                      {canFollowup && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleLaunchFollowup(doc)}
                          className="inline-flex items-center gap-1 rounded-[5px] bg-[var(--brand-accent)] px-2.5 py-1 font-semibold text-[var(--brand-accent-ink)] hover:bg-[var(--brand-accent-hover)]"
                        >
                          <Send className="h-3 w-3" strokeWidth={1.5} />
                          Relancer
                        </button>
                      )}

                      {linkedContact && (
                        <SmartTooltip content="Contexte client">
                          <button
                            type="button"
                            aria-label="Contexte client"
                            onClick={() => setContextContact(linkedContact)}
                            className="inline-flex items-center justify-center rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
                          >
                            <MessageSquare className="h-3.5 w-3.5" strokeWidth={1.5} />
                          </button>
                        </SmartTooltip>
                      )}

                      {doc.status === 'DRAFT' && (
                        <>
                          <SmartTooltip content="Modifier le brouillon">
                            <button
                              type="button"
                              aria-label="Modifier le brouillon"
                              onClick={() => loadDraftIntoEditor(doc)}
                              className="inline-flex items-center justify-center rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
                            >
                              <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
                            </button>
                          </SmartTooltip>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              runDocAction(
                                doc,
                                { action: 'ISSUE_AND_FOLLOW', followInRecover: true },
                                (prev) =>
                                  prev.map((d) =>
                                    d.id === doc.id
                                      ? {
                                          ...d,
                                          doc_number: buildNextDemoNumber(
                                            normalizedKind === 'QUOTE' ? 'QUOTE' : 'INVOICE'
                                          ),
                                          status: 'TRANSFERRED_TO_RECOVER',
                                          is_locked: normalizedKind !== 'QUOTE',
                                        }
                                      : d
                                  ),
                                'Document validé et transféré dans Recover.'
                              )
                            }
                            className="rounded-[5px] bg-[var(--brand-accent)] px-2.5 py-1 font-semibold text-[var(--brand-accent-ink)] hover:bg-[var(--brand-accent-hover)]"
                          >
                            Valider &amp; Suivre
                          </button>
                          <SmartTooltip content="Supprimer le brouillon">
                            <button
                              type="button"
                              disabled={isBusy}
                              aria-label="Supprimer le brouillon"
                              onClick={() => deleteDraftDoc(doc)}
                              className="inline-flex items-center justify-center rounded-[5px] border border-[#C24136]/30 bg-[#FCEEEA] p-1.5 text-[#9B2C2C] hover:bg-[#FCEEEA]/80"
                            >
                              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                            </button>
                          </SmartTooltip>
                        </>
                      )}

                      {normalizedKind === 'QUOTE' && doc.status !== 'DRAFT' && doc.status !== 'CONVERTED' && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              runDocAction(
                                doc,
                                { action: 'CONVERT_TO_INVOICE' },
                                (prev) => {
                                  const draftInv: QuickDocumentRow = {
                                    ...doc,
                                    id: `70000000-0000-4000-8000-${String(prev.length + 20).padStart(12, '0')}`,
                                    doc_kind: 'INVOICE',
                                    doc_number: null,
                                    temp_reference: 'BROUILLON',
                                    issue_date: todayISO,
                                    due_date: addDaysISO(todayISO, 30),
                                    status: 'DRAFT',
                                    is_locked: false,
                                    source_quote_id: doc.id,
                                    linked_receivable_id: null,
                                  };
                                  return [
                                    draftInv,
                                    ...prev.map((d) =>
                                      d.id === doc.id ? { ...d, status: 'CONVERTED' as const } : d
                                    ),
                                  ];
                                },
                                'Devis converti en brouillon de facture.'
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                          >
                            <RefreshCw className="h-3 w-3" strokeWidth={1.5} />
                            Convertir
                          </button>
                          {doc.status !== 'ACCEPTED' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                runDocAction(
                                  doc,
                                  { action: 'UPDATE_QUOTE_STATUS', status: 'ACCEPTED' },
                                  (prev) =>
                                    prev.map((d) =>
                                      d.id === doc.id ? { ...d, status: 'ACCEPTED' as const } : d
                                    ),
                                  'Devis marqué accepté.'
                                )
                              }
                              className="rounded-[5px] border border-[#1F7A54]/30 bg-[#ECF6F1] px-2.5 py-1 font-semibold text-[#1F5E42] hover:bg-[#ECF6F1]/75"
                            >
                              Accepté
                            </button>
                          )}
                        </>
                      )}

                      {normalizedKind === 'INVOICE' &&
                        doc.status !== 'DRAFT' &&
                        doc.status !== 'CREDITED' && (
                          <>
                            {remaining > 0 && (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    runDocAction(
                                      doc,
                                      { action: 'RECORD_PAYMENT', fullPayment: true, method: 'VIREMENT', date: todayISO },
                                      (prev) =>
                                        prev.map((d) =>
                                          d.id === doc.id
                                            ? {
                                                ...d,
                                                amount_paid_cents: d.total_cents,
                                                status: 'PAID' as const,
                                              }
                                            : d
                                        ),
                                      'Facture marquée payée et relances stoppées.'
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-[5px] border border-[#1F7A54]/30 bg-[#ECF6F1] px-2.5 py-1 font-semibold text-[#1F5E42] hover:bg-[#ECF6F1]/75"
                                >
                                  <CheckCircle2 className="h-3 w-3" strokeWidth={1.5} />
                                  Payée
                                </button>
                                <SmartTooltip content="Enregistrer un paiement partiel">
                                  <button
                                    type="button"
                                    aria-label="Paiement partiel"
                                    onClick={() => {
                                      setPartialPaymentDocId(
                                        partialPaymentDocId === doc.id ? null : doc.id
                                      );
                                      setPartialAmountInput((remaining / 200).toFixed(2).replace('.', ','));
                                      setPartialDate(todayISO);
                                    }}
                                    className="inline-flex items-center gap-1 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                                  >
                                    <CreditCard className="h-3.5 w-3.5 text-[var(--ink-secondary)]" strokeWidth={1.5} />
                                    Partiel
                                  </button>
                                </SmartTooltip>
                              </>
                            )}
                            {!doc.linked_receivable_id && remaining > 0 && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  runDocAction(
                                    doc,
                                    { action: 'ISSUE_AND_FOLLOW', followInRecover: true },
                                    (prev) =>
                                      prev.map((d) =>
                                        d.id === doc.id
                                          ? {
                                              ...d,
                                              status: 'TRANSFERRED_TO_RECOVER' as const,
                                              linked_receivable_id: 'demo-linked',
                                            }
                                          : d
                                      ),
                                    'Facture injectée dans Recover.'
                                  )
                                }
                                className="rounded-[5px] border border-[#D97706]/30 bg-[#FDF6E9] px-2.5 py-1 font-medium text-[#8A5300] hover:bg-[#FDF6E9]/75"
                              >
                                Suivre
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                runDocAction(
                                  doc,
                                  { action: 'CREATE_CREDIT_NOTE' },
                                  (prev) => {
                                    const avNum = buildNextDemoNumber('CREDIT_NOTE');
                                    const avDoc: QuickDocumentRow = {
                                      ...doc,
                                      id: `70000000-0000-4000-8000-${String(prev.length + 30).padStart(12, '0')}`,
                                      doc_kind: 'CREDIT_NOTE',
                                      doc_number: avNum,
                                      temp_reference: avNum,
                                      issue_date: todayISO,
                                      due_date: todayISO,
                                      status: 'ISSUED',
                                      is_locked: true,
                                      credited_invoice_id: doc.id,
                                      linked_receivable_id: null,
                                    };
                                    return [
                                      avDoc,
                                      ...prev.map((d) =>
                                        d.id === doc.id ? { ...d, status: 'CREDITED' as const } : d
                                      ),
                                    ];
                                  },
                                  'Avoir créé et facture annulée.'
                                )
                              }
                              className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]"
                            >
                              Avoir
                            </button>
                          </>
                        )}
                    </div>

                    {/* Inline partial payment drawer */}
                    {partialPaymentDocId === doc.id && (
                      <div className="space-y-2 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs">
                        <p className="font-semibold text-[var(--ink-primary)]">Enregistrer un encaissement partiel</p>
                        <div className="grid grid-cols-3 gap-2">
                          <input
                            value={partialAmountInput}
                            onChange={(e) => setPartialAmountInput(e.target.value)}
                            placeholder="Montant"
                            className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 tabular-nums text-[var(--ink-primary)]"
                          />
                          <select
                            value={partialMethod}
                            onChange={(e) => setPartialMethod(e.target.value as PaymentMethodType)}
                            className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-[var(--ink-primary)]"
                          >
                            <option value="VIREMENT">Virement</option>
                            <option value="CARTE">Carte</option>
                            <option value="CHEQUE">Chèque</option>
                            <option value="ESPECES">Espèces</option>
                            <option value="AUTRE">Autre</option>
                          </select>
                          <input
                            type="date"
                            value={partialDate}
                            onChange={(e) => setPartialDate(e.target.value)}
                            className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 font-mono tabular-nums text-[var(--ink-primary)]"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setPartialPaymentDocId(null)}
                            className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[var(--ink-secondary)]"
                          >
                            Annuler
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const addCents = parseAmountToCents(partialAmountInput) ?? 0;
                              if (addCents <= 0) return;
                              runDocAction(
                                doc,
                                {
                                  action: 'RECORD_PAYMENT',
                                  fullPayment: false,
                                  amountInput: partialAmountInput,
                                  method: partialMethod,
                                  date: partialDate,
                                },
                                (prev) =>
                                  prev.map((d) => {
                                    if (d.id !== doc.id) return d;
                                    const nextPaid = Math.min(
                                      d.total_cents,
                                      (d.amount_paid_cents ?? 0) + addCents
                                    );
                                    return {
                                      ...d,
                                      amount_paid_cents: nextPaid,
                                      status:
                                        nextPaid >= d.total_cents
                                          ? ('PAID' as const)
                                          : ('PARTIALLY_PAID' as const),
                                    };
                                  }),
                                'Paiement enregistré.'
                              );
                            }}
                            className="rounded-[5px] bg-[var(--brand-accent)] px-2.5 py-1 font-semibold text-[var(--brand-accent-ink)] hover:bg-[var(--brand-accent-hover)]"
                          >
                            Valider
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      <ContactContextModal
        key={contextContact?.id ?? 'closed'}
        open={Boolean(contextContact)}
        contact={contextContact}
        isDemoMode={demoActive}
        onClose={() => setContextContact(null)}
        onSaved={(updated) => {
          setContactsMap((prev) => ({ ...prev, [updated.id]: updated }));
          setSuccessMsg('Contexte relationnel mis à jour.');
        }}
      />
    </div>
  );
}
