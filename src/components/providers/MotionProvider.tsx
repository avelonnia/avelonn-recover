'use client';

import { MotionConfig } from 'framer-motion';
import { Toaster } from 'sonner';

export function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      {children}
      <Toaster
        position="bottom-right"
        toastOptions={{
          style: {
            background: '#FFFFFF',
            color: '#111018',
            border: '1px solid #E6E6EE',
            borderRadius: '6px',
            boxShadow: 'none',
            fontSize: '12px',
          },
        }}
      />
    </MotionConfig>
  );
}
