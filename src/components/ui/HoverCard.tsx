'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

interface HoverCardProps {
  trigger: React.ReactNode;
  children: React.ReactNode;
  openDelay?: number;
  closeDelay?: number;
  disabled?: boolean;
}

export function HoverCard({
  trigger,
  children,
  openDelay = 380,
  closeDelay = 120,
  disabled = false,
}: HoverCardProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);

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

  const handleEnter = useCallback(() => {
    if (disabled) return;
    clearTimers();
    openTimerRef.current = window.setTimeout(() => {
      setOpen(true);
    }, openDelay);
  }, [clearTimers, disabled, openDelay]);

  const handleLeave = useCallback(() => {
    clearTimers();
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
    }, closeDelay);
  }, [clearTimers, closeDelay]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current || !cardRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const cardRect = cardRef.current.getBoundingClientRect();
    const gap = 8;

    let top = rect.bottom + gap;
    if (top + cardRect.height > window.innerHeight - 10) {
      top = Math.max(10, rect.top - cardRect.height - gap);
    }
    const left = Math.max(
      10,
      Math.min(window.innerWidth - cardRect.width - 10, rect.left)
    );
    setCoords({ top, left });
  }, [open]);

  return (
    <>
      <span
        ref={triggerRef}
        onMouseEnter={handleEnter}
        onMouseLeave={handleLeave}
        onFocus={handleEnter}
        onBlur={handleLeave}
        className="inline-flex items-center"
      >
        {trigger}
      </span>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={cardRef}
            onMouseEnter={handleEnter}
            onMouseLeave={handleLeave}
            style={{ top: `${coords.top}px`, left: `${coords.left}px` }}
            className="fixed z-[95] w-72 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-left text-[var(--ink-primary)]"
          >
            {children}
          </div>,
          document.body
        )}
    </>
  );
}
