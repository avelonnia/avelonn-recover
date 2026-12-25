'use client';

export const PENDING_PLAN_COOKIE_NAME = 'avelonn_pending_plan';
export const AUTH_ORIGIN_COOKIE_NAME = 'avelonn_auth_origin';
export const PRIMARY_PROD_ORIGIN = 'https://avelonn-recover.vercel.app';

export function isVercelPreviewHashHost(hostname: string): boolean {
  return /^avelonn-recover-[a-z0-9]+-avelonnia\.vercel\.app$/i.test(hostname.trim());
}

export function normalizePhoneNumber(raw: string): string | null {
  const cleaned = raw.replace(/[\s().-]/g, '');
  if (!cleaned) return null;
  if (/^0[67]\d{8}$/.test(cleaned)) {
    return `+33${cleaned.slice(1)}`;
  }
  if (/^00\d{8,15}$/.test(cleaned)) {
    return `+${cleaned.slice(2)}`;
  }
  if (/^\+[1-9]\d{7,14}$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}

export function getClientRedirectOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured && /^https?:\/\//.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

export function clearPendingPlanBrowserCookie(): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${PENDING_PLAN_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax`;
  document.cookie = `${PENDING_PLAN_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax; Secure`;
}

export function setPendingPlanBrowserCookie(value: string): void {
  if (typeof document === 'undefined') return;
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${PENDING_PLAN_COOKIE_NAME}=${encodeURIComponent(value)}; Path=/; Max-Age=900; SameSite=Lax${secure}`;
}

export function setAuthOriginBrowserCookie(origin: 'login' | 'signup'): void {
  if (typeof document === 'undefined') return;
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${AUTH_ORIGIN_COOKIE_NAME}=${origin}; Path=/; Max-Age=900; SameSite=Lax${secure}`;
}

export function GoogleLogo() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export function MicrosoftLogo() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 21 21" aria-hidden="true">
      <rect x="1" y="1" width="9" height="9" fill="#F25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
      <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
      <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
    </svg>
  );
}
