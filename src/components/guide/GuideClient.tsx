'use client';

import { useState } from 'react';
import Link from 'next/link';
import { BookOpen, PlayCircle, ArrowRight, RotateCcw, CheckCircle2, Film } from 'lucide-react';
import { toast } from 'sonner';
import { TUTORIAL_CAPSULES, buildEmbedUrl } from '@/config/tutorials';

interface GuideClientProps {
  checklistDismissed: boolean;
  isDemoMode?: boolean;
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
          <span className="inline-flex items-center gap-1.5 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--brand-accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--brand-accent)]">
            <BookOpen className="h-3.5 w-3.5" strokeWidth={1.5} />
            Centre d’aide &amp; tutoriels
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
            Guide &amp; Vidéos
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            5 capsules courtes et guides pratiques.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {dismissed ? (
            <button
              type="button"
              disabled={reopening}
              onClick={() => void handleReopenChecklist()}
              className="inline-flex items-center gap-2 rounded-[6px] border border-[var(--border-hairline)] bg-white px-4 py-2 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-sidebar)]"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
              Réafficher la checklist sur le Tableau de bord
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#ECF6F1] px-3 py-1.5 text-xs font-semibold text-[#1F5E42]">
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
              className="flex flex-col justify-between overflow-hidden rounded-[6px] border border-[var(--border-hairline)] bg-white p-5"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider tabular-nums text-[var(--brand-accent)]">
                      Capsule {cap.order} · {cap.durationLabel}
                    </span>
                    <h2 className="mt-1 text-base font-bold text-[var(--ink-primary)]">{cap.title}</h2>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">{cap.summary}</p>

                {/* Video Player or Placeholder */}
                {embedUrl ? (
                  cap.provider === 'mp4' ? (
                    <video
                      src={embedUrl}
                      controls
                      preload="metadata"
                      className="aspect-video w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--ink-primary)]"
                    />
                  ) : (
                    <div className="aspect-video w-full overflow-hidden rounded-[6px] border border-[var(--border-hairline)] bg-[var(--ink-primary)]">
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
                  <div className="flex aspect-video w-full flex-col items-center justify-center rounded-[6px] border border-dashed border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-6 text-center">
                    <div className="flex h-11 w-11 items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-white text-[var(--brand-accent)]">
                      <Film className="h-5 w-5" strokeWidth={1.5} />
                    </div>
                    <div className="mt-2.5 flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)]">
                      <PlayCircle className="h-4 w-4 text-[var(--brand-accent)]" strokeWidth={1.5} />
                      Vidéo bientôt disponible
                    </div>
                    <p className="mt-1 max-w-xs text-[11px] text-[var(--ink-muted)]">
                      Consultez le guide pas-à-pas ci-dessous en attendant la mise en ligne.
                    </p>
                  </div>
                )}

                {/* Step-by-step written guide */}
                <div className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--ink-muted)]">
                    Guide pas-à-pas
                  </div>
                  <ol className="mt-2 space-y-2 text-xs text-[var(--ink-secondary)]">
                    {cap.steps.map((step, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border border-[var(--border-hairline)] bg-white text-[11px] font-bold tabular-nums text-[var(--ink-primary)]">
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
                  className="inline-flex items-center gap-1.5 rounded-[6px] bg-[var(--brand-accent)] px-4 py-2 text-xs font-semibold text-[var(--brand-accent-ink)] transition-opacity hover:bg-[var(--brand-accent-hover)]"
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
