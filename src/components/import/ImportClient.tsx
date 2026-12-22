'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Papa from 'papaparse';
import { Sparkles, FileSpreadsheet, PlusCircle, CheckCircle2, Save, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { VisionImportFlow } from './VisionImportFlow';
import { HelpTip } from '@/components/ui/HelpTip';
import { parseAmountToCents } from '@/lib/billing/money';
import { isValidISODate } from '@/lib/billing/dates';
import type { DocType } from '@/lib/recover/default-templates';

interface ImportClientProps {
  defaultCurrency: string;
  defaultLocale: 'fr' | 'en';
  savedCsvMapping: Record<string, string> | null;
  isDemo?: boolean;
}

export function ImportClient({
  defaultCurrency,
  defaultLocale,
  savedCsvMapping,
  isDemo = false,
}: ImportClientProps) {
  const router = useRouter();
  const [tab, setTab] = useState<'vision' | 'csv' | 'quick'>('vision');

  // CSV state
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvRows, setCsvRows] = useState<Array<Record<string, string>>>([]);
  const [mapping, setMapping] = useState<Record<string, string>>(
    savedCsvMapping ?? {
      docNumber: 'numero',
      contactName: 'client',
      contactEmail: 'email',
      dueDate: 'echeance',
      totalAmount: 'montant',
      currency: 'devise',
    }
  );
  const [csvDocType, setCsvDocType] = useState<DocType>('INVOICE');
  const [csvImporting, setCsvImporting] = useState(false);

  // Quick Add state (5 champs)
  const [qType, setQType] = useState<DocType>('INVOICE');
  const [qDocNumber, setQDocNumber] = useState('');
  const [qContactName, setQContactName] = useState('');
  const [qContactEmail, setQContactEmail] = useState('');
  const [qAmount, setQAmount] = useState('');
  const [qDueDate, setQDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [qNote, setQNote] = useState('');
  const [qSaving, setQSaving] = useState(false);

  const handleCsvFile = (file: File) => {
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        if (results.meta.fields?.length) {
          setCsvHeaders(results.meta.fields);
          setCsvRows(results.data);
          toast.success(`${results.data.length} lignes chargées.`);
        } else {
          toast.error('Fichier CSV vide ou sans en-têtes.');
        }
      },
      error: () => toast.error('Lecture CSV impossible.'),
    });
  };

  const handleSaveCsvProfile = async () => {
    if (isDemo) {
      toast.success('Profil CSV mémorisé (Mode Essai).');
      return;
    }
    const res = await fetch('/api/integrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: 'CSV_PROFILE',
        display_name: 'Profil mapping CSV',
        status: 'ACTIVE',
        config_json: { mapping },
      }),
    });
    if (res.ok) toast.success('Profil CSV sauvegardé.');
    else toast.error('Erreur lors de la sauvegarde du profil.');
  };

  const handleCsvImport = async () => {
    const items = csvRows
      .map((row) => {
        const docNumber = (row[mapping.docNumber] || '').trim();
        const contactName = (row[mapping.contactName] || '').trim();
        const contactEmail = (row[mapping.contactEmail] || '').trim();
        const dueDateRaw = (row[mapping.dueDate] || '').trim();
        const totalCents = parseAmountToCents(row[mapping.totalAmount] ?? '0') ?? 0;
        const currency = (row[mapping.currency] || defaultCurrency).trim().slice(0, 3).toUpperCase();
        if (!docNumber || !contactName || !contactEmail || !isValidISODate(dueDateRaw)) {
          return null;
        }
        return {
          docType: csvDocType,
          docNumber,
          contactName,
          contactEmail,
          dueDate: dueDateRaw,
          currency: currency || defaultCurrency,
          totalCents,
          amountPaidCents: 0,
          language: defaultLocale,
          countryHint: 'FR' as const,
          sourceSoftwareHint: 'csv',
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (!items.length) {
      toast.error('Aucune ligne valide trouvée (vérifiez le format YYYY-MM-DD des dates).');
      return;
    }

    if (isDemo) {
      toast.success(`${items.length} dossier(s) simulé(s) importé(s) (Mode Essai) !`);
      router.push('/dashboard');
      return;
    }

    setCsvImporting(true);
    try {
      const res = await fetch('/api/receivables/import-confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items }),
      });
      if (!res.ok) {
        toast.error('Échec de l’import CSV.');
        return;
      }
      toast.success(`${items.length} dossier(s) importé(s) !`);
      router.push('/dashboard');
      router.refresh();
    } finally {
      setCsvImporting(false);
    }
  };

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemo) {
      toast.success(`Dossier ${qDocNumber.trim()} ajouté en Mode Essai !`);
      router.push('/dashboard');
      return;
    }
    const totalCents = parseAmountToCents(qAmount) ?? 0;
    setQSaving(true);
    try {
      const res = await fetch('/api/receivables/import-confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: [
            {
              docType: qType,
              docNumber: qDocNumber.trim(),
              contactName: qContactName.trim(),
              contactEmail: qContactEmail.trim(),
              dueDate: qDueDate,
              currency: defaultCurrency,
              totalCents,
              amountPaidCents: 0,
              language: defaultLocale,
              countryHint: 'FR',
              contextNote: qNote.trim() || null,
              sourceSoftwareHint: 'manual_quick_add',
            },
          ],
        }),
      });
      if (!res.ok) {
        toast.error('Vérifiez les champs saisis.');
        return;
      }
      toast.success('Dossier ajouté au suivi !');
      router.push('/dashboard');
      router.refresh();
    } finally {
      setQSaving(false);
    }
  };

  useEffect(() => {
    const onPdfDropped = () => {
      setTab('vision');
    };
    window.addEventListener('avelonn:pdf-dropped', onPdfDropped);
    return () => window.removeEventListener('avelonn:pdf-dropped', onPdfDropped);
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold text-[var(--ink-primary)]">Importer des dossiers</h1>
          <HelpTip
            title="Importer sans changer de logiciel"
            description="Factures échues, devis dormants, leads ou suivis post-appel — sans changer de logiciel comptable."
          />
        </div>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          PDF, CSV ou saisie rapide.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'vision', label: 'IA Vision (PDF / Photo)', icon: Sparkles },
          { id: 'csv', label: 'Import CSV (profils)', icon: FileSpreadsheet },
          { id: 'quick', label: 'Ajout rapide (5 champs)', icon: PlusCircle },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as 'vision' | 'csv' | 'quick')}
              className={`inline-flex items-center gap-2 rounded-[6px] px-4 py-2 text-sm font-semibold transition-colors ${
                active
                  ? 'bg-[var(--ink-primary)] text-[#090A14]'
                  : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <Icon className="h-4 w-4" strokeWidth={1.5} />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'vision' && (
        <VisionImportFlow
          defaultCurrency={defaultCurrency}
          defaultLocale={defaultLocale}
          isDemo={isDemo}
          onSaved={() => {
            router.push('/dashboard');
            router.refresh();
          }}
        />
      )}

      {tab === 'csv' && (
        <div className="space-y-5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-[var(--ink-primary)]">Importer un export CSV</h2>
              <p className="text-xs text-[var(--ink-secondary)]">
                Compatible Tiime, Pennylane, Stripe, HubSpot, Excel (dates YYYY-MM-DD).
              </p>
            </div>
            <label className="cursor-pointer rounded-[6px] bg-[var(--brand-accent)] px-4 py-2 text-xs font-semibold text-[var(--brand-accent-ink)] transition-opacity hover:bg-[var(--brand-accent-hover)]">
              Choisir un fichier CSV
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleCsvFile(f);
                }}
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Playbook / Type</label>
              <select
                value={csvDocType}
                onChange={(e) => setCsvDocType(e.target.value as DocType)}
                className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
              >
                <option value="INVOICE">Factures (Impayés)</option>
                <option value="QUOTE">Devis dormants</option>
                <option value="LEAD">Leads / Prospection</option>
                <option value="CALL_FOLLOWUP">Suivi post-appel</option>
                <option value="REACTIVATION">Réactivation clients</option>
              </select>
            </div>

            {(['docNumber', 'contactName', 'contactEmail', 'dueDate', 'totalAmount'] as const).map((field) => (
              <div key={field}>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                  Colonne {field}
                </label>
                {csvHeaders.length > 0 ? (
                  <select
                    value={mapping[field] || ''}
                    onChange={(e) => setMapping({ ...mapping, [field]: e.target.value })}
                    className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
                  >
                    <option value="">-- Sélectionner --</option>
                    {csvHeaders.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={mapping[field] || ''}
                    onChange={(e) => setMapping({ ...mapping, [field]: e.target.value })}
                    className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
                  />
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={handleSaveCsvProfile}
              className="inline-flex items-center gap-2 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              <Save className="h-3.5 w-3.5" strokeWidth={1.5} />
              Sauvegarder ce profil de colonnes
            </button>
            <button
              type="button"
              disabled={csvRows.length === 0 || csvImporting}
              onClick={handleCsvImport}
              className="inline-flex items-center gap-2 rounded-[6px] bg-[var(--brand-accent)] px-5 py-2.5 text-sm font-semibold text-[var(--brand-accent-ink)] transition-opacity hover:bg-[var(--brand-accent-hover)] disabled:opacity-50"
            >
              {csvImporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} />}
              Importer {csvRows.length > 0 ? `(${csvRows.length} lignes)` : ''}
            </button>
          </div>
        </div>
      )}

      {tab === 'quick' && (
        <form onSubmit={handleQuickSubmit} className="space-y-4 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Type de dossier *</label>
              <select
                value={qType}
                onChange={(e) => setQType(e.target.value as DocType)}
                className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
              >
                <option value="INVOICE">Facture impayée</option>
                <option value="QUOTE">Devis dormant</option>
                <option value="LEAD">Lead / Prospect</option>
                <option value="CALL_FOLLOWUP">Suivi post-appel</option>
                <option value="REACTIVATION">Réactivation client</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Numéro / Référence *</label>
              <input
                required
                value={qDocNumber}
                onChange={(e) => setQDocNumber(e.target.value)}
                placeholder="Ex. FA-2026-089 ou Appel Démo"
                className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Nom du client *</label>
              <input
                required
                value={qContactName}
                onChange={(e) => setQContactName(e.target.value)}
                placeholder="Studio Horizon"
                className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Email du contact *</label>
              <input
                type="email"
                required
                value={qContactEmail}
                onChange={(e) => setQContactEmail(e.target.value)}
                placeholder="compta@horizon.fr"
                className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Montant ({defaultCurrency})
              </label>
              <input
                value={qAmount}
                onChange={(e) => setQAmount(e.target.value)}
                placeholder="1200.00"
                className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 font-mono text-sm tabular-nums text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Date d’échéance / d’envoi *
              </label>
              <input
                type="date"
                required
                value={qDueDate}
                onChange={(e) => setQDueDate(e.target.value)}
                className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 font-mono text-sm tabular-nums text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Note de contexte</label>
            <input
              value={qNote}
              onChange={(e) => setQNote(e.target.value)}
              placeholder="Ex. Envoi du devis suite à notre visio de mardi"
              className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={qSaving}
              className="inline-flex items-center gap-2 rounded-[6px] bg-[var(--brand-accent)] px-5 py-2.5 text-sm font-semibold text-[var(--brand-accent-ink)] transition-opacity hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
            >
              {qSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} />}
              Activer le suivi
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
