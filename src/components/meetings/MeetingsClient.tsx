'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  NotebookPen,
  Mic,
  MicOff,
  Sparkles,
  Send,
  Search,
  CheckCircle2,
  Loader2,
  Save,
  UserPlus,
  Calendar,
  AlertCircle,
  MessageSquare,
} from 'lucide-react';
import { toast } from 'sonner';
import { HelpTip } from '@/components/ui/HelpTip';
import { ContactContextModal } from '@/components/contacts/ContactContextModal';
import { formatDateISO, addDaysISO } from '@/lib/billing/dates';
import type { ContactRow, MeetingNoteRow, MeetingType, ReceivableRow, WorkspaceRow } from '@/lib/types';

interface MeetingsClientProps {
  workspace: WorkspaceRow;
  todayISO: string;
  initialNotes: MeetingNoteRow[];
  initialContacts: ContactRow[];
  initialReceivables: ReceivableRow[];
  isDemoMode?: boolean;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const MEETING_TYPE_LABELS: Record<MeetingType, string> = {
  CALL: 'Appel téléphonique',
  VIDEO: 'Visio / Réunion',
  IN_PERSON: 'RDV physique',
  EVENT: 'Échange salon / réseau',
};

export function MeetingsClient({
  workspace,
  todayISO,
  initialNotes,
  initialContacts,
  initialReceivables,
  isDemoMode = false,
}: MeetingsClientProps) {
  const [notes, setNotes] = useState<MeetingNoteRow[]>(initialNotes);
  const [contacts, setContacts] = useState<ContactRow[]>(initialContacts);
  const [contextContact, setContextContact] = useState<ContactRow | null>(null);

  // Form state
  const [meetingType, setMeetingType] = useState<MeetingType>('CALL');
  const [meetingDate, setMeetingDate] = useState(todayISO);
  const [createNewContact, setCreateNewContact] = useState(initialContacts.length === 0);
  const [selectedContactId, setSelectedContactId] = useState<string>(initialContacts[0]?.id ?? '');
  const [quickFirstName, setQuickFirstName] = useState('');
  const [quickDisplayName, setQuickDisplayName] = useState('');
  const [quickEmail, setQuickEmail] = useState('');
  const [selectedReceivableId, setSelectedReceivableId] = useState('');
  const [rawNotes, setRawNotes] = useState('');

  // Voice dictation state
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  // AI Draft analysis state
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [aiSummary, setAiSummary] = useState<string[]>([]);
  const [aiObjections, setAiObjections] = useState<string[]>([]);
  const [aiNextAction, setAiNextAction] = useState('');
  const [aiSuggestedDueDate, setAiSuggestedDueDate] = useState(addDaysISO(todayISO, 2));
  const [aiRelationshipCue, setAiRelationshipCue] = useState('');
  const [applyCueToContact, setApplyCueToContact] = useState(true);
  const [followupSubject, setFollowupSubject] = useState('');
  const [followupBody, setFollowupBody] = useState('');
  const [hasAnalysis, setHasAnalysis] = useState(false);

  // History filters
  const [historySearch, setHistorySearch] = useState('');
  const [historyTypeFilter, setHistoryTypeFilter] = useState<'ALL' | MeetingType>('ALL');

  const contactById = useMemo(() => new Map(contacts.map((c) => [c.id, c])), [contacts]);
  const selectedContact = selectedContactId ? contactById.get(selectedContactId) ?? null : null;
  const selectedReceivable = selectedReceivableId
    ? initialReceivables.find((r) => r.id === selectedReceivableId) ?? null
    : null;

  const toggleVoiceDictation = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      toast.info('Dictée vocale non prise en charge sur ce navigateur — saisissez ou collez vos notes directement.');
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'fr-FR';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (event) => {
      const additions: string[] = [];
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        if (event.results[i].isFinal) {
          additions.push(event.results[i][0].transcript.trim());
        }
      }
      if (additions.length > 0) {
        setRawNotes((prev) => `${prev ? `${prev} ` : ''}${additions.join(' ')}`);
      }
    };
    rec.onerror = () => {
      setListening(false);
      toast.error('Micro indisponible ou permission refusée.');
    };
    rec.onend = () => {
      setListening(false);
    };

    recognitionRef.current = rec;
    rec.start();
    setListening(true);
  };

  const handleAnalyze = async () => {
    if (rawNotes.trim().length < 5) {
      toast.error('Saisissez quelques notes avant de lancer l’analyse IA.');
      return;
    }

    if (isDemoMode) {
      const cName = createNewContact ? quickDisplayName || 'Client' : selectedContact?.display_name || 'Client';
      const firstName = createNewContact
        ? quickFirstName
        : selectedContact?.preferred_name || selectedContact?.first_name || '';
      const docPart = selectedReceivable ? ` (${selectedReceivable.doc_number})` : '';
      const sentences = rawNotes
        .split(/[\n.!?]+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 3)
        .slice(0, 3);
      setAiSummary(sentences.length ? sentences : ['Point d’avancement positif suite à votre échange.']);
      setAiObjections(
        rawNotes.toLowerCase().includes('budget') || rawNotes.toLowerCase().includes('associ')
          ? ['Validation interne / budget à confirmer']
          : []
      );
      setAiNextAction(`Envoyer le récapitulatif personnalisé à ${cName} et valider le calendrier.`);
      setAiSuggestedDueDate(addDaysISO(todayISO, 2));
      setAiRelationshipCue(sentences[0] ?? 'Suivi post-RDV planifié');
      setFollowupSubject(`Suite à ${MEETING_TYPE_LABELS[meetingType].toLowerCase()}${docPart} — ${cName}`);
      setFollowupBody(
        `${firstName ? `Bonjour ${firstName},` : 'Bonjour,'}\n\nMerci pour notre échange d’aujourd’hui${docPart}.\n\nVoici les points clés retenus :\n${(sentences.length ? sentences : ['Suite du dossier'])
          .map((s) => `• ${s}`)
          .join('\n')}\n\nJe reste disponible si vous souhaitez ajuster quoi que ce soit.\n\n${
          workspace.signature_text || 'Bien cordialement,'
        }`
      );
      setHasAnalysis(true);
      toast.success('Analyse IA simulée (Mode Démo) — vérifiez le brouillon avant envoi.');
      return;
    }

    setAnalyzing(true);
    try {
      const res = await fetch('/api/meetings/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          meetingType,
          meetingDate,
          rawNotes,
          contactName: createNewContact ? quickDisplayName : selectedContact?.display_name ?? '',
          contactFirstName: createNewContact
            ? quickFirstName
            : selectedContact?.preferred_name || selectedContact?.first_name || '',
          relationTone: selectedContact?.relation_tone ?? 'WARM_VOUS',
          docNumber: selectedReceivable?.doc_number ?? '',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || 'Analyse impossible pour le moment.');
        return;
      }
      setAiSummary(data.summary ?? []);
      setAiObjections(data.objections ?? []);
      setAiNextAction(data.nextAction ?? '');
      setAiSuggestedDueDate(data.suggestedDueDate ?? addDaysISO(todayISO, 2));
      setAiRelationshipCue(data.relationshipCue ?? '');
      setFollowupSubject(data.followupSubject ?? '');
      setFollowupBody(data.followupBody ?? '');
      setHasAnalysis(true);
      toast.success('Synthèse IA prête\u00A0! Relisez et validez avant envoi.');
    } catch {
      toast.error('Erreur réseau lors de l’analyse.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveNote = async (sendToApproval: boolean) => {
    if (!rawNotes.trim()) {
      toast.error('Saisissez vos notes avant d’enregistrer.');
      return;
    }
    if (createNewContact && (!quickDisplayName.trim() || !quickEmail.trim())) {
      toast.error('Indiquez le nom / entreprise et l’email du nouveau contact.');
      return;
    }
    if (!createNewContact && !selectedContactId && sendToApproval) {
      toast.error('Sélectionnez ou créez un contact pour envoyer dans la file d’approbation.');
      return;
    }

    if (isDemoMode) {
      let contactId = selectedContactId || null;
      if (createNewContact && quickDisplayName.trim()) {
        const newContact: ContactRow = {
          id: `demo-contact-${Date.now()}`,
          workspace_id: workspace.id,
          display_name: quickDisplayName.trim(),
          first_name: quickFirstName.trim() || null,
          preferred_name: quickFirstName.trim() || null,
          email_primary: quickEmail.trim(),
          email_cc: [],
          email_bounced: false,
          locale: 'fr',
          country_code: 'FR',
          relation_tone: 'WARM_VOUS',
          relationship_context: applyCueToContact ? aiRelationshipCue : null,
          tags: [],
          reminders_enabled: true,
          unsubscribed_marketing: false,
          unsubscribed_at: null,
          is_vip_manual_only: false,
          external_provider: null,
          external_id: null,
          internal_notes: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        setContacts((prev) => [newContact, ...prev]);
        contactId = newContact.id;
        setCreateNewContact(false);
        setSelectedContactId(newContact.id);
      }

      const demoNote: MeetingNoteRow = {
        id: `demo-note-${Date.now()}`,
        workspace_id: workspace.id,
        contact_id: contactId,
        receivable_id: selectedReceivableId || null,
        quick_document_id: null,
        meeting_type: meetingType,
        meeting_date: meetingDate,
        raw_notes: rawNotes.trim(),
        ai_summary_json: aiSummary,
        ai_objections_json: aiObjections,
        ai_next_action: aiNextAction || null,
        ai_suggested_due_date: aiSuggestedDueDate || null,
        ai_relationship_cues: aiRelationshipCue || null,
        ai_followup_subject: followupSubject || null,
        ai_followup_body: followupBody || null,
        sent_to_approval: sendToApproval,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      setNotes((prev) => [demoNote, ...prev]);
      setRawNotes('');
      setHasAnalysis(false);
      toast.success(
        sendToApproval
          ? 'Note enregistrée & relance ajoutée à « À approuver aujourd’hui » — Action simulée en mode Démo.'
          : 'Note enregistrée dans l’historique — Action simulée en mode Démo.'
      );
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/meetings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          meetingType,
          meetingDate,
          rawNotes: rawNotes.trim(),
          contactId: createNewContact ? null : selectedContactId || null,
          quickContact: createNewContact
            ? {
                displayName: quickDisplayName.trim(),
                firstName: quickFirstName.trim(),
                email: quickEmail.trim(),
              }
            : null,
          receivableId: selectedReceivableId || null,
          aiSummary,
          aiObjections,
          aiNextAction: aiNextAction || null,
          aiSuggestedDueDate: aiSuggestedDueDate || null,
          aiRelationshipCues: aiRelationshipCue || null,
          applyRelationshipCue: applyCueToContact,
          aiFollowupSubject: followupSubject || null,
          aiFollowupBody: followupBody || null,
          sendToApproval,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || 'Impossible d’enregistrer cette note.');
        return;
      }
      setNotes((prev) => [data.note, ...prev]);
      if (data.contact) {
        setContacts((prev) => {
          const exists = prev.some((c) => c.id === data.contact.id);
          return exists ? prev.map((c) => (c.id === data.contact.id ? data.contact : c)) : [data.contact, ...prev];
        });
        setCreateNewContact(false);
        setSelectedContactId(data.contact.id);
      }
      setRawNotes('');
      setHasAnalysis(false);
      toast.success(
        data.sentToApproval
          ? 'Note enregistrée & brouillon envoyé vers la file d’approbation (Suivi post-appel)\u00A0!'
          : 'Note post-RDV enregistrée.'
      );
    } catch {
      toast.error('Erreur réseau.');
    } finally {
      setSaving(false);
    }
  };

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return notes.filter((n) => {
      if (historyTypeFilter !== 'ALL' && n.meeting_type !== historyTypeFilter) return false;
      if (q) {
        const contact = n.contact_id ? contactById.get(n.contact_id) : undefined;
        const hay = `${n.raw_notes} ${n.ai_next_action ?? ''} ${contact?.display_name ?? ''} ${n.meeting_date}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [notes, historySearch, historyTypeFilter, contactById]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--brand-accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--brand-accent-text)]">
            <NotebookPen className="h-3.5 w-3.5" strokeWidth={1.5} />
            Mémoire commerciale &amp; suivi post-appel
          </span>
          <div className="mt-2 flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
              Pense-bête RDV
            </h1>
            <HelpTip
              title="Notes post-RDV & suivi IA"
              description="Consignez vos notes à chaud (clavier ou dictée vocale). L’IA extrait le résumé, les objections, la prochaine action et prépare un email personnalisé envoyé dans « À approuver aujourd’hui »."
              guideHref="/aide"
            />
          </div>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Résumés IA et relances post-appel.
          </p>
        </div>

        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
        >
          Voir la file d’approbation
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Entry Form + AI Preview */}
        <section className="space-y-5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 lg:col-span-7">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Type d’échange
              </label>
              <select
                value={meetingType}
                onChange={(e) => setMeetingType(e.target.value as MeetingType)}
                className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
              >
                <option value="CALL">Appel téléphonique</option>
                <option value="VIDEO">Visio / Réunion</option>
                <option value="IN_PERSON">RDV physique</option>
                <option value="EVENT">Échange salon / réseau</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Date du RDV
              </label>
              <input
                type="date"
                value={meetingDate}
                onChange={(e) => setMeetingDate(e.target.value)}
                className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs tabular-nums text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
              />
            </div>
          </div>

          {/* Contact Selection or Quick Create */}
          <div className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--ink-primary)]">Contact / Entreprise</span>
              <div className="flex items-center gap-2">
                {!createNewContact && selectedContact && (
                  <button
                    type="button"
                    onClick={() => setContextContact(selectedContact)}
                    className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-semibold text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)]"
                  >
                    Contexte &amp; familiarité
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCreateNewContact((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-[5px] border border-[var(--brand-accent)]/30 bg-[var(--brand-accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--brand-accent-text)] transition-colors hover:bg-[var(--bg-hover)]"
                >
                  <UserPlus className="h-3 w-3" strokeWidth={1.5} />
                  {createNewContact ? 'Choisir un contact existant' : 'Nouveau contact rapide'}
                </button>
              </div>
            </div>

            {createNewContact ? (
              <div className="grid gap-2.5 sm:grid-cols-3">
                <input
                  value={quickFirstName}
                  onChange={(e) => setQuickFirstName(e.target.value)}
                  placeholder="Prénom"
                  className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
                />
                <input
                  value={quickDisplayName}
                  onChange={(e) => setQuickDisplayName(e.target.value)}
                  placeholder="Entreprise / Nom *"
                  className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
                />
                <input
                  type="email"
                  value={quickEmail}
                  onChange={(e) => setQuickEmail(e.target.value)}
                  placeholder="Email pro *"
                  className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
                />
              </div>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2">
                <select
                  value={selectedContactId}
                  onChange={(e) => setSelectedContactId(e.target.value)}
                  className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
                >
                  <option value="">Sélectionner un contact…</option>
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.display_name} ({c.email_primary})
                    </option>
                  ))}
                </select>

                <select
                  value={selectedReceivableId}
                  onChange={(e) => setSelectedReceivableId(e.target.value)}
                  className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
                >
                  <option value="">Lier à un devis / facture (optionnel)</option>
                  {initialReceivables.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.doc_number}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Raw notes + Voice Dictation */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-[var(--ink-secondary)]">
                Notes brutes de l’échange
              </label>
              <button
                type="button"
                onClick={toggleVoiceDictation}
                className={`inline-flex items-center gap-1.5 rounded-[5px] px-3 py-1 text-xs font-semibold transition-colors ${
                  listening
                    ? 'bg-[#C24136] text-white animate-pulse'
                    : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                {listening ? <MicOff className="h-3.5 w-3.5" strokeWidth={1.5} /> : <Mic className="h-3.5 w-3.5" strokeWidth={1.5} />}
                {listening ? 'Arrêter la dictée' : 'Dicter au micro'}
              </button>
            </div>

            <textarea
              rows={5}
              value={rawNotes}
              onChange={(e) => setRawNotes(e.target.value)}
              placeholder="Ex. : Appel avec Claire — très intéressée par le devis, attend le retour de son associé vendredi matin pour lancer le chantier. Préfère recevoir un récapitulatif court par email…"
              className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5 text-sm leading-relaxed text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={saving || !rawNotes.trim()}
              onClick={() => void handleSaveNote(false)}
              className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" strokeWidth={1.5} />
              Enregistrer en brouillon
            </button>

            <button
              type="button"
              disabled={analyzing || rawNotes.trim().length < 5}
              onClick={() => void handleAnalyze()}
              className="inline-flex items-center gap-2 rounded-[6px] bg-[var(--brand-accent)] px-4 py-2 text-xs font-semibold text-[var(--brand-accent-ink)] transition-opacity hover:bg-[var(--brand-accent-hover)] disabled:opacity-50"
            >
              {analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" strokeWidth={1.5} />}
              Analyser avec l’IA &amp; préparer le suivi
            </button>
          </div>

          {/* AI Structured Output Panel */}
          {hasAnalysis && (
            <div className="space-y-4 rounded-[6px] border border-[var(--border-hairline)] border-l-2 border-l-[var(--brand-accent)] bg-[var(--bg-canvas)] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--brand-accent-text)]">
                  <Sparkles className="h-4 w-4" strokeWidth={1.5} />
                  Synthèse IA &amp; brouillon de suivi
                </span>
                <span className="text-xs text-[var(--ink-muted)]">Relisez et ajustez avant d’envoyer en file</span>
              </div>

              {aiSummary.length > 0 && (
                <div>
                  <div className="text-xs font-bold uppercase tracking-wide text-[var(--ink-muted)]">
                    Résumé clé
                  </div>
                  <ul className="mt-1 space-y-1 text-xs text-[var(--ink-primary)]">
                    {aiSummary.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1F5E42]" strokeWidth={1.5} />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {aiObjections.length > 0 && (
                <div className="rounded-[6px] border border-[var(--border-hairline)] border-l-2 border-l-[#D97706] bg-[#FDF6E9] p-3">
                  <div className="text-xs font-bold uppercase tracking-wide text-[#8A5300]">
                    Objections / Points d’attention détectés
                  </div>
                  <ul className="mt-1 space-y-1 text-xs text-[#8A5300]">
                    {aiObjections.map((obj, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
                        <span>{obj}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                    Prochaine action recommandée
                  </label>
                  <input
                    value={aiNextAction}
                    onChange={(e) => setAiNextAction(e.target.value)}
                    className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                    Échéance suggérée
                  </label>
                  <input
                    type="date"
                    value={aiSuggestedDueDate}
                    onChange={(e) => setAiSuggestedDueDate(e.target.value)}
                    className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs tabular-nums text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
                  />
                </div>
              </div>

              <div className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 space-y-2">
                <label className="block text-xs font-semibold text-[var(--ink-secondary)]">
                  Repère relationnel proposé (à valider manuellement)
                </label>
                <input
                  value={aiRelationshipCue}
                  onChange={(e) => setAiRelationshipCue(e.target.value)}
                  className="w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
                />
                <label className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
                  <input
                    type="checkbox"
                    checked={applyCueToContact}
                    onChange={(e) => setApplyCueToContact(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[var(--brand-accent)]"
                  />
                  Ajouter ce repère au contexte relationnel de la fiche contact
                </label>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wide text-[var(--ink-muted)]">
                  Brouillon d’email post-RDV (Playbook Suivi post-appel)
                </div>
                <input
                  value={followupSubject}
                  onChange={(e) => setFollowupSubject(e.target.value)}
                  placeholder="Objet de l’email"
                  className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
                />
                <textarea
                  rows={6}
                  value={followupBody}
                  onChange={(e) => setFollowupBody(e.target.value)}
                  className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-xs leading-relaxed text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveNote(true)}
                  className="inline-flex items-center gap-2 rounded-[6px] bg-[var(--brand-accent)] px-4 py-2 text-xs font-semibold text-[var(--brand-accent-ink)] transition-opacity hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
                >
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" strokeWidth={1.5} />}
                  Envoyer vers la file d’approbation
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Right: Filterable History */}
        <section className="space-y-4 lg:col-span-5">
          <div className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-3">
            <h2 className="text-sm font-bold text-[var(--ink-primary)]">
              Historique des échanges (<span className="tabular-nums">{notes.length}</span>)
            </h2>

            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" strokeWidth={1.5} />
                <input
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Filtrer par contact, note ou date…"
                  className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] py-1.5 pl-8 pr-3 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
                />
              </div>
              <select
                value={historyTypeFilter}
                onChange={(e) => setHistoryTypeFilter(e.target.value as 'ALL' | MeetingType)}
                className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
              >
                <option value="ALL">Tous types</option>
                <option value="CALL">Appel</option>
                <option value="VIDEO">Visio</option>
                <option value="IN_PERSON">RDV physique</option>
                <option value="EVENT">Salon / réseau</option>
              </select>
            </div>
          </div>

          <div className="space-y-3">
            {filteredHistory.length === 0 ? (
              <div className="rounded-[6px] border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center">
                <MessageSquare className="mx-auto h-6 w-6 text-[var(--ink-muted)]" strokeWidth={1.5} />
                <p className="mt-2 text-sm font-semibold text-[var(--ink-primary)]">
                  Aucune note post-RDV pour l’instant
                </p>
                <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                  Consignez votre prochain appel ci-contre.
                </p>
              </div>
            ) : (
              filteredHistory.map((item) => {
                const contact = item.contact_id ? contactById.get(item.contact_id) : undefined;
                return (
                  <article
                    key={item.id}
                    className="space-y-2.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded-[5px] bg-[var(--bg-sidebar)] px-2 py-0.5 text-xs font-semibold text-[var(--ink-primary)]">
                          {MEETING_TYPE_LABELS[item.meeting_type]}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs tabular-nums text-[var(--ink-muted)]">
                          <Calendar className="h-3 w-3" strokeWidth={1.5} />
                          {formatDateISO(item.meeting_date, 'fr')}
                        </span>
                      </div>

                      {item.sent_to_approval ? (
                        <span className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#ECF6F1] px-2 py-0.5 text-xs font-semibold text-[#1F5E42]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#1F7A54]" />
                          Dans file d’approbation
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#F2F4F7] px-2 py-0.5 text-xs font-medium text-[var(--ink-secondary)]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#64748B]" />
                          Note archivée
                        </span>
                      )}
                    </div>

                    {contact && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[var(--ink-primary)]">
                          {contact.display_name}
                        </span>
                        <button
                          type="button"
                          onClick={() => setContextContact(contact)}
                          className="text-xs font-semibold text-[var(--brand-accent-text)] hover:underline"
                        >
                          Contexte client
                        </button>
                      </div>
                    )}

                    {item.ai_summary_json?.length > 0 ? (
                      <ul className="space-y-1 text-xs text-[var(--ink-secondary)]">
                        {item.ai_summary_json.map((line, i) => (
                          <li key={i}>• {line}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-[var(--ink-secondary)]">{item.raw_notes}</p>
                    )}

                    {item.ai_next_action && (
                      <div className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--ink-primary)]">
                        <strong>Prochaine action :</strong> {item.ai_next_action}
                        {item.ai_suggested_due_date
                          ? ` (${formatDateISO(item.ai_suggested_due_date, 'fr')})`
                          : ''}
                      </div>
                    )}
                  </article>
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
        isDemoMode={isDemoMode}
        onClose={() => setContextContact(null)}
        onSaved={(updated) => {
          setContacts((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
        }}
      />
    </div>
  );
}
