'use client';

import { useState } from 'react';
import { Loader2, Lock, Sparkles, Tag, UserCheck, X } from 'lucide-react';
import { toast } from 'sonner';
import type { ContactRelationTone, ContactRow } from '@/lib/types';

const SUGGESTED_TAGS = ['Client fidèle', 'VIP', 'Sensible', 'Premier devis', 'Recommandé par...'];

interface ContactContextModalProps {
  open: boolean;
  contact: ContactRow | null;
  isDemoMode?: boolean;
  onClose: () => void;
  onSaved: (updated: ContactRow) => void;
}

export function ContactContextModal({
  open,
  contact,
  isDemoMode = false,
  onClose,
  onSaved,
}: ContactContextModalProps) {
  const [relationTone, setRelationTone] = useState<ContactRelationTone>(
    contact?.relation_tone ?? 'WARM_VOUS'
  );
  const [preferredName, setPreferredName] = useState(
    contact?.preferred_name ?? contact?.first_name ?? ''
  );
  const [relationshipContext, setRelationshipContext] = useState(
    contact?.relationship_context ?? ''
  );
  const [tags, setTags] = useState<string[]>(contact?.tags ?? []);
  const [internalNotes, setInternalNotes] = useState(contact?.internal_notes ?? '');
  const [saving, setSaving] = useState(false);

  if (!open || !contact) return null;

  const toggleTag = (tag: string) => {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const updatedLocal: ContactRow = {
      ...contact,
      relation_tone: relationTone,
      preferred_name: preferredName.trim() || null,
      relationship_context: relationshipContext.trim() || null,
      tags,
      internal_notes: internalNotes.trim() || null,
    };

    if (isDemoMode) {
      onSaved(updatedLocal);
      toast.info('Contexte mis à jour en mode Démo — passez à Standard / Pro pour le conserver sur vos vrais clients.');
      onClose();
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/contacts/${contact.id}/context`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          relationTone,
          preferredName: preferredName.trim() || null,
          relationshipContext: relationshipContext.trim() || null,
          tags,
          internalNotes: internalNotes.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.contact) {
        toast.error('Impossible d’enregistrer le contexte client.');
        return;
      }
      onSaved(json.contact as ContactRow);
      toast.success('Contexte & familiarité enregistrés\u00A0!');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111018]/35 p-4">
      <div className="w-full max-w-lg rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]">
              <UserCheck className="h-4 w-4" strokeWidth={1.5} />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--ink-primary)]">
                Contexte &amp; familiarité — {contact.display_name}
              </h3>
              <p className="text-xs text-[var(--ink-secondary)]">{contact.email_primary}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="rounded-[5px] border border-transparent p-1.5 text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-hairline)] hover:bg-[var(--bg-hover)]"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Ton de relation
              </label>
              <select
                value={relationTone}
                onChange={(e) => setRelationTone(e.target.value as ContactRelationTone)}
                className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
              >
                <option value="WARM_VOUS">Vouvoiement chaleureux</option>
                <option value="FORMAL_VOUS">Vouvoiement formel</option>
                <option value="TU">Tutoiement</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                Prénom / Surnom d’usage
              </label>
              <input
                value={preferredName}
                onChange={(e) => setPreferredName(e.target.value)}
                placeholder="ex. Claire"
                className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)]">
              <Sparkles className="h-3.5 w-3.5 text-[var(--brand-accent-text)]" strokeWidth={1.5} />
              Contexte relationnel (utilisable par l’IA et les relances)
            </label>
            <textarea
              rows={2}
              value={relationshipContext}
              onChange={(e) => setRelationshipContext(e.target.value)}
              placeholder="Ex. Rencontré au salon de Nancy · attend le retour de son associé Marc · préfère être appelé le matin"
              className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)]"
            />
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)]">
              <Tag className="h-3.5 w-3.5" strokeWidth={1.5} />
              Tags rapides
            </label>
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED_TAGS.map((tag) => {
                const active = tags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`rounded-[5px] border px-2.5 py-1 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[var(--brand-accent)] bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-[6px] border border-[var(--border-hairline)] border-l-2 border-l-[#64748B] bg-[var(--bg-canvas)] p-3.5 space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)]">
              <Lock className="h-3.5 w-3.5 text-[var(--ink-secondary)]" strokeWidth={1.5} />
              Note interne privée (strictement confidentielle)
            </label>
            <p className="text-xs text-[var(--ink-secondary)]">
              Jamais incluse dans un email ni transmise dans les contextes de rédaction envoyés aux clients.
            </p>
            <textarea
              rows={2}
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
              placeholder="Ex. Retards récurrents en fin de trimestre — relancer dès J+3."
              className="w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--brand-accent)]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              Fermer
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-[6px] bg-[var(--brand-accent)] px-4 py-2 text-xs font-semibold text-[var(--brand-accent-ink)] transition-opacity hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Enregistrer le contexte
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
