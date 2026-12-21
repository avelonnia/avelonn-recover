'use client';

import { useState } from 'react';
import Link from 'next/link';
import { HelpCircle, X } from 'lucide-react';

interface HelpTipProps {
  title: string;
  description: string;
  guideHref?: string;
}

export function HelpTip({ title, description, guideHref = '/aide' }: HelpTipProps) {
  const [open, setOpen] = useState(false);

  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Aide : ${title}`}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-border-subtle bg-white text-[11px] font-bold text-text-secondary transition hover:border-avelonn-violet hover:text-avelonn-violet"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>

      {open && (
        <div className="absolute left-0 top-7 z-40 w-72 rounded-2xl border border-border-subtle bg-white p-3.5 text-left shadow-xl">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-bold text-text-primary">{title}</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fermer l’aide"
              className="text-text-secondary hover:text-text-primary"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-text-secondary">{description}</p>
          <Link
            href={guideHref}
            onClick={() => setOpen(false)}
            className="mt-2 inline-block text-[11px] font-semibold text-avelonn-violet hover:underline"
          >
            Voir dans Guide &amp; Vidéos →
          </Link>
        </div>
      )}
    </span>
  );
}
