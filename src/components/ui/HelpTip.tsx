'use client';

import { useState } from 'react';
import Link from 'next/link';
import { HelpCircle, X } from 'lucide-react';
import { SmartTooltip } from '@/components/ui/SmartTooltip';

interface HelpTipProps {
  title: string;
  description: string;
  guideHref?: string;
}

export function HelpTip({ title, description, guideHref = '/aide' }: HelpTipProps) {
  const [open, setOpen] = useState(false);

  return (
    <span className="relative inline-flex items-center">
      <SmartTooltip
        content={
          <div className="space-y-0.5">
            <div className="font-semibold text-[var(--bg-canvas)]">{title}</div>
            <div className="text-xs text-[var(--bg-canvas)]/85">{description}</div>
          </div>
        }
        disabled={open}
      >
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-label={`Aide : ${title}`}
          className="inline-flex h-5 w-5 items-center justify-center rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] transition hover:border-[var(--brand-accent)] hover:text-[var(--brand-accent-text)]"
        >
          <HelpCircle className="h-3.5 w-3.5" strokeWidth={1.5} />
        </button>
      </SmartTooltip>

      {open && (
        <div className="absolute left-0 top-7 z-40 w-72 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 text-left">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-bold text-[var(--ink-primary)]">{title}</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fermer l’aide"
              className="text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">{description}</p>
          <Link
            href={guideHref}
            onClick={() => setOpen(false)}
            className="mt-2 inline-block text-xs font-semibold text-[var(--brand-accent-text)] hover:underline"
          >
            Voir dans Guide &amp; Vidéos →
          </Link>
        </div>
      )}
    </span>
  );
}
