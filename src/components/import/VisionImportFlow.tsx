'use client';

import { useEffect, useState, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { UploadCloud, AlertTriangle, CheckCircle2, Sparkles, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { parseAmountToCents } from '@/lib/billing/money';
import { consumePendingDroppedFile } from '@/lib/pending-pdf-drop';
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
  const prefersReducedMotion = useReducedMotion();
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

  const handleFileRef = useRef(handleFile);
  useEffect(() => {
    handleFileRef.current = handleFile;
  });

  useEffect(() => {
    const consumeIfReady = () => {
      const dropped = consumePendingDroppedFile();
      if (dropped) {
        void handleFileRef.current(dropped);
      }
    };
    queueMicrotask(consumeIfReady);
    window.addEventListener('avelonn:pdf-dropped', consumeIfReady);
    return () => {
      window.removeEventListener('avelonn:pdf-dropped', consumeIfReady);
    };
  }, []);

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
        className="relative cursor-pointer overflow-hidden rounded-[6px] border-2 border-dashed border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-8 text-center transition-colors hover:border-[var(--brand-accent)] hover:bg-[var(--brand-accent-soft)]/40"
      >
        {scanning && (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-1 animate-scanline bg-gradient-to-r from-transparent via-[var(--brand-accent)] to-transparent" />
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
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--brand-accent-text)]">
          {draft && !scanning ? (
            <svg viewBox="0 0 24 24" className="h-5 w-5 text-[#1F5E42]" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
              <motion.path
                d="M5 13l4 4L19 7"
                initial={prefersReducedMotion ? false : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.35, ease: 'easeOut' }}
              />
            </svg>
          ) : (
            <UploadCloud className="h-5 w-5" strokeWidth={1.5} />
          )}
        </div>
        <h3 className="mt-3 text-base font-bold text-[var(--ink-primary)]">
          {scanning
            ? 'Analyse IA Vision en cours…'
            : fileName
            ? `Document prêt : ${fileName}`
            : 'Glissez votre facture ou devis (PDF, PNG, JPG, WebP)'}
        </h3>
        <p className="mt-1 text-xs text-[var(--ink-secondary)]">
          10 Mo max · Validation humaine obligatoire avant tout envoi
        </p>

        {scanning && (
          <div className="mx-auto mt-4 max-w-md space-y-2 text-left">
            <div className="h-3 w-full animate-pulse rounded-[5px] bg-[var(--border-hairline)]" />
            <div className="h-3 w-4/5 animate-pulse rounded-[5px] bg-[var(--border-hairline)]" />
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-[6px] border border-[#C24136]/30 bg-[#FCEEEA] px-4 py-3 text-xs font-medium text-[#9B2C2C]">
          {error}
        </div>
      )}

      {draft && (
        <form onSubmit={handleConfirmSave} className="space-y-5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-4">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--brand-accent-text)]" strokeWidth={1.5} />
              <h4 className="text-base font-bold text-[var(--ink-primary)]">Vérification avant activation du suivi</h4>
            </div>
            {draft.sourceSoftwareHint && (
              <span className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)]">
                Source détectée : {draft.sourceSoftwareHint}
              </span>
            )}
          </div>

          {draft.warnings.length > 0 && (
            <div className="rounded-[6px] border border-[var(--border-hairline)] border-l-2 border-l-[#D97706] bg-[#FDF6E9] p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-[#8A5300]">
                <AlertTriangle className="h-4 w-4" strokeWidth={1.5} />
                Points à vérifier (<span className="tabular-nums">{draft.warnings.length}</span>)
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-[#8A5300]">
                {draft.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Type</label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value as 'INVOICE' | 'QUOTE')}
                className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
              >
                <option value="INVOICE">Facture</option>
                <option value="QUOTE">Devis</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Numéro de document *
              </label>
              <input
                required
                value={docNumber}
                onChange={(e) => setDocNumber(e.target.value)}
                className={`w-full rounded-[6px] border px-3 py-2 font-mono text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] ${
                  isAmber('docNumber')
                    ? 'border-[#D97706] bg-[#FDF6E9]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] focus:bg-[var(--bg-surface)]'
                }`}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Client / Entreprise *</label>
              <input
                required
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Prénom du contact</label>
              <input
                value={contactFirstName}
                onChange={(e) => setContactFirstName(e.target.value)}
                placeholder="Ex. Camille"
                className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Email client *</label>
              <input
                type="email"
                required
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className={`w-full rounded-[6px] border px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] ${
                  isAmber('contactEmail') || !contactEmail
                    ? 'border-[#D97706] bg-[#FDF6E9]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] focus:bg-[var(--bg-surface)]'
                }`}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Date d’échéance *</label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className={`w-full rounded-[6px] border px-3 py-2 font-mono text-sm tabular-nums text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] ${
                  isAmber('dueDate') || !dueDate
                    ? 'border-[#D97706] bg-[#FDF6E9]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] focus:bg-[var(--bg-surface)]'
                }`}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Montant total TTC *</label>
              <input
                required
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="1250.00"
                className={`w-full rounded-[6px] border px-3 py-2 font-mono text-sm tabular-nums text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] ${
                  isAmber('totalAmount') || !amountInput
                    ? 'border-[#D97706] bg-[#FDF6E9]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] focus:bg-[var(--bg-surface)]'
                }`}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Déjà réglé</label>
              <input
                value={paidInput}
                onChange={(e) => setPaidInput(e.target.value)}
                className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-sm tabular-nums text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Devise</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
                >
                  <option value="EUR">EUR</option>
                  <option value="USD">USD</option>
                  <option value="GBP">GBP</option>
                  <option value="CHF">CHF</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Langue</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as 'fr' | 'en')}
                  className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
                >
                  <option value="fr">FR</option>
                  <option value="en">EN</option>
                </select>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Lien de paiement Stripe / PayPal (optionnel)
              </label>
              <input
                type="url"
                value={paymentUrl}
                onChange={(e) => setPaymentUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Note de contexte (optionnelle)
              </label>
              <input
                value={contextNote}
                onChange={(e) => setContextNote(e.target.value)}
                placeholder="Ex. Validé avec le client le 12/12"
                className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-[6px] bg-[var(--brand-accent)] px-5 py-2 text-sm font-semibold text-[var(--brand-accent-ink)] transition-opacity hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} />}
              Enregistrer &amp; activer le suivi
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
