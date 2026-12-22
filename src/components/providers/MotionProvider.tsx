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
            color: '#0B1320',
            border: '1px solid #E4E2DC',
            borderRadius: '6px',
            boxShadow: 'none',
            fontSize: '12px',
          },
        }}
      />
    </MotionConfig>
  );
}
