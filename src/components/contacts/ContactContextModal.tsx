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
      toast.info('Contexte mis à jour en mode Démo — passez à Solo / Pro pour le conserver sur vos vrais clients.');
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-3xl border border-border-subtle bg-white p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-avelonn-violet-soft text-avelonn-violet">
              <UserCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-text-primary">
                Contexte &amp; familiarité — {contact.display_name}
              </h3>
              <p className="text-xs text-text-secondary">{contact.email_primary}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="rounded-lg p-1.5 text-text-secondary hover:bg-surface-frame"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">
                Ton de relation
              </label>
              <select
                value={relationTone}
                onChange={(e) => setRelationTone(e.target.value as ContactRelationTone)}
                className="w-full rounded-xl border border-border-subtle bg-surface-frame px-3 py-2 text-xs font-semibold text-text-primary"
              >
                <option value="WARM_VOUS">Vouvoiement chaleureux</option>
                <option value="FORMAL_VOUS">Vouvoiement formel</option>
                <option value="TU">Tutoiement</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">
                Prénom / Surnom d’usage
              </label>
              <input
                value={preferredName}
                onChange={(e) => setPreferredName(e.target.value)}
                placeholder="ex. Claire"
                className="w-full rounded-xl border border-border-subtle bg-surface-frame px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-text-secondary">
              <Sparkles className="h-3.5 w-3.5 text-avelonn-violet" />
              Contexte relationnel (utilisable par l’IA et les relances)
            </label>
            <textarea
              rows={2}
              value={relationshipContext}
              onChange={(e) => setRelationshipContext(e.target.value)}
              placeholder="Ex. Rencontré au salon de Nancy · attend le retour de son associé Marc · préfère être appelé le matin"
              className="w-full rounded-xl border border-border-subtle bg-surface-frame p-3 text-xs"
            />
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-text-secondary">
              <Tag className="h-3.5 w-3.5" />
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
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                      active
                        ? 'border-avelonn-violet bg-avelonn-violet-soft text-avelonn-violet'
                        : 'border-border-subtle bg-white text-text-secondary hover:bg-surface-frame'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <Lock className="h-3.5 w-3.5 text-slate-600" />
              Note interne privée (strictement confidentielle)
            </label>
            <p className="text-[11px] text-slate-600">
              Jamais incluse dans un email ni transmise dans les contextes de rédaction envoyés aux clients.
            </p>
            <textarea
              rows={2}
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
              placeholder="Ex. Retards récurrents en fin de trimestre — relancer dès J+3."
              className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-border-subtle px-4 py-2 text-xs font-semibold text-text-secondary"
            >
              Fermer
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-full bg-avelonn-ink px-5 py-2 text-xs font-semibold text-white hover:bg-avelonn-violet disabled:opacity-60"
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
