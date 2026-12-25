'use client';

import { useState } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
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
      'Analyse priorisée (aperçu) :\n1. FA-2026-042 — Studio Lumière SAS (2 450,00 €) : +15 j de retard, relance J+15 prête en attente d’approbation.\n2. FA-2026-048 — Maison Verrière (1 380,00 €) : +7 j de retard, jamais relancée (0/5) — action recommandée dès aujourd’hui.\n3. FA-2026-019 — Maison Verrière (2 900,00 €) : plafond d’emails atteint — un appel téléphonique direct est conseillé.',
  },
  {
    label: 'Rédige une relance douce pour mon plus gros retard',
    previewAnswer:
      'Proposition de relance courtoise (aperçu) :\n\nObjet : Suivi règlement — facture FA-2026-042\n\nBonjour Claire,\nJe me permets de revenir vers vous concernant la facture FA-2026-042 (2 450,00 €). Pourriez-vous me confirmer si le virement est bien programmé cette semaine ?\nSi vous avez déjà effectué ce règlement, merci de répondre simplement à ce message pour nous en informer.\n\nBien cordialement,',
  },
  {
    label: 'Explique les mentions obligatoires d’une facture B2B',
    previewAnswer:
      'Points clés d’une facture B2B FR (aperçu) :\n• Identité légale complète (raison sociale, forme, adresse, SIREN/SIRET, RCS, n° TVA ou mention art. 293 B du CGI).\n• Numéro unique séquentiel sans trou (FA-2026-XXX) et date d’échéance.\n• Détail HT, taux de TVA, Total TTC.\n• Mention des pénalités de retard et de l’indemnité forfaitaire de 40 € pour frais de recouvrement.',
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
  const prefersReducedMotion = useReducedMotion();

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
        body: JSON.stringify({
          threadId: activeThreadId,
          message: text,
          history: messages.slice(-10).map((m) => ({ role: m.role, content: m.content })),
        }),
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

      const appended: AiChatMessageRow[] = [];
      if (data.userMessage) appended.push(data.userMessage as AiChatMessageRow);
      if (data.assistantMessage) appended.push(data.assistantMessage as AiChatMessageRow);
      if (appended.length > 0) {
        setMessages((prev) => [...prev, ...appended]);
      }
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
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className="space-y-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-[5px] border border-[var(--brand-accent)]/25 bg-[var(--brand-accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--brand-accent-text)]">
            <Bot className="h-3.5 w-3.5" strokeWidth={1.5} />
            Assistant IA · Factures, relances &amp; conseils
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
            Assistant IA Avelonn
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Priorités, reformulations et rappels B2B.
          </p>
        </div>

        {!isLocked && (
          <div className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-right">
            <div className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
              Quota mensuel ({planTier === 'PRO' ? 'Pro' : 'Standard'})
            </div>
            <div className="text-sm font-bold tabular-nums text-[var(--ink-primary)]">
              {Math.max(0, monthlyLimit - usedThisMonth)} / {monthlyLimit} messages restants
            </div>
          </div>
        )}
      </div>

      {/* Permanent Legal/Accounting Disclaimer Banner */}
      <div className="flex items-center gap-2.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-4 py-2.5 text-xs text-[var(--ink-secondary)]">
        <ShieldAlert className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" strokeWidth={1.5} />
        <span>
          Aide à la rédaction et à la gestion — ne remplace pas un expert-comptable ou un conseil juridique. Aucun email n’est envoyé sans votre validation.
        </span>
      </div>

      {isLocked ? (
        /* Locked Vitrine Showcase (0 EUR API cost in Demo & Trial) */
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 lg:col-span-5">
            <div className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#FDF6E9] px-2.5 py-1 text-xs font-bold text-[#8A5300]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" />
              <Lock className="h-3.5 w-3.5" strokeWidth={1.5} />
              Inclus dès Standard (100/mois) &amp; Pro (500/mois)
            </div>
            <h2 className="text-xl font-bold text-[var(--ink-primary)]">
              Votre co-pilote de recouvrement &amp; rédaction
            </h2>
            <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
              {isDemoMode
                ? 'En mode Démo, testez ci-contre des exemples de questions pour découvrir l’Assistant IA. Passez à Standard ou Pro pour l’utiliser sur vos propres factures et clients.'
                : 'L’Assistant IA est désactivé pendant l’essai gratuit de 7 jours. Passez à Standard ou Pro pour analyser vos impayés en temps réel et rédiger vos relances sur-mesure.'}
            </p>

            <div className="space-y-2 pt-1">
              <div className="text-xs font-bold uppercase tracking-wide text-[var(--ink-muted)]">
                Questions d’exemple cliquables
              </div>
              {SAMPLE_PROMPTS.map((sample, idx) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => setSelectedSampleIdx(idx)}
                  className={`flex w-full items-center justify-between rounded-[6px] border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors ${
                    selectedSampleIdx === idx
                      ? 'border-[var(--brand-accent)] border-l-2 bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <span>{sample.label}</span>
                  <Sparkles className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
                </button>
              ))}
            </div>

            <div className="pt-2">
              <Link
                href="/tarifs"
                className="inline-flex w-full items-center justify-center gap-2 rounded-[6px] bg-[var(--brand-accent)] px-5 py-2.5 text-xs font-bold text-[var(--brand-accent-ink)] transition-opacity hover:bg-[var(--brand-accent-hover)]"
              >
                Débloquer avec Standard / Pro
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              </Link>
              <p className="mt-2 text-center text-xs text-[var(--ink-muted)]">
                Facturé dès aujourd’hui — sans engagement
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 lg:col-span-7">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink-primary)]">
                  <Bot className="h-4 w-4 text-[var(--brand-accent-text)]" strokeWidth={1.5} />
                  Aperçu de l’Assistant IA
                </div>
                <span className="rounded-[5px] bg-[#F2F4F7] px-2.5 py-0.5 text-xs font-semibold text-[var(--ink-secondary)]">
                  Vitrine interactive
                </span>
              </div>

              <div className="flex justify-end">
                <div className="max-w-[85%] rounded-[6px] bg-[var(--ink-primary)] px-4 py-2.5 text-xs font-medium text-white">
                  {SAMPLE_PROMPTS[selectedSampleIdx].label}
                </div>
              </div>

              <div className="flex justify-start">
                <div className="max-w-[90%] whitespace-pre-line rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3 text-xs leading-relaxed text-[var(--ink-primary)]">
                  {SAMPLE_PROMPTS[selectedSampleIdx].previewAnswer}
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-2 rounded-[6px] border border-dashed border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3 text-xs text-[var(--ink-muted)]">
              <Lock className="h-4 w-4 shrink-0" strokeWidth={1.5} />
              <span>Champ de saisie verrouillé — débloquez avec un abonnement Standard ou Pro.</span>
            </div>
          </div>
        </div>
      ) : (
        /* Active Chat UI for Standard / Pro */
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Threads Sidebar */}
          <aside className="space-y-3 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 lg:col-span-4">
            <button
              type="button"
              onClick={handleNewThread}
              className="flex w-full items-center justify-center gap-2 rounded-[6px] bg-[var(--brand-accent)] px-4 py-2.5 text-xs font-semibold text-[var(--brand-accent-ink)] transition-opacity hover:bg-[var(--brand-accent-hover)]"
            >
              <Plus className="h-4 w-4" strokeWidth={1.5} />
              Nouvelle conversation
            </button>

            <div className="space-y-1.5">
              {threads.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--ink-muted)]">
                  Aucune conversation enregistrée.
                </p>
              ) : (
                threads.map((t) => (
                  <div
                    key={t.id}
                    className={`flex items-center justify-between gap-2 rounded-[6px] px-3 py-2 text-xs transition-colors ${
                      activeThreadId === t.id
                        ? 'border-l-2 border-[var(--brand-accent)] bg-[var(--brand-accent-soft)] font-semibold text-[var(--brand-accent-text)]'
                        : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => void loadThread(t.id)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <MessageSquare className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
                      <span className="truncate">{t.title}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteThread(t.id)}
                      aria-label="Supprimer la conversation"
                      title="Supprimer"
                      className="rounded-[5px] p-1 text-[var(--ink-muted)] transition-colors hover:bg-[#FCEEEA] hover:text-[#9B2C2C]"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </aside>

          {/* Main Conversation Area */}
          <section className="beam-border flex min-h-[520px] flex-col justify-between rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 lg:col-span-8">
            <div className="flex-1 space-y-4 overflow-y-auto pb-4">
              {messages.length === 0 ? (
                <div className="space-y-4 py-8 text-center">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]">
                    <Bot className="h-5 w-5" strokeWidth={1.5} />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-[var(--ink-primary)]">
                      Comment puis-je vous aider aujourd’hui ?
                    </h2>
                    <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                      Posez une question sur vos impayés, vos relances ou vos obligations de facturation.
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2 pt-2">
                    {SAMPLE_PROMPTS.map((s, idx) => (
                      <motion.button
                        key={s.label}
                        type="button"
                        initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.22, delay: prefersReducedMotion ? 0 : idx * 0.04 }}
                        disabled={sending}
                        onClick={() => void handleSend(s.label)}
                        className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--brand-accent)] hover:text-[var(--brand-accent-text)]"
                      >
                        {s.label}
                      </motion.button>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  {messages.map((m) => (
                    <motion.div
                      key={m.id}
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2 }}
                      className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[85%] whitespace-pre-line rounded-[6px] px-4 py-3 text-xs leading-relaxed ${
                          m.role === 'user'
                            ? 'bg-[var(--ink-primary)] text-white'
                            : 'border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-primary)]'
                        }`}
                      >
                        {m.content}
                      </div>
                    </motion.div>
                  ))}
                  {sending && (
                    <div className="flex justify-start">
                      <div className="inline-flex items-center gap-2 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs text-[var(--ink-secondary)]">
                        <span className="h-2 w-2 rounded-full bg-[var(--brand-accent)] animate-pulse" />
                        Analyse en cours…
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSend();
              }}
              className="border-t border-[var(--border-hairline)] pt-4"
            >
              <div className="flex items-center gap-2 rounded-[7px] bg-gradient-to-r from-[#0F1E3A]/30 via-[#93C5FD]/35 to-[#0F1E3A]/30 p-[1px]">
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Demandez une priorité, une reformulation ou un rappel B2B…"
                  disabled={sending}
                  className="flex-1 rounded-[6px] bg-[var(--bg-surface)] px-4 py-2.5 text-xs text-[var(--ink-primary)] outline-none"
                />
                <button
                  type="submit"
                  disabled={sending || input.trim().length < 2}
                  className="inline-flex items-center gap-1.5 rounded-[6px] bg-[var(--brand-accent)] px-4 py-2.5 text-xs font-semibold text-[var(--brand-accent-ink)] transition-opacity hover:bg-[var(--brand-accent-hover)] disabled:opacity-50"
                >
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" strokeWidth={1.5} />}
                  Envoyer
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </motion.div>
  );
}
