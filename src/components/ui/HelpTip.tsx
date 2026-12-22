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
            <div className="font-semibold text-[#F7F6F2]">{title}</div>
            <div className="text-[11px] text-[#F7F6F2]/85">{description}</div>
          </div>
        }
        disabled={open}
      >
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-label={`Aide : ${title}`}
          className="inline-flex h-5 w-5 items-center justify-center rounded-[5px] border border-[#E4E2DC] bg-[#FFFFFF] text-[#526071] transition hover:border-[#1E4D7B] hover:text-[#1E4D7B]"
        >
          <HelpCircle className="h-3.5 w-3.5" strokeWidth={1.5} />
        </button>
      </SmartTooltip>

      {open && (
        <div className="absolute left-0 top-7 z-40 w-72 rounded-[6px] border border-[#E4E2DC] bg-[#FFFFFF] p-3.5 text-left">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-bold text-[#0B1320]">{title}</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fermer l’aide"
              className="text-[#526071] hover:text-[#0B1320]"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-[#526071]">{description}</p>
          <Link
            href={guideHref}
            onClick={() => setOpen(false)}
            className="mt-2 inline-block text-[11px] font-semibold text-[#1E4D7B] hover:underline"
          >
            Voir dans Guide &amp; Vidéos →
          </Link>
        </div>
      )}
    </span>
  );
}
