'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Bot,
  Lock,
  Send,
  Plus,
  Trash2,
  Sparkles,
  Loader2,
  ShieldAlert,
  ArrowRight,
  MessageSquare,
} from 'lucide-react';
import { toast } from 'sonner';
import type { PlanTier } from '@/config/plans';
import type { AiChatMessageRow, AiChatThreadRow } from '@/lib/types';

interface AssistantClientProps {
  planTier: PlanTier;
  monthlyLimit: number;
  initialUsedThisMonth: number;
  initialThreads: AiChatThreadRow[];
  initialMessages: AiChatMessageRow[];
  isLocked: boolean;
  isDemoMode?: boolean;
}

const SAMPLE_PROMPTS: Array<{ label: string; previewAnswer: string }> = [
  {
    label: 'Résume mes impayés prioritaires',
    previewAnswer:
      'Analyse priorisée (aperçu) :\n1. **FA-2026-042 — Studio Lumière SAS (2 450,00 €)** : +15 j de retard, relance J+15 prête en attente d’approbation.\n2. **FA-2026-048 — Maison Verrière (1 380,00 €)** : +7 j de retard, **jamais relancée (0/5)** — action recommandée dès aujourd’hui.\n3. **FA-2026-019 — Maison Verrière (2 900,00 €)** : plafond d’emails atteint — un appel téléphonique direct est conseillé.',
  },
  {
    label: 'Rédige une relance douce pour mon plus gros retard',
    previewAnswer:
      'Proposition de relance courtoise (aperçu) :\n\n**Objet :** Suivi règlement — facture FA-2026-042\n\nBonjour Claire,\nJe me permets de revenir vers vous concernant la facture FA-2026-042 (2 450,00 €). Pourriez-vous me confirmer si le virement est bien programmé cette semaine ?\nSi vous avez déjà effectué ce règlement, merci de répondre simplement à ce message pour nous en informer.\n\nBien cordialement,',
  },
  {
    label: 'Explique les mentions obligatoires d’une facture B2B',
    previewAnswer:
      'Points clés d’une facture B2B FR (aperçu) :\n• Identité légale complète (raison sociale, forme, adresse, SIREN/SIRET, RCS, n° TVA ou mention art. 293 B du CGI).\n• Numéro unique séquentiel sans trou (`FA-2026-XXX`) et date d’échéance.\n• Détail HT, taux de TVA, Total TTC.\n• Mention des pénalités de retard et de l’indemnité forfaitaire de **40 €** pour frais de recouvrement.',
  },
];

export function AssistantClient({
  planTier,
  monthlyLimit,
  initialUsedThisMonth,
  initialThreads,
  initialMessages,
  isLocked,
  isDemoMode = false,
}: AssistantClientProps) {
  const [threads, setThreads] = useState<AiChatThreadRow[]>(initialThreads);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(initialThreads[0]?.id ?? null);
  const [messages, setMessages] = useState<AiChatMessageRow[]>(initialMessages);
  const [usedThisMonth, setUsedThisMonth] = useState(initialUsedThisMonth);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  // Showcase state when locked (0 API cost)
  const [selectedSampleIdx, setSelectedSampleIdx] = useState(0);

  const loadThread = async (threadId: string) => {
    setActiveThreadId(threadId);
    const res = await fetch(`/api/assistant?threadId=${encodeURIComponent(threadId)}`);
    if (res.ok) {
      const data = await res.json();
      setMessages(data.messages ?? []);
    }
  };

  const handleNewThread = () => {
    setActiveThreadId(null);
    setMessages([]);
  };

  const handleDeleteThread = async (threadId: string) => {
    const res = await fetch(`/api/assistant?threadId=${encodeURIComponent(threadId)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      const remaining = threads.filter((t) => t.id !== threadId);
      setThreads(remaining);
      if (activeThreadId === threadId) {
        if (remaining[0]) {
          void loadThread(remaining[0].id);
        } else {
          handleNewThread();
        }
      }
      toast.success('Conversation supprimée.');
    }
  };

  const handleSend = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (text.length < 2) return;
    setSending(true);
    if (!textOverride) setInput('');

    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ threadId: activeThreadId, message: text }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || 'Impossible de contacter l’Assistant IA.');
        return;
      }

      if (!activeThreadId && data.threadId) {
        const newThread: AiChatThreadRow = {
          id: data.threadId,
          workspace_id: '',
          title: text.slice(0, 60),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        setThreads((prev) => [newThread, ...prev]);
        setActiveThreadId(data.threadId);
      }

      setMessages((prev) => [...prev, data.userMessage, data.assistantMessage]);
      if (typeof data.usedThisMonth === 'number') {
        setUsedThisMonth(data.usedThisMonth);
      }
    } catch {
      toast.error('Erreur réseau.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-avelonn-violet-soft px-3 py-1 text-xs font-semibold text-avelonn-violet">
            <Bot className="h-3.5 w-3.5" />
            Assistant IA · Factures, relances &amp; conseils
          </span>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-text-primary">
            Assistant IA Avelonn
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Priorisez vos retards, reformulez un email délicat ou vérifiez vos mentions B2B à partir de votre activité.
          </p>
        </div>

        {!isLocked && (
          <div className="rounded-2xl border border-border-subtle bg-white px-4 py-2 text-right shadow-2xs">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">
              Quota mensuel ({planTier === 'PRO' ? 'Pro' : 'Solo'})
            </div>
            <div className="text-sm font-extrabold text-text-primary">
              {Math.max(0, monthlyLimit - usedThisMonth)} / {monthlyLimit} messages restants
            </div>
          </div>
        )}
      </div>

      {/* Permanent Legal/Accounting Disclaimer Banner */}
      <div className="flex items-center gap-2.5 rounded-2xl border border-border-subtle bg-surface-frame px-4 py-2.5 text-xs text-text-secondary">
        <ShieldAlert className="h-4 w-4 shrink-0 text-text-muted" />
        <span>
          Aide à la rédaction et à la gestion — ne remplace pas un expert-comptable ou un conseil juridique. Aucun email n’est envoyé sans votre validation.
        </span>
      </div>

      {isLocked ? (
        /* Locked Vitrine Showcase (0 EUR API cost in Demo & Trial) */
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 rounded-3xl border border-border-subtle bg-surface-card p-6 shadow-xs lg:col-span-5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
              <Lock className="h-3.5 w-3.5" />
              Inclus dès Solo (100/mois) &amp; Pro (500/mois)
            </div>
            <h2 className="text-xl font-extrabold text-text-primary">
              Votre copilote de recouvrement &amp; rédaction
            </h2>
            <p className="text-xs leading-relaxed text-text-secondary">
              {isDemoMode
                ? 'En mode Démo, testez ci-contre des exemples de questions pour découvrir l’Assistant IA. Passez à Solo ou Pro pour l’utiliser sur vos propres factures et clients.'
                : 'L’Assistant IA est désactivé pendant l’essai gratuit de 7 jours. Passez à Solo ou Pro pour analyser vos impayés en temps réel et rédiger vos relances sur-mesure.'}
            </p>

            <div className="space-y-2 pt-1">
              <div className="text-[11px] font-bold uppercase tracking-wide text-text-muted">
                Questions d’exemple cliquables
              </div>
              {SAMPLE_PROMPTS.map((sample, idx) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => setSelectedSampleIdx(idx)}
                  className={`flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left text-xs font-semibold transition ${
                    selectedSampleIdx === idx
                      ? 'border-avelonn-violet bg-avelonn-violet-soft/40 text-avelonn-violet'
                      : 'border-border-subtle bg-surface-frame text-text-primary hover:bg-surface-hover'
                  }`}
                >
                  <span>{sample.label}</span>
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                </button>
              ))}
            </div>

            <div className="pt-2">
              <Link
                href="/pricing"
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-avelonn-ink px-5 py-3 text-xs font-bold text-white transition hover:bg-avelonn-violet"
              >
                Débloquer avec Solo / Pro
                <ArrowRight className="h-4 w-4" />
              </Link>
              <p className="mt-2 text-center text-[11px] text-text-muted">
                Facturé dès aujourd’hui — sans engagement
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-3xl border border-border-subtle bg-white p-6 shadow-xs lg:col-span-7">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                <div className="flex items-center gap-2 text-xs font-bold text-text-primary">
                  <Bot className="h-4 w-4 text-avelonn-violet" />
                  Aperçu de l’Assistant IA
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                  Vitrine interactive
                </span>
              </div>

              <div className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-avelonn-ink px-4 py-2.5 text-xs font-medium text-white">
                  {SAMPLE_PROMPTS[selectedSampleIdx].label}
                </div>
              </div>

              <div className="flex justify-start">
                <div className="max-w-[90%] whitespace-pre-line rounded-2xl rounded-tl-sm border border-border-subtle bg-surface-frame px-4 py-3 text-xs leading-relaxed text-text-primary">
                  {SAMPLE_PROMPTS[selectedSampleIdx].previewAnswer}
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-2 rounded-2xl border border-dashed border-border-subtle bg-surface-frame/70 px-4 py-3 text-xs text-text-muted">
              <Lock className="h-4 w-4 shrink-0" />
              <span>Champ de saisie verrouillé — débloquez avec un abonnement Solo ou Pro.</span>
            </div>
          </div>
        </div>
      ) : (
        /* Active Chat UI for Solo / Pro */
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Threads Sidebar */}
          <aside className="space-y-3 rounded-3xl border border-border-subtle bg-surface-card p-4 shadow-xs lg:col-span-4">
            <button
              type="button"
              onClick={handleNewThread}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-avelonn-ink px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-avelonn-violet"
            >
              <Plus className="h-4 w-4" />
              Nouvelle conversation
            </button>

            <div className="space-y-1.5">
              {threads.length === 0 ? (
                <p className="py-6 text-center text-xs text-text-muted">
                  Aucune conversation enregistrée.
                </p>
              ) : (
                threads.map((t) => (
                  <div
                    key={t.id}
                    className={`flex items-center justify-between gap-2 rounded-2xl px-3 py-2 text-xs transition ${
                      activeThreadId === t.id
                        ? 'bg-avelonn-violet-soft/60 font-semibold text-avelonn-violet'
                        : 'text-text-secondary hover:bg-surface-hover'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => void loadThread(t.id)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{t.title}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteThread(t.id)}
                      title="Supprimer"
                      className="rounded-lg p-1 text-text-muted hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </aside>

          {/* Main Conversation Area */}
          <section className="flex min-h-[520px] flex-col justify-between rounded-3xl border border-border-subtle bg-white p-5 shadow-xs lg:col-span-8">
            <div className="flex-1 space-y-4 overflow-y-auto pb-4">
              {messages.length === 0 ? (
                <div className="space-y-4 py-8 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-avelonn-violet-soft text-avelonn-violet">
                    <Bot className="h-6 w-6" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-text-primary">
                      Comment puis-je vous aider aujourd’hui ?
                    </h2>
                    <p className="mt-1 text-xs text-text-secondary">
                      Posez une question sur vos impayés, vos relances ou vos obligations de facturation.
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2 pt-2">
                    {SAMPLE_PROMPTS.map((s) => (
                      <button
                        key={s.label}
                        type="button"
                        disabled={sending}
                        onClick={() => void handleSend(s.label)}
                        className="rounded-full border border-border-subtle bg-surface-frame px-3.5 py-1.5 text-xs font-semibold text-text-primary hover:border-avelonn-violet hover:text-avelonn-violet"
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] whitespace-pre-line rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                        m.role === 'user'
                          ? 'rounded-tr-sm bg-avelonn-ink text-white'
                          : 'rounded-tl-sm border border-border-subtle bg-surface-frame text-text-primary'
                      }`}
                    >
                      {m.content}
                    </div>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSend();
              }}
              className="flex items-center gap-2 border-t border-border-subtle pt-4"
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Demandez une priorité, une reformulation ou un rappel B2B…"
                disabled={sending}
                className="flex-1 rounded-full border border-border-subtle bg-surface-frame px-4 py-2.5 text-xs outline-none focus:border-avelonn-violet"
              />
              <button
                type="submit"
                disabled={sending || input.trim().length < 2}
                className="inline-flex items-center gap-1.5 rounded-full bg-avelonn-violet px-4 py-2.5 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
              >
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Envoyer
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
