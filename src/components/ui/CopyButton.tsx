'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { SmartTooltip } from '@/components/ui/SmartTooltip';

interface CopyButtonProps {
  value: string;
  label?: string;
  tooltip?: string;
  iconOnly?: boolean;
  className?: string;
  onCopied?: () => void;
}

export function CopyButton({
  value,
  label = 'Copier',
  tooltip = 'Copier',
  iconOnly = false,
  className = '',
  onCopied,
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      onCopied?.();
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard fallback ignored silently
    }
  };

  const btn = (
    <button
      type="button"
      onClick={() => void handleCopy()}
      aria-label={copied ? 'Copié' : tooltip || label}
      className={`inline-flex items-center justify-center gap-1.5 rounded-[5px] border transition-colors duration-150 ${
        copied
          ? 'border-[#1F7A54]/30 bg-[#ECF6F1] text-[#1F5E42]'
          : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]'
      } ${iconOnly ? 'px-2 py-1.5 text-xs font-medium' : 'px-2.5 py-1.5 text-xs font-medium'} ${className}`}
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-[#1F5E42]" strokeWidth={1.75} />
          <span className="text-xs font-semibold text-[#1F5E42]">Copié</span>
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5 text-[var(--ink-secondary)]" strokeWidth={1.5} />
          {!iconOnly && <span>{label}</span>}
        </>
      )}
    </button>
  );

  if (iconOnly && !copied) {
    return <SmartTooltip content={tooltip}>{btn}</SmartTooltip>;
  }

  return btn;
}
