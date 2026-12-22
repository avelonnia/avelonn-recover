'use client';

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

// Shared warm-up timestamp across all SmartTooltips:
// first hover waits 380ms, moving to a neighboring tooltip within 450ms opens in 120ms.
let lastTooltipClosedAt = 0;

interface SmartTooltipProps {
  content: React.ReactNode;
  shortcut?: string;
  side?: 'top' | 'bottom' | 'left' | 'right';
  /** Enable click/tap toggling (recommended for mobile ? / i info buttons) */
  clickToToggle?: boolean;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}

export function SmartTooltip({
  content,
  shortcut,
  side = 'top',
  clickToToggle = false,
  disabled = false,
  className,
  children,
}: SmartTooltipProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; placed: 'top' | 'bottom' }>({
    top: 0,
    left: 0,
    placed: side === 'bottom' ? 'bottom' : 'top',
  });
  const anchorRef = useRef<HTMLSpanElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const tooltipId = useId();

  const clearTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const scheduleOpen = useCallback(
    (immediate = false) => {
      if (disabled) return;
      clearTimers();
      if (immediate) {
        setOpen(true);
        return;
      }
      const recentlyClosed = Date.now() - lastTooltipClosedAt < 450;
      const delay = recentlyClosed ? 120 : 350;
      openTimerRef.current = window.setTimeout(() => {
        setOpen(true);
      }, delay);
    },
    [clearTimers, disabled]
  );

  const scheduleClose = useCallback(() => {
    clearTimers();
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
      lastTooltipClosedAt = Date.now();
    }, 60);
  }, [clearTimers]);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        lastTooltipClosedAt = Date.now();
      }
    };
    const onOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        anchorRef.current &&
        target &&
        !anchorRef.current.contains(target) &&
        (!tipRef.current || !tipRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    if (clickToToggle) {
      document.addEventListener('mousedown', onOutsideClick);
    }
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (clickToToggle) {
        document.removeEventListener('mousedown', onOutsideClick);
      }
    };
  }, [clickToToggle, open]);

  useLayoutEffect(() => {
    if (!open || !anchorRef.current || !tipRef.current) return;
    const rect = anchorRef.current.getBoundingClientRect();
    const tipRect = tipRef.current.getBoundingClientRect();
    const gap = 8;

    let placed: 'top' | 'bottom' = side === 'bottom' ? 'bottom' : 'top';
    let top = placed === 'top' ? rect.top - tipRect.height - gap : rect.bottom + gap;

    if (placed === 'top' && top < 8) {
      placed = 'bottom';
      top = rect.bottom + gap;
    } else if (placed === 'bottom' && top + tipRect.height > window.innerHeight - 8) {
      placed = 'top';
      top = Math.max(8, rect.top - tipRect.height - gap);
    }

    let left = rect.left + rect.width / 2 - tipRect.width / 2;
    if (side === 'right') {
      left = Math.min(window.innerWidth - tipRect.width - 8, rect.right + gap);
      top = Math.max(8, Math.min(window.innerHeight - tipRect.height - 8, rect.top + rect.height / 2 - tipRect.height / 2));
    } else if (side === 'left') {
      left = Math.max(8, rect.left - tipRect.width - gap);
      top = Math.max(8, Math.min(window.innerHeight - tipRect.height - 8, rect.top + rect.height / 2 - tipRect.height / 2));
    } else {
      left = Math.max(8, Math.min(window.innerWidth - tipRect.width - 8, left));
    }

    setCoords({ top, left, placed });
  }, [open, side, content]);

  return (
    <>
      <span
        ref={anchorRef}
        aria-describedby={open ? tooltipId : undefined}
        onMouseEnter={() => scheduleOpen(false)}
        onMouseLeave={scheduleClose}
        onFocus={() => scheduleOpen(true)}
        onBlur={scheduleClose}
        onClick={() => {
          if (clickToToggle) {
            clearTimers();
            setOpen((prev) => !prev);
          } else {
            setOpen(false);
          }
        }}
        className={className ? `inline-flex items-center ${className}` : 'inline-flex items-center'}
      >
        {children}
      </span>
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={tipRef}
            id={tooltipId}
            role="tooltip"
            style={{ top: `${coords.top}px`, left: `${coords.left}px` }}
            className="pointer-events-none fixed z-[100] flex max-w-xs items-center gap-2 rounded-[5px] border border-[#252336] bg-[#111018] px-2.5 py-1.5 text-xs font-medium leading-snug text-[#FFFFFF]"
          >
            <span>{content}</span>
            {shortcut && (
              <kbd className="shrink-0 rounded-[3px] border border-white/20 bg-white/10 px-1 py-0.5 font-mono text-xs leading-none text-[#F7F6F2]/90">
                {shortcut}
              </kbd>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
