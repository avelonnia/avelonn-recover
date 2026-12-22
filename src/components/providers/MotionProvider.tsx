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
            background: '#161A2E',
            color: '#F8FAFC',
            border: '1px solid #323856',
            borderRadius: '6px',
            boxShadow: 'none',
            fontSize: '12px',
          },
        }}
      />
    </MotionConfig>
  );
}
