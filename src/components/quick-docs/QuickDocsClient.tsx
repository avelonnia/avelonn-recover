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

function formatStatusBadge(status: QuickDocStatus, kind: QuickDocKind): { label: string; cls: string } {
  const isQuote = kind === 'QUOTE';
  switch (status) {
    case 'DRAFT':
      return { label: 'Brouillon', cls: 'bg-[#F1F3F6] text-[#5B6270] border-[#D8DCE3]' };
    case 'ISSUED':
    case 'SENT':
      return { label: isQuote ? 'Émis' : 'Émise', cls: 'bg-blue-50 text-blue-700 border-blue-200' };
    case 'TRANSFERRED_TO_RECOVER':
      return { label: 'Suivi Recover actif', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    case 'ACCEPTED':
      return { label: 'Accepté', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    case 'CONVERTED':
      return { label: 'Converti en facture', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' };
    case 'DECLINED':
      return { label: 'Refusé', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
    case 'EXPIRED':
      return { label: 'Expiré', cls: 'bg-neutral-100 text-neutral-600 border-neutral-200' };
    case 'PARTIALLY_PAID':
      return { label: 'Partiellement payée', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    case 'PAID':
      return { label: 'Payée', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    case 'OVERDUE':
      return { label: 'En retard', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
    case 'CREDITED':
      return { label: 'Annulée par avoir', cls: 'bg-purple-50 text-purple-700 border-purple-200' };
    default:
      return { label: status, cls: 'bg-[#F1F3F6] text-[#5B6270] border-[#D8DCE3]' };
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
        } — Action simulée en mode Démo : passez à Solo / Pro pour l’activer sur vos vrais clients.`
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
      setSuccessMsg(`${okText} — Action simulée en mode Démo : passez à Solo / Pro pour l’activer sur vos vrais clients.`);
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
      setSuccessMsg('Brouillon supprimé — Action simulée en mode Démo : passez à Solo / Pro pour l’activer sur vos vrais clients.');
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

  function getFollowupBadge(doc: QuickDocumentRow): { label: string; cls: string } {
    if (doc.status === 'DRAFT') {
      return { label: 'Brouillon non suivi', cls: 'bg-slate-100 text-slate-600' };
    }
    if (doc.status === 'PAID' || doc.status === 'ACCEPTED' || doc.status === 'CONVERTED' || doc.status === 'CREDITED') {
      return { label: 'Suivi terminé', cls: 'bg-emerald-50 text-emerald-700' };
    }
    const info = doc.linked_receivable_id ? followupsMap[doc.linked_receivable_id] : undefined;
    if (!info) {
      return { label: 'Jamais relancé · 0', cls: 'bg-amber-50 text-amber-900 border border-amber-200' };
    }
    if (info.receivableStatus === 'REPLIED' || info.receivableStatus === 'DISPUTED') {
      return { label: 'Réponse reçue — À vérifier', cls: 'bg-rose-50 text-rose-700 border border-rose-200' };
    }
    if (info.hasDraftPending) {
      return {
        label: info.sentCount === 0 ? 'Relance en attente (0/5)' : `Relance en attente (${info.sentCount})`,
        cls: 'bg-purple-50 text-purple-700 border border-purple-200',
      };
    }
    if (info.sentCount === 0) {
      return { label: 'Jamais relancé · 0', cls: 'bg-amber-50 text-amber-900 border border-amber-200' };
    }
    return { label: `Relancé · ${info.sentCount}×`, cls: 'bg-sky-50 text-sky-800 border border-sky-200' };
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-[#D95D24] border border-amber-200/70">
            <FilePlus2 className="h-3.5 w-3.5" />
            Devis &amp; Factures · Paiement direct 0 %
          </span>
          <div className="mt-2 flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-[#111318]">
              Devis &amp; Factures
            </h1>
            <HelpTip
              title="Devis, Factures & Suivi Recover"
              description="Créez des documents séquentiels conformes (DV / FA / AV), générez un PDF avec QR code SEPA direct 0 %, et déclenchez le suivi Co-pilote en 1 clic."
              guideHref="/aide"
            />
          </div>
          <p className="mt-1 text-sm text-[#5B6270]">
            Créez des devis, factures et avoirs conformes avec numérotation séquentielle sans trou, TVA multi-taux et QR code SEPA direct.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-medium ${
              sepaReady
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}
          >
            <QrCode className="h-3.5 w-3.5" />
            {sepaReady ? 'QR SEPA EPC actif sur PDF' : 'IBAN / QR SEPA non configuré'}
          </span>
          <Link
            href="/settings"
            className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 font-medium text-[#111318] hover:bg-[#F8F9FB]"
          >
            Identité légale &amp; IBAN
          </Link>
        </div>
      </div>

      {/* Factur-X / PDP compliance notice */}
      <div className="flex items-start gap-2.5 rounded-xl border border-[#E5E7EB] bg-[#F8F9FB] px-4 py-3 text-xs text-[#5B6270]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#5B6270]" />
        <p>
          Générateur PDF conforme aux mentions de base B2B. Pour les obligations de facturation électronique structurée (Factur-X / PDP), vérifiez votre éligibilité selon votre statut et votre outil comptable.
        </p>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {successMsg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Creation / Draft Editor */}
        <section className="lg:col-span-7 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFEFEF] pb-4">
            <div className="inline-flex rounded-xl bg-[#F4F5F7] p-1">
              <button
                type="button"
                onClick={() => switchDocKind('QUOTE')}
                className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
                  docKind === 'QUOTE' ? 'bg-white text-[#111318] shadow-sm' : 'text-[#5B6270] hover:text-[#111318]'
                }`}
              >
                Devis (DV)
              </button>
              <button
                type="button"
                onClick={() => switchDocKind('INVOICE')}
                className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
                  docKind === 'INVOICE' ? 'bg-white text-[#111318] shadow-sm' : 'text-[#5B6270] hover:text-[#111318]'
                }`}
              >
                Facture (FA)
              </button>
            </div>
            {editingDraftId && (
              <button
                type="button"
                onClick={resetEditor}
                className="text-xs font-medium text-[#D95D24] hover:underline"
              >
                Annuler l’édition du brouillon
              </button>
            )}
          </div>

          {/* Client details */}
          <div className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#5B6270]">Client</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1">
                  Raison sociale / Nom *
                </label>
                <input
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Studio Lumière SAS"
                  className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm focus:border-[#D95D24] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1">
                  Prénom du contact
                </label>
                <input
                  value={clientFirstName}
                  onChange={(e) => setClientFirstName(e.target.value)}
                  placeholder="Claire"
                  className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm focus:border-[#D95D24] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1">
                  Email *
                </label>
                <input
                  type="email"
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  placeholder="claire@studiolumiere.fr"
                  className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm focus:border-[#D95D24] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1">
                  N° de bon de commande (opt.)
                </label>
                <input
                  value={purchaseOrderRef}
                  onChange={(e) => setPurchaseOrderRef(e.target.value)}
                  placeholder="BC-2026-042"
                  className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm focus:border-[#D95D24] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#374151] mb-1">
                  Adresse de facturation
                </label>
                <input
                  value={clientAddress}
                  onChange={(e) => setClientAddress(e.target.value)}
                  placeholder="42 avenue de la République, 75011 Paris"
                  className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm focus:border-[#D95D24] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1">
                  SIREN / SIRET client (opt.)
                </label>
                <input
                  value={clientSiren}
                  onChange={(e) => setClientSiren(e.target.value)}
                  placeholder="812 340 198"
                  className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm focus:border-[#D95D24] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1">
                  N° TVA intracommunautaire (opt.)
                </label>
                <input
                  value={clientVat}
                  onChange={(e) => setClientVat(e.target.value)}
                  placeholder="FR11812340198"
                  className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm focus:border-[#D95D24] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Dates & Terms */}
          <div className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#5B6270]">Dates &amp; échéance</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1">Date d’émission</label>
                <input
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm focus:border-[#D95D24] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1">
                  {docKind === 'QUOTE' ? 'Date de validité' : 'Date d’échéance'}
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm focus:border-[#D95D24] focus:outline-none"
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
                  className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] px-2.5 py-1 text-xs font-medium text-[#374151] hover:border-[#D95D24] hover:text-[#D95D24]"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          {/* Lines */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#5B6270]">Lignes</h2>
              <button
                type="button"
                onClick={addLine}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] px-2.5 py-1 text-xs font-medium text-[#111318] hover:bg-[#F8F9FB]"
              >
                <Plus className="h-3.5 w-3.5" />
                Ajouter une ligne
              </button>
            </div>

            <div className="space-y-2.5">
              {lines.map((line, idx) => {
                const lineCalc = computeLineTotals(parsedLines[idx], vatExempt293b);
                return (
                  <div
                    key={idx}
                    className="rounded-xl border border-[#E5E7EB] bg-[#FAFBFD] p-3 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        value={line.label}
                        onChange={(e) => updateLine(idx, { label: e.target.value })}
                        placeholder="Désignation de la prestation ou du produit"
                        className="flex-1 rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-1.5 text-sm focus:border-[#D95D24] focus:outline-none"
                      />
                      {lines.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeLine(idx)}
                          className="rounded-lg p-1.5 text-[#5B6270] hover:bg-rose-50 hover:text-rose-600"
                          title="Supprimer la ligne"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
                      <div>
                        <label className="block text-[11px] text-[#5B6270]">Qté</label>
                        <input
                          value={line.quantityInput}
                          onChange={(e) => updateLine(idx, { quantityInput: e.target.value })}
                          className="w-full rounded-lg border border-[#D1D5DB] bg-white px-2 py-1 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#5B6270]">Unité</label>
                        <input
                          value={line.unit}
                          onChange={(e) => updateLine(idx, { unit: e.target.value })}
                          placeholder="jour"
                          className="w-full rounded-lg border border-[#D1D5DB] bg-white px-2 py-1 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#5B6270]">PU HT</label>
                        <input
                          value={line.unitPriceInput}
                          onChange={(e) => updateLine(idx, { unitPriceInput: e.target.value })}
                          placeholder="950,00"
                          className="w-full rounded-lg border border-[#D1D5DB] bg-white px-2 py-1 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#5B6270]">Remise %</label>
                        <input
                          value={line.discountPctInput}
                          onChange={(e) => updateLine(idx, { discountPctInput: e.target.value })}
                          placeholder="0"
                          className="w-full rounded-lg border border-[#D1D5DB] bg-white px-2 py-1 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#5B6270]">TVA</label>
                        <select
                          value={vatExempt293b ? 0 : line.vatRateBps}
                          disabled={vatExempt293b}
                          onChange={(e) => updateLine(idx, { vatRateBps: Number(e.target.value) })}
                          className="w-full rounded-lg border border-[#D1D5DB] bg-white px-2 py-1 text-xs disabled:bg-neutral-100"
                        >
                          {ALLOWED_VAT_RATES_BPS.map((rate) => (
                            <option key={rate} value={rate}>
                              {formatVatRateLabel(rate)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex flex-col justify-end text-right">
                        <span className="text-[11px] text-[#5B6270]">Total HT</span>
                        <span className="text-xs font-semibold text-[#111318]">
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
          <div className="grid gap-4 sm:grid-cols-2 border-t border-[#EFEFEF] pt-4">
            <div className="space-y-2.5">
              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1">Conditions de règlement</label>
                <input
                  value={paymentTermsText}
                  onChange={(e) => setPaymentTermsText(e.target.value)}
                  className="w-full rounded-lg border border-[#D1D5DB] px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#374151] mb-1">Notes / Mentions</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#D1D5DB] px-3 py-1.5 text-sm"
                />
              </div>
            </div>

            <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFBFD] p-4 space-y-1.5 text-sm">
              <div className="flex justify-between text-[#5B6270]">
                <span>Total HT</span>
                <span className="font-medium text-[#111318]">
                  {formatMoney(totals.subtotalHtCents, workspace.reporting_currency, 'fr')}
                </span>
              </div>
              {vatExempt293b ? (
                <p className="text-xs font-medium text-amber-800">
                  TVA non applicable, art. 293 B du CGI.
                </p>
              ) : (
                totals.vatBreakdown.map((v) => (
                  <div key={v.rate_bps} className="flex justify-between text-xs text-[#5B6270]">
                    <span>TVA {formatVatRateLabel(v.rate_bps)}</span>
                    <span>{formatMoney(v.vat_cents, workspace.reporting_currency, 'fr')}</span>
                  </div>
                ))
              )}
              <div className="flex justify-between border-t border-[#E5E7EB] pt-2 text-base font-semibold text-[#111318]">
                <span>Total TTC</span>
                <span>{formatMoney(totals.totalTtcCents, workspace.reporting_currency, 'fr')}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#EFEFEF] pt-4">
            <button
              type="button"
              disabled={loading}
              onClick={() => handleSubmit('DRAFT')}
              className="rounded-xl border border-[#D1D5DB] bg-white px-4 py-2 text-sm font-medium text-[#111318] hover:bg-[#F8F9FB] disabled:opacity-50"
            >
              Enregistrer brouillon
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleSubmit('ISSUE')}
              className="rounded-xl border border-[#111318] bg-[#111318] px-4 py-2 text-sm font-medium text-white hover:bg-[#232732] disabled:opacity-50"
            >
              Valider &amp; Numéroter
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleSubmit('ISSUE_AND_FOLLOW')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#D95D24] px-4 py-2 text-sm font-medium text-white hover:bg-[#C04D19] disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              Valider &amp; Suivre dans Recover
            </button>
          </div>
        </section>

        {/* History & Quick Actions */}
        <section className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-sm space-y-3">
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
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                      filterKind === tab.key
                        ? 'bg-[#111318] text-white'
                        : 'bg-[#F4F5F7] text-[#5B6270] hover:text-[#111318]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-1 text-xs"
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
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#5B6270]" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher par numéro (FA-2026...) ou client"
                className="w-full rounded-lg border border-[#E5E7EB] pl-8 pr-3 py-1.5 text-xs focus:border-[#D95D24] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-3">
            {filteredDocs.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white p-8 text-center text-sm text-[#5B6270]">
                Aucun document ne correspond à ces filtres.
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
                    className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-sm space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-[#F4F5F7] px-2 py-0.5 text-[11px] font-semibold text-[#111318]">
                            {formatDocKindLabel(doc.doc_kind)}
                          </span>
                          <span className="text-sm font-semibold text-[#111318]">{docLabel}</span>
                          {doc.is_locked && (
                            <span title="Document verrouillé (inaltérable)">
                              <Lock className="h-3.5 w-3.5 text-[#5B6270]" />
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs font-medium text-[#374151]">
                          {doc.client_name ?? 'Client'}
                        </p>
                        <p className="text-[11px] text-[#5B6270]">
                          Émis le {formatDateISO(doc.issue_date, 'fr')}
                          {doc.due_date ? ` · Échéance ${formatDateISO(doc.due_date, 'fr')}` : ''}
                        </p>
                      </div>

                      <div className="text-right space-y-1">
                        <div className="flex flex-wrap justify-end gap-1">
                          <span
                            className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                          <span
                            title="Statut de suivi & relance"
                            className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${followupBadge.cls}`}
                          >
                            {followupBadge.label}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-[#111318]">
                          {formatMoney(doc.total_cents, doc.currency, 'fr')}
                        </p>
                        {normalizedKind === 'INVOICE' && amountPaid > 0 && remaining > 0 && (
                          <p className="text-[11px] text-amber-700">
                            Reste : {formatMoney(remaining, doc.currency, 'fr')}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Action Bar */}
                    <div className="flex flex-wrap items-center gap-1.5 border-t border-[#F1F3F6] pt-2.5 text-xs">
                      {!demoActive ? (
                        <a
                          href={`/api/quick-docs/${doc.id}/pdf`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] px-2.5 py-1 font-medium text-[#111318] hover:bg-[#F8F9FB]"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          PDF
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setSuccessMsg(
                              `Aperçu PDF disponible après connexion pour ${docLabel} (incluant mentions légales et QR code SEPA) — Action simulée en mode Démo.`
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] px-2.5 py-1 font-medium text-[#111318] hover:bg-[#F8F9FB]"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          PDF
                        </button>
                      )}

                      {canFollowup && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleLaunchFollowup(doc)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#6D28D9] px-2.5 py-1 font-medium text-white hover:bg-[#5B21B6]"
                        >
                          <Send className="h-3 w-3" />
                          Lancer la relance
                        </button>
                      )}

                      {linkedContact && (
                        <button
                          type="button"
                          onClick={() => setContextContact(linkedContact)}
                          className="rounded-lg border border-[#E5E7EB] px-2.5 py-1 font-medium text-[#5B6270] hover:bg-[#F8F9FB]"
                        >
                          Contexte client
                        </button>
                      )}

                      {doc.status === 'DRAFT' && (
                        <>
                          <button
                            type="button"
                            onClick={() => loadDraftIntoEditor(doc)}
                            className="rounded-lg border border-[#E5E7EB] px-2.5 py-1 font-medium text-[#111318] hover:bg-[#F8F9FB]"
                          >
                            Modifier
                          </button>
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
                            className="rounded-lg bg-[#D95D24] px-2.5 py-1 font-medium text-white hover:bg-[#C04D19]"
                          >
                            Valider &amp; Suivre
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => deleteDraftDoc(doc)}
                            className="rounded-lg border border-rose-200 px-2 py-1 text-rose-700 hover:bg-rose-50"
                          >
                            Supprimer
                          </button>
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
                            className="inline-flex items-center gap-1 rounded-lg bg-[#111318] px-2.5 py-1 font-medium text-white hover:bg-[#252A34]"
                          >
                            <RefreshCw className="h-3 w-3" />
                            Convertir en facture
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
                              className="rounded-lg border border-emerald-200 px-2.5 py-1 font-medium text-emerald-700 hover:bg-emerald-50"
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
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 font-medium text-white hover:bg-emerald-700"
                                >
                                  <CheckCircle2 className="h-3 w-3" />
                                  Marquer payée
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPartialPaymentDocId(
                                      partialPaymentDocId === doc.id ? null : doc.id
                                    );
                                    setPartialAmountInput((remaining / 200).toFixed(2).replace('.', ','));
                                    setPartialDate(todayISO);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] px-2.5 py-1 font-medium text-[#111318] hover:bg-[#F8F9FB]"
                                >
                                  <CreditCard className="h-3 w-3" />
                                  Paiement partiel
                                </button>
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
                                className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 font-medium text-amber-800 hover:bg-amber-100"
                              >
                                Suivre dans Recover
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
                              className="rounded-lg border border-[#E5E7EB] px-2.5 py-1 font-medium text-[#5B6270] hover:bg-[#F8F9FB]"
                            >
                              Créer un avoir
                            </button>
                          </>
                        )}
                    </div>

                    {/* Inline partial payment drawer */}
                    {partialPaymentDocId === doc.id && (
                      <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFBFD] p-3 space-y-2 text-xs">
                        <p className="font-semibold text-[#111318]">Enregistrer un encaissement partiel</p>
                        <div className="grid grid-cols-3 gap-2">
                          <input
                            value={partialAmountInput}
                            onChange={(e) => setPartialAmountInput(e.target.value)}
                            placeholder="Montant"
                            className="rounded-lg border border-[#D1D5DB] bg-white px-2 py-1"
                          />
                          <select
                            value={partialMethod}
                            onChange={(e) => setPartialMethod(e.target.value as PaymentMethodType)}
                            className="rounded-lg border border-[#D1D5DB] bg-white px-2 py-1"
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
                            className="rounded-lg border border-[#D1D5DB] bg-white px-2 py-1"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setPartialPaymentDocId(null)}
                            className="rounded-lg border border-[#D1D5DB] px-2.5 py-1"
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
                            className="rounded-lg bg-[#111318] px-2.5 py-1 font-medium text-white"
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
