'use client';

import { useState, useRef } from 'react';
import { UploadCloud, AlertTriangle, CheckCircle2, Sparkles, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { parseAmountToCents } from '@/lib/billing/money';
import type { ExtractedReceivableDraft } from '@/lib/recover/vision-extractor';

interface VisionImportFlowProps {
  defaultCurrency?: string;
  defaultLocale?: 'fr' | 'en';
  isDemo?: boolean;
  onSaved?: () => void;
}

export function VisionImportFlow({
  defaultCurrency = 'EUR',
  defaultLocale = 'fr',
  isDemo = false,
  onSaved,
}: VisionImportFlowProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [storagePath, setStoragePath] = useState<string | null>(null);
  const [draft, setDraft] = useState<ExtractedReceivableDraft | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Editable form state after extraction
  const [docType, setDocType] = useState<'INVOICE' | 'QUOTE'>('INVOICE');
  const [docNumber, setDocNumber] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactFirstName, setContactFirstName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [issueDate, setIssueDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [currency, setCurrency] = useState(defaultCurrency);
  const [amountInput, setAmountInput] = useState('');
  const [paidInput, setPaidInput] = useState('0');
  const [language, setLanguage] = useState<'fr' | 'en'>(defaultLocale);
  const [countryHint, setCountryHint] = useState<'FR' | 'EU' | 'US'>('FR');
  const [paymentUrl, setPaymentUrl] = useState('');
  const [contextNote, setContextNote] = useState('');

  const hydrateFromDraft = (d: ExtractedReceivableDraft) => {
    setDraft(d);
    setDocType(d.docType);
    setDocNumber(d.docNumber);
    setContactName(d.contactName);
    setContactFirstName(d.contactFirstName ?? '');
    setContactEmail(d.contactEmail ?? '');
    setIssueDate(d.issueDate ?? '');
    setDueDate(d.dueDate ?? '');
    setCurrency(d.currency || defaultCurrency);
    setAmountInput(d.totalCents !== null ? (d.totalCents / 100).toFixed(2) : '');
    setPaidInput((d.amountPaidCents / 100).toFixed(2));
    setLanguage(d.language);
    setCountryHint(d.countryHint);
    setPaymentUrl(d.externalPaymentUrl ?? '');
  };

  const handleFile = async (file: File) => {
    setError(null);
    setFileName(file.name);
    setScanning(true);

    if (isDemo) {
      await new Promise((r) => setTimeout(r, 1100));
      const today = new Date().toISOString().slice(0, 10);
      hydrateFromDraft({
        docType: 'INVOICE',
        docNumber: 'FA-2026-091',
        contactName: 'Maison Galaxie SAS',
        contactFirstName: 'Julie',
        contactEmail: null,
        contactCc: [],
        issueDate: today,
        dueDate: today,
        currency: defaultCurrency,
        totalCents: 189000,
        amountPaidCents: 0,
        language: defaultLocale,
        countryHint: 'FR',
        externalPaymentUrl: null,
        sourceSoftwareHint: 'pennylane',
        confidence: {
          docNumber: 'high',
          contactEmail: 'low',
          totalAmount: 'high',
          dueDate: 'medium',
        },
        warnings: [
          'Email du client absent sur le PDF : à saisir manuellement (surligné en ambre).',
          'Date d’échéance estimée : merci de vérifier avant activation.',
        ],
      });
      setScanning(false);
      toast.success('Simulation IA Vision terminée (Mode Essai) — vérifiez les champs ambre.');
      return;
    }

    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/import/vision', {
        method: 'POST',
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Échec de l’analyse du fichier.');
        toast.error('Impossible d’analyser ce document.');
        return;
      }
      setStoragePath(json.storagePath ?? null);
      if (json.draft) {
        hydrateFromDraft(json.draft as ExtractedReceivableDraft);
        toast.success('Extraction IA terminée — vérifiez les champs surlignés.');
      } else {
        setDraft({
          docType: 'INVOICE',
          docNumber: '',
          contactName: '',
          contactFirstName: null,
          contactEmail: null,
          contactCc: [],
          issueDate: null,
          dueDate: null,
          currency: defaultCurrency,
          totalCents: null,
          amountPaidCents: 0,
          language: defaultLocale,
          countryHint: 'FR',
          externalPaymentUrl: null,
          sourceSoftwareHint: null,
          confidence: { docNumber: 'low', contactEmail: 'low', totalAmount: 'low', dueDate: 'low' },
          warnings: ['Lecture automatique indisponible : veuillez compléter manuellement.'],
        });
        toast.warning('Document importé, saisie manuelle requise.');
      }
    } catch {
      setError('Erreur réseau lors de l’upload.');
    } finally {
      setScanning(false);
    }
  };

  const handleConfirmSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const totalCents = parseAmountToCents(amountInput);
    const paidCents = parseAmountToCents(paidInput) ?? 0;
    if (totalCents === null || totalCents <= 0) {
      setError('Veuillez saisir un montant total valide.');
      return;
    }
    if (!contactEmail.trim() || !docNumber.trim() || !contactName.trim() || !dueDate.trim()) {
      setError('Numéro, client, email et échéance sont obligatoires.');
      return;
    }

    if (isDemo) {
      toast.success(`Dossier ${docNumber.trim()} validé et suivi activé (Mode Essai) !`);
      setDraft(null);
      setFileName(null);
      if (onSaved) onSaved();
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/receivables/import-confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: [
            {
              docType,
              docNumber: docNumber.trim(),
              contactName: contactName.trim(),
              contactFirstName: contactFirstName.trim() || null,
              contactEmail: contactEmail.trim(),
              issueDate: issueDate || null,
              dueDate,
              currency,
              totalCents,
              amountPaidCents: Math.min(paidCents, totalCents),
              language,
              countryHint,
              externalPaymentUrl: paymentUrl.trim() || null,
              pdfStoragePath: storagePath,
              sourceSoftwareHint: draft?.sourceSoftwareHint ?? null,
              contextNote: contextNote.trim() || null,
            },
          ],
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Erreur lors de l’enregistrement.');
        return;
      }
      toast.success('Dossier enregistré et suivi activé !');
      setDraft(null);
      setFileName(null);
      setStoragePath(null);
      if (onSaved) onSaved();
    } catch {
      setError('Erreur réseau.');
    } finally {
      setSaving(false);
    }
  };

  const isAmber = (field: 'docNumber' | 'contactEmail' | 'totalAmount' | 'dueDate') => {
    if (!draft) return false;
    return draft.confidence[field] !== 'high';
  };

  return (
    <div className="space-y-6">
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files[0];
          if (f) void handleFile(f);
        }}
        onClick={() => fileRef.current?.click()}
        className="relative cursor-pointer overflow-hidden rounded-3xl border-2 border-dashed border-border-subtle bg-surface-frame p-8 text-center transition hover:border-avelonn-violet hover:bg-avelonn-violet-soft/25"
      >
        {scanning && (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-2 bg-gradient-to-r from-transparent via-avelonn-violet to-transparent animate-scanline" />
        )}
        <input
          ref={fileRef}
          type="file"
          accept="application/pdf,image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
          }}
        />
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-avelonn-violet-soft text-avelonn-violet">
          {scanning ? <Loader2 className="h-6 w-6 animate-spin" /> : <UploadCloud className="h-6 w-6" />}
        </div>
        <h3 className="mt-3 text-base font-bold text-text-primary">
          {scanning
            ? 'Analyse IA Vision en cours…'
            : fileName
            ? `Document prêt : ${fileName}`
            : 'Glissez votre facture ou devis (PDF, PNG, JPG, WebP)'}
        </h3>
        <p className="mt-1 text-xs text-text-secondary">
          10 Mo max · Validation humaine obligatoire avant tout envoi
        </p>
      </div>

      {error && (
        <div className="rounded-2xl border border-status-overdue/30 bg-status-overdue-bg px-4 py-3 text-xs font-medium text-status-overdue">
          {error}
        </div>
      )}

      {draft && (
        <form onSubmit={handleConfirmSave} className="space-y-5 rounded-3xl border border-border-subtle bg-surface-card p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-4">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-avelonn-violet" />
              <h4 className="text-base font-bold text-text-primary">Vérification avant activation du suivi</h4>
            </div>
            {draft.sourceSoftwareHint && (
              <span className="rounded-full bg-surface-frame px-3 py-1 text-xs font-medium text-text-secondary">
                Source détectée : {draft.sourceSoftwareHint}
              </span>
            )}
          </div>

          {draft.warnings.length > 0 && (
            <div className="rounded-2xl border border-avelonn-amber/50 bg-avelonn-amber-soft p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-status-warn">
                <AlertTriangle className="h-4 w-4" />
                Points à vérifier ({draft.warnings.length})
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-status-warn">
                {draft.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Type</label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value as 'INVOICE' | 'QUOTE')}
                className="w-full rounded-xl border border-border-subtle bg-surface-frame px-3 py-2 text-sm"
              >
                <option value="INVOICE">Facture</option>
                <option value="QUOTE">Devis</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">
                Numéro de document *
              </label>
              <input
                required
                value={docNumber}
                onChange={(e) => setDocNumber(e.target.value)}
                className={`w-full rounded-xl border px-3 py-2 font-mono text-sm ${
                  isAmber('docNumber')
                    ? 'border-avelonn-amber bg-avelonn-amber-soft'
                    : 'border-border-subtle bg-surface-frame'
                }`}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Client / Entreprise *</label>
              <input
                required
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                className="w-full rounded-xl border border-border-subtle bg-surface-frame px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Prénom du contact</label>
              <input
                value={contactFirstName}
                onChange={(e) => setContactFirstName(e.target.value)}
                placeholder="Ex. Camille"
                className="w-full rounded-xl border border-border-subtle bg-surface-frame px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Email client *</label>
              <input
                type="email"
                required
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className={`w-full rounded-xl border px-3 py-2 text-sm ${
                  isAmber('contactEmail') || !contactEmail
                    ? 'border-avelonn-amber bg-avelonn-amber-soft'
                    : 'border-border-subtle bg-surface-frame'
                }`}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Date d’échéance *</label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className={`w-full rounded-xl border px-3 py-2 font-mono text-sm ${
                  isAmber('dueDate') || !dueDate
                    ? 'border-avelonn-amber bg-avelonn-amber-soft'
                    : 'border-border-subtle bg-surface-frame'
                }`}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Montant total TTC *</label>
              <input
                required
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="1250.00"
                className={`w-full rounded-xl border px-3 py-2 font-mono text-sm tabular-nums ${
                  isAmber('totalAmount') || !amountInput
                    ? 'border-avelonn-amber bg-avelonn-amber-soft'
                    : 'border-border-subtle bg-surface-frame'
                }`}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Déjà réglé</label>
              <input
                value={paidInput}
                onChange={(e) => setPaidInput(e.target.value)}
                className="w-full rounded-xl border border-border-subtle bg-surface-frame px-3 py-2 font-mono text-sm tabular-nums"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-text-secondary">Devise</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full rounded-xl border border-border-subtle bg-surface-frame px-2.5 py-2 text-sm"
                >
                  <option value="EUR">EUR</option>
                  <option value="USD">USD</option>
                  <option value="GBP">GBP</option>
                  <option value="CHF">CHF</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-text-secondary">Langue</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as 'fr' | 'en')}
                  className="w-full rounded-xl border border-border-subtle bg-surface-frame px-2.5 py-2 text-sm"
                >
                  <option value="fr">FR</option>
                  <option value="en">EN</option>
                </select>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">
                Lien de paiement Stripe / PayPal (optionnel)
              </label>
              <input
                type="url"
                value={paymentUrl}
                onChange={(e) => setPaymentUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-border-subtle bg-surface-frame px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">
                Note de contexte (optionnelle)
              </label>
              <input
                value={contextNote}
                onChange={(e) => setContextNote(e.target.value)}
                placeholder="Ex. Validé avec le client le 12/12"
                className="w-full rounded-xl border border-border-subtle bg-surface-frame px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="rounded-full border border-border-subtle px-5 py-2.5 text-sm font-semibold text-text-secondary hover:bg-surface-hover"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-full bg-avelonn-ink px-6 py-2.5 text-sm font-semibold text-white hover:bg-avelonn-violet disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              Enregistrer &amp; activer le suivi
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
