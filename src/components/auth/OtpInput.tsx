'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';

interface OtpInputProps {
  value: string;
  onChange: (code: string) => void;
  onComplete?: (code: string) => void;
  onResend?: () => Promise<void> | void;
  disabled?: boolean;
  resendLabel?: string;
}

export function OtpInput({
  value,
  onChange,
  onComplete,
  onResend,
  disabled = false,
  resendLabel = 'Renvoyer le code',
}: OtpInputProps) {
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const [cooldown, setCooldown] = useState(60);
  const [resending, setResending] = useState(false);

  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? '');

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const setDigitAt = (index: number, char: string) => {
    const clean = char.replace(/\D/g, '');
    if (!clean) {
      const nextArr = [...digits];
      nextArr[index] = '';
      onChange(nextArr.join(''));
      return;
    }

    if (clean.length > 1) {
      const pasted = clean.slice(0, 6);
      onChange(pasted);
      const focusIdx = Math.min(5, pasted.length - 1);
      inputsRef.current[focusIdx]?.focus();
      if (pasted.length === 6) onComplete?.(pasted);
      return;
    }

    const nextArr = [...digits];
    nextArr[index] = clean;
    const joined = nextArr.join('');
    onChange(joined);
    if (index < 5) {
      inputsRef.current[index + 1]?.focus();
    }
    if (joined.length === 6 && !nextArr.includes('')) {
      onComplete?.(joined);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (!digits[index] && index > 0) {
        inputsRef.current[index - 1]?.focus();
        const nextArr = [...digits];
        nextArr[index - 1] = '';
        onChange(nextArr.join(''));
      } else {
        const nextArr = [...digits];
        nextArr[index] = '';
        onChange(nextArr.join(''));
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputsRef.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    onChange(pasted);
    inputsRef.current[Math.min(5, pasted.length - 1)]?.focus();
    if (pasted.length === 6) {
      onComplete?.(pasted);
    }
  };

  const handleResendClick = async () => {
    if (!onResend || cooldown > 0 || resending) return;
    setResending(true);
    try {
      await onResend();
      setCooldown(60);
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-center gap-2">
        {digits.map((digit, idx) => (
          <input
            key={idx}
            ref={(el) => {
              inputsRef.current[idx] = el;
            }}
            type="text"
            inputMode="numeric"
            autoComplete={idx === 0 ? 'one-time-code' : 'off'}
            maxLength={6}
            disabled={disabled}
            value={digit}
            aria-label={`Chiffre ${idx + 1} sur 6`}
            onChange={(e) => setDigitAt(idx, e.target.value)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            onPaste={handlePaste}
            className="h-12 w-10 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-center font-mono text-lg font-bold tabular-nums text-[var(--ink-primary)] outline-none transition-colors focus:border-[var(--brand-accent)] focus:bg-[var(--bg-surface)] focus:ring-2 focus:ring-[var(--brand-accent)]/30 disabled:opacity-50 sm:w-11"
          />
        ))}
      </div>

      {onResend && (
        <div className="text-center">
          <button
            type="button"
            disabled={cooldown > 0 || resending || disabled}
            onClick={handleResendClick}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-accent-text)] hover:underline disabled:text-[var(--ink-secondary)] disabled:no-underline"
          >
            {resending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
            )}
            {cooldown > 0 ? `${resendLabel} (${cooldown}\u00A0s)` : resendLabel}
          </button>
        </div>
      )}
    </div>
  );
}
