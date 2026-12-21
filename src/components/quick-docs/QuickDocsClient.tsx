'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { FileDown, Plus, Trash2, ArrowRight, Info, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { formatMoney, parseAmountToCents } from '@/lib/billing/money';
import { formatDateISO } from '@/lib/billing/dates';
import type { QuickDocumentRow } from '@/lib/types';

interface LineDraft {
  label: string;
  quantity: number;
  unitPriceInput: string;
}

interface QuickDocsClientProps {
  defaultCurrency: string;
  defaultLocale: 'fr' | 'en';
  initialDocs: QuickDocumentRow[];
  isDemo?: boolean;
}

export function QuickDocsClient({
  defaultCurrency,
  defaultLocale,
  initialDocs,
  isDemo = false,
}: QuickDocsClientProps) {
  const router = useRouter();
  const [docs, setDocs] = useState<QuickDocumentRow[]>(initialDocs);
  const [docKind, setDocKind] = useState<'QUOTE' | 'QUICK_INVOICE'>('QUOTE');
  const [tempRef, setTempRef] = useState(`DV-${new Date().getFullYear()}-001`);
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [lines, setLines] = useState<LineDraft[]>([
    { label: 'Prestation conseil', quantity: 1, unitPriceInput: '950.00' },
  ]);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const totalCents = lines.reduce((sum, l) => {
    const unitCents = parseAmountToCents(l.unitPriceInput) ?? 0;
    return sum + Math.round(l.quantity * unitCents);
  }, 0);

  const handleSubmit = async (transferToRecover: boolean) => {
    if (!clientName.trim() || !clientEmail.trim()) {
      toast.error('Nom et email client requis.');
      return;
    }
    const parsedLines = lines
      .map((l) => ({
        label: l.label.trim(),
        quantity: Number(l.quantity) || 1,
        unit_price_cents: parseAmountToCents(l.unitPriceInput) ?? 0,
      }))
      .filter((l) => l.label.length > 0);

    if (!parsedLines.length) {
      toast.error('Ajoutez au moins une ligne.');
      return;
    }

    if (isDemo) {
      const demoDoc: QuickDocumentRow = {
        id: crypto.randomUUID(),
        workspace_id: 'demo',
        contact_id: null,
        doc_kind: docKind,
        temp_reference: tempRef.trim(),
        issue_date: issueDate,
        due_date: dueDate,
        currency: defaultCurrency,
        lines_json: parsedLines,
        total_cents: totalCents,
        notes: notes.trim() || null,
        status: transferToRecover ? 'TRANSFERRED_TO_RECOVER' : 'DRAFT',
        linked_receivable_id: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      setDocs((prev) => [demoDoc, ...prev]);
      toast.success(
        transferToRecover
          ? 'Document créé et transféré dans Recover (Mode Essai) !'
          : 'Document rapide créé (Mode Essai).'
      );
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/quick-docs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          doc_kind: docKind,
          temp_reference: tempRef.trim(),
          client_name: clientName.trim(),
          client_email: clientEmail.trim(),
          issue_date: issueDate,
          due_date: dueDate,
          currency: defaultCurrency,
          lines: parsedLines,
          notes: notes.trim() || null,
          transferToRecover,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Erreur de création.');
        return;
      }
      setDocs((prev) => [json.doc as QuickDocumentRow, ...prev]);
      toast.success(
        transferToRecover
          ? 'Document créé et transféré dans Recover !'
          : 'Document rapide créé (PDF prêt).'
      );
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-text-primary">Documents rapides</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Outil d’appoint pour éditer un devis ou une note rapide et l’envoyer vers Recover.
        </p>
      </div>

      <div className="flex items-start gap-3 rounded-2xl border border-avelonn-violet/30 bg-avelonn-violet-soft/60 p-4 text-xs text-avelonn-violet-deep">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <strong>Vous utilisez déjà Tiime, Pennylane, Freebe ou QuickBooks ?</strong> Gardez votre logiciel habituel :
          importez simplement vos PDF dans <em>Importer</em> ou mettez votre adresse BCC en copie.
        </div>
      </div>

      <div className="rounded-3xl border border-border-subtle bg-surface-card p-6 space-y-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-text-secondary">Type</label>
            <select
              value={docKind}
              onChange={(e) => setDocKind(e.target.value as 'QUOTE' | 'QUICK_INVOICE')}
              className="w-full rounded-xl border border-border-subtle bg-surface-frame px-3 py-2 text-sm"
            >
              <option value="QUOTE">Devis rapide</option>
              <option value="QUICK_INVOICE">Facture rapide</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-text-secondary">Référence</label>
            <input
              value={tempRef}
              onChange={(e) => setTempRef(e.target.value)}
              className="w-full rounded-xl border border-border-subtle bg-surface-frame px-3 py-2 font-mono text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-text-secondary">Échéance / Validité</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full rounded-xl border border-border-subtle bg-surface-frame px-3 py-2 font-mono text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-text-secondary">Client *</label>
            <input
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Atelier Nord"
              className="w-full rounded-xl border border-border-subtle bg-surface-frame px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-text-secondary">Email client *</label>
            <input
              type="email"
              value={clientEmail}
              onChange={(e) => setClientEmail(e.target.value)}
              placeholder="client@atelier.fr"
              className="w-full rounded-xl border border-border-subtle bg-surface-frame px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-text-secondary">Date d’émission</label>
            <input
              type="date"
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
              className="w-full rounded-xl border border-border-subtle bg-surface-frame px-3 py-2 font-mono text-sm"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-text-secondary">Lignes</span>
            <button
              type="button"
              onClick={() =>
                setLines([...lines, { label: '', quantity: 1, unitPriceInput: '0.00' }])
              }
              className="inline-flex items-center gap-1 text-xs font-semibold text-avelonn-violet hover:underline"
            >
              <Plus className="h-3.5 w-3.5" /> Ajouter une ligne
            </button>
          </div>
          {lines.map((line, i) => (
            <div key={i} className="grid grid-cols-12 gap-2">
              <input
                value={line.label}
                onChange={(e) => {
                  const next = [...lines];
                  next[i] = { ...line, label: e.target.value };
                  setLines(next);
                }}
                placeholder="Description"
                className="col-span-6 rounded-xl border border-border-subtle bg-surface-frame px-3 py-2 text-xs"
              />
              <input
                type="number"
                min={0.1}
                step={0.5}
                value={line.quantity}
                onChange={(e) => {
                  const next = [...lines];
                  next[i] = { ...line, quantity: Number(e.target.value) };
                  setLines(next);
                }}
                className="col-span-2 rounded-xl border border-border-subtle bg-surface-frame px-2 py-2 font-mono text-xs tabular-nums"
              />
              <input
                value={line.unitPriceInput}
                onChange={(e) => {
                  const next = [...lines];
                  next[i] = { ...line, unitPriceInput: e.target.value };
                  setLines(next);
                }}
                placeholder="0.00"
                className="col-span-3 rounded-xl border border-border-subtle bg-surface-frame px-2 py-2 font-mono text-xs tabular-nums"
              />
              <button
                type="button"
                onClick={() => lines.length > 1 && setLines(lines.filter((_, idx) => idx !== i))}
                className="col-span-1 flex items-center justify-center rounded-xl text-text-secondary hover:bg-status-overdue-bg hover:text-status-overdue"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-text-secondary">Notes (optionnel)</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Conditions de règlement, délais..."
            className="w-full rounded-xl border border-border-subtle bg-surface-frame p-3 text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border-subtle pt-4">
          <div className="font-mono text-lg font-bold tabular-nums text-text-primary">
            Total : {formatMoney(totalCents, defaultCurrency, defaultLocale)}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSubmit(false)}
              className="rounded-full border border-border-subtle px-4 py-2 text-xs font-semibold text-text-primary hover:bg-surface-hover"
            >
              Enregistrer en brouillon
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSubmit(true)}
              className="inline-flex items-center gap-2 rounded-full bg-avelonn-ink px-5 py-2 text-xs font-semibold text-white hover:bg-avelonn-violet disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowRight className="h-3.5 w-3.5" />}
              Suivre dans Recover
            </button>
          </div>
        </div>
      </div>

      {docs.length > 0 && (
        <div className="rounded-3xl border border-border-subtle bg-surface-card p-6">
          <h2 className="mb-3 text-sm font-bold text-text-primary">Documents générés</h2>
          <div className="space-y-2">
            {docs.map((doc) => (
              <div
                key={doc.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-surface-frame px-4 py-3 text-xs"
              >
                <div>
                  <span className="font-mono font-bold text-text-primary">{doc.temp_reference}</span>
                  <span className="ml-2 text-text-secondary">
                    {formatDateISO(doc.issue_date, defaultLocale)}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono font-bold tabular-nums text-text-primary">
                    {formatMoney(doc.total_cents, doc.currency, defaultLocale)}
                  </span>
                  <a
                    href={`/api/quick-docs/${doc.id}/pdf`}
                    className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 font-semibold text-avelonn-violet shadow-xs hover:bg-avelonn-violet-soft"
                  >
                    <FileDown className="h-3.5 w-3.5" /> PDF
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
