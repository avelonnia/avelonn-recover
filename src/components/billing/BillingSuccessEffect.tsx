'use client';

import { useEffect } from 'react';
import { clearPublishedBrandTheme } from '@/lib/branding/workspace-theme';

export function BillingSuccessEffect() {
  useEffect(() => {
    void fetch('/api/demo/exit', { method: 'POST' }).catch(() => undefined);
    clearPublishedBrandTheme(true);
  }, []);

  return null;
}
