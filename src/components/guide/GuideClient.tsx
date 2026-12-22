'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileText,
  Layers,
  Mail,
  Pause,
  Play,
  QrCode,
  RotateCcw,
  ScanLine,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { TUTORIAL_CAPSULES, buildEmbedUrl } from '@/config/tutorials';

interface GuideClientProps {
  checklistDismissed: boolean;
  isDemoMode?: boolean;
}

interface DemoScene {
  badge: string;
  title: string;
  detail: string;
  status: string;
  tone: 'indigo' | 'emerald' | 'amber';
}

const CAPSULE_SCENES: Record<number, DemoScene[]> = {
  1: [
    {
      badge: 'Étape 1 · Import PDF',
      title: 'FA-2026-042.pdf déposé',
      detail: 'Analyse IA Vision en cours · montant, client, échéance…',
      status: 'Extraction',
      tone: 'indigo',
    },
    {
      badge: 'Étape 2 · Co-pilote',
      title: 'Studio Lumière SAS · 2 450,00 €',
      detail: 'Relance J+15 rédigée avec IBAN et ton Vouvoiement',
      status: 'À approuver',
      tone: 'amber',
    },
    {
      badge: 'Étape 3 · Validation',
      title: 'Email envoyé en 1 clic',
      detail: 'Historique horodaté et suivi J+30 programmé',
      status: 'Envoyé',
      tone: 'emerald',
    },
  ],
  2: [
    {
      badge: 'Étape 1 · Choix du canal',
      title: 'Google / Microsoft / SMTP pro',
      detail: 'compta@votre-entreprise.fr sélectionné',
      status: 'Configuré',
      tone: 'indigo',
    },
    {
      badge: 'Étape 2 · Vérification',
      title: 'Test de connexion & email réel',
      detail: 'En-tête De : votre adresse pro · visible dans Envoyés',
      status: 'Test OK',
      tone: 'amber',
    },
    {
      badge: 'Étape 3 · Prêt à partir',
      title: 'Boîte mail vérifiée et active',
      detail: 'Détection automatique des réponses clients activée',
      status: 'Connectée',
      tone: 'emerald',
    },
  ],
  3: [
    {
      badge: 'Étape 1 · Devis',
      title: 'DV-2026-001 · 1 650,00 €',
      detail: 'Numérotation atomique sans trou · TVA calculée',
      status: 'Émis',
      tone: 'indigo',
    },
    {
      badge: 'Étape 2 · Conversion 1 clic',
      title: 'Facture FA-2026-001 générée',
      detail: 'QR code virement SEPA EPC-069-12 intégré au PDF',
      status: 'QR SEPA prêt',
      tone: 'amber',
    },
    {
      badge: 'Étape 3 · Encaissement',
      title: 'Virement reçu sur votre compte',
      detail: 'Marquée payée · relances stoppées · +1 650 € récupérés',
      status: 'Payée',
      tone: 'emerald',
    },
  ],
  4: [
    {
      badge: 'Étape 1 · Cadence',
      title: 'Playbook Impayés & échéances',
      detail: 'J-3 · J0 · J+7 · J+15 · J+30 personnalisables',
      status: 'Actif',
      tone: 'indigo',
    },
    {
      badge: 'Étape 2 · Contrôle',
      title: 'Mode Co-pilote activé',
      detail: 'Chaque départ attend votre validation dans la file',
      status: 'Co-pilote',
      tone: 'amber',
    },
    {
      badge: 'Étape 3 · Quota maîtrisé',
      title: '120 / 500 envois par jour',
      detail: 'Exclut automatiquement week-ends, fériés et congés',
      status: 'Protégé',
      tone: 'emerald',
    },
  ],
  5: [
    {
      badge: 'Étape 1 · Détection',
      title: '« Virement effectué ce matin ! »',
      detail: 'Réponse client interceptée automatiquement',
      status: 'Réponse reçue',
      tone: 'amber',
    },
    {
      badge: 'Étape 2 · Anti-doublon',
      title: 'Relances suspendues immédiatement',
      detail: 'Zéro risque de relancer un client qui vient de payer',
      status: 'En pause auto',
      tone: 'indigo',
    },
    {
      badge: 'Étape 3 · Sécurité',
      title: '2FA TOTP & re-vérification',
      detail: 'IBAN, webhooks et données chiffrés de bout en bout',
      status: 'Sécurisé',
      tone: 'emerald',
    },
  ],
};

function CapsuleAnimatedWalkthrough({
  order,
  title,
}: {
  order: number;
  title: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const scenes = CAPSULE_SCENES[order] ?? CAPSULE_SCENES[1];
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(!prefersReducedMotion);

  useEffect(() => {
    if (!playing || prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setStep((prev) => (prev + 1) % scenes.length);
    }, 2800);
    return () => window.clearInterval(timer);
  }, [playing, prefersReducedMotion, scenes.length]);

  const active = scenes[step] ?? scenes[0];

  const toneClasses =
    active.tone === 'emerald'
      ? 'border-[#1D4D3D] bg-[#10261F] text-[#34D399]'
      : active.tone === 'amber'
      ? 'border-[#544019] bg-[#261E0F] text-[#FBBF24]'
      : 'border-[var(--brand-accent-border)] bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]';

  const Icon =
    order === 1
      ? ScanLine
      : order === 2
      ? Mail
      : order === 3
      ? QrCode
      : order === 4
      ? Layers
      : ShieldCheck;

  return (
    <div
      aria-label={`Démonstration animée : ${title}`}
      className="relative flex aspect-video w-full flex-col justify-between overflow-hidden rounded-[6px] border border-[var(--border-strong)] bg-[#090A14] p-4"
    >
      {/* Subtle animated ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 right-0 h-40 w-40 rounded-full bg-[radial-gradient(circle,rgba(99,91,255,0.28)_0%,transparent_70%)]"
      />

      {/* Mini window top bar */}
      <div className="relative flex items-center justify-between gap-2 border-b border-[#22263B] pb-2.5">
        <div className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#323856]" />
          <span className="h-2 w-2 rounded-full bg-[#323856]" />
          <span className="h-2 w-2 rounded-full bg-[var(--brand-accent)]" />
          <span className="ml-1.5 text-xs font-semibold text-[#A3ACC2]">
            Aperçu animé
          </span>
        </div>

        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          aria-label={playing ? 'Mettre en pause' : 'Lire l’animation'}
          className="inline-flex items-center gap-1 rounded-[5px] border border-[#22263B] bg-[#121526] px-2 py-1 text-xs font-semibold text-[#F8FAFC] transition-colors hover:border-[#323856] hover:bg-[#181C32]"
        >
          {playing ? (
            <>
              <Pause className="h-3 w-3" strokeWidth={1.75} />
              Pause
            </>
          ) : (
            <>
              <Play className="h-3 w-3" strokeWidth={1.75} />
              Lire
            </>
          )}
        </button>
      </div>

      {/* Animated middle card */}
      <div className="relative my-auto py-2">
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -10, scale: 0.98 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="rounded-[6px] border border-[#2B3048] bg-[#121526] p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-accent-text)]">
                <Sparkles className="h-3 w-3" strokeWidth={1.75} />
                {active.badge}
              </span>
              <span className={`inline-flex items-center gap-1.5 rounded-[4px] border px-2 py-0.5 text-xs font-semibold ${toneClasses}`}>
                {active.status}
              </span>
            </div>

            <div className="mt-2.5 flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border border-[var(--brand-accent-border)] bg-[var(--brand-accent-soft)] text-[var(--brand-accent-text)]">
                <Icon className="h-4 w-4" strokeWidth={1.75} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-bold text-[#F8FAFC]">{active.title}</div>
                <div className="mt-0.5 text-xs text-[#A3ACC2]">{active.detail}</div>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Interactive timeline dots */}
      <div className="relative flex items-center justify-between gap-3 pt-1">
        <div className="flex flex-1 items-center gap-1.5">
          {scenes.map((sc, idx) => (
            <button
              key={sc.badge}
              type="button"
              onClick={() => {
                setStep(idx);
                setPlaying(false);
              }}
              aria-label={`Afficher ${sc.badge}`}
              className="group relative h-1.5 flex-1 overflow-hidden rounded-full bg-[#22263B]"
            >
              <span
                className={`block h-full rounded-full transition-all duration-300 ${
                  idx === step
                    ? 'w-full bg-[var(--brand-accent)]'
                    : idx < step
                    ? 'w-full bg-[#323856]'
                    : 'w-0'
                }`}
              />
            </button>
          ))}
        </div>
        <span className="inline-flex items-center gap-1 tabular-nums text-xs font-semibold text-[#8089A3]">
          {order === 1 && <Send className="h-3 w-3" />}
          {order === 3 && <FileText className="h-3 w-3" />}
          {step + 1}/{scenes.length}
        </span>
      </div>
    </div>
  );
}

export function GuideClient({ checklistDismissed, isDemoMode = false }: GuideClientProps) {
  const [dismissed, setDismissed] = useState(checklistDismissed);
  const [reopening, setReopening] = useState(false);

  const handleReopenChecklist = async () => {
    if (isDemoMode) {
      setDismissed(false);
      toast.info('Checklist réactivée pour cette session (Mode Démo).');
      return;
    }
    setReopening(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ onboarding_checklist_dismissed: false }),
      });
      if (res.ok) {
        setDismissed(false);
        toast.success('Checklist de démarrage réaffichée sur le Tableau de bord.');
      } else {
        toast.error('Impossible de réactiver la checklist.');
      }
    } finally {
      setReopening(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-[5px] border border-[var(--brand-accent-border)] bg-[var(--brand-accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--brand-accent-text)]">
            <BookOpen className="h-3.5 w-3.5" strokeWidth={1.6} />
            Centre d’aide &amp; tutoriels
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
            Guide &amp; Vidéos
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            5 démonstrations animées et guides pas-à-pas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {dismissed ? (
            <button
              type="button"
              disabled={reopening}
              onClick={() => void handleReopenChecklist()}
              className="inline-flex items-center gap-2 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
              Réafficher la checklist sur le Tableau de bord
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-[5px] border border-[#1F7A54]/30 bg-[#ECF6F1] px-3 py-1.5 text-xs font-semibold text-[#1F5E42]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#1F7A54]" />
              <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.5} />
              Checklist de démarrage active
            </span>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {TUTORIAL_CAPSULES.map((cap) => {
          const embedUrl = buildEmbedUrl(cap.provider, cap.videoUrl);

          return (
            <article
              key={cap.id}
              className="flex flex-col justify-between overflow-hidden rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 transition-colors hover:border-[var(--border-strong)]"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider tabular-nums text-[var(--brand-accent-text)]">
                      Capsule {cap.order} · {cap.durationLabel}
                    </span>
                    <h2 className="mt-1 text-base font-bold text-[var(--ink-primary)]">{cap.title}</h2>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">{cap.summary}</p>

                {/* Video Player or Interactive Animated Walkthrough */}
                {embedUrl ? (
                  cap.provider === 'mp4' ? (
                    <video
                      src={embedUrl}
                      controls
                      preload="metadata"
                      className="aspect-video w-full rounded-[6px] border border-[var(--border-hairline)] bg-[#090A14]"
                    />
                  ) : (
                    <div className="aspect-video w-full overflow-hidden rounded-[6px] border border-[var(--border-hairline)] bg-[#090A14]">
                      <iframe
                        src={embedUrl}
                        title={cap.title}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        className="h-full w-full border-0"
                      />
                    </div>
                  )
                ) : (
                  <CapsuleAnimatedWalkthrough order={cap.order} title={cap.title} />
                )}

                {/* Step-by-step written guide */}
                <div className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
                  <div className="text-xs font-bold uppercase tracking-wide text-[var(--ink-muted)]">
                    Guide pas-à-pas
                  </div>
                  <ol className="mt-2 space-y-2 text-xs text-[var(--ink-secondary)]">
                    {cap.steps.map((step, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-bold tabular-nums text-[var(--ink-primary)]">
                          {idx + 1}
                        </span>
                        <span className="leading-relaxed">{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>

              <div className="mt-4 flex justify-end border-t border-[var(--border-hairline)] pt-3">
                <Link
                  href={cap.targetHref}
                  className="inline-flex items-center gap-1.5 rounded-[6px] bg-[var(--brand-accent)] px-4 py-2 text-xs font-semibold text-[var(--brand-accent-ink)] transition-colors hover:bg-[var(--brand-accent-hover)]"
                >
                  {cap.targetLabel}
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
