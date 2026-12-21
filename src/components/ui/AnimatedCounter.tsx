'use client';

import { useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

export function AnimatedCounter({
  value,
  format,
}: {
  value: number;
  format: (val: number) => string;
}) {
  const prefersReduced = useReducedMotion();
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (prefersReduced) {
      return;
    }

    const start = performance.now();
    const duration = 600;
    let frameId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(value * eased));
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [value, prefersReduced]);

  const shown = prefersReduced ? value : display;
  return <span className="font-mono tabular-nums">{format(shown)}</span>;
}
