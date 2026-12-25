import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { resolveSupabasePublicKey, resolveSupabasePublicUrl } from '@/lib/supabase/env';

const PUBLIC_PREFIXES = [
  '/',
  '/demo',
  '/pricing',
  '/tarifs',
  '/checkout/start',
  '/billing/success',
  '/rdv/',
  '/mentions-legales',
  '/cgu-cgv',
  '/confidentialite',
  '/login',
  '/signup',
  '/connexion',
  '/inscription',
  '/forgot-password',
  '/auth/callback',
  '/unsubscribe',
  '/api/auth/signout',
  '/api/demo/',
  '/api/public/',
  '/api/unsubscribe',
  '/api/webhooks/',
  '/api/cron/',
  '/api/stripe/confirm',
  '/_next/',
  '/favicon.ico',
  '/icon.png',
  '/apple-icon.png',
  '/icon.svg',
  '/brand/',
];

function isPublicPath(pathname: string): boolean {
  if (pathname === '/') return true;
  return PUBLIC_PREFIXES.some((prefix) => prefix !== '/' && pathname.startsWith(prefix));
}

function isHttpsRequest(request: NextRequest): boolean {
  return (
    request.headers.get('x-forwarded-proto') === 'https' ||
    request.nextUrl.protocol === 'https:'
  );
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isHttps = isHttpsRequest(request);
  const requestHeaders = new Headers(request.headers);

  // Safety net: if Supabase OAuth ever falls back to Site URL (/?code=...) or /connexion?code=..., forward cleanly to /auth/callback
  if (
    (pathname === '/' || pathname === '/connexion' || pathname === '/login') &&
    (request.nextUrl.searchParams.has('code') || request.nextUrl.searchParams.has('error_code'))
  ) {
    const cbUrl = new URL('/auth/callback', request.url);
    cbUrl.search = request.nextUrl.search;
    return NextResponse.redirect(cbUrl);
  }

  if (isPublicPath(pathname)) {
    const isAuthLoginPath = pathname === '/connexion' || pathname === '/login';
    if (isAuthLoginPath) {
      request.cookies.delete('avelonn_pending_plan');
      const res = NextResponse.next({ request: { headers: requestHeaders } });
      res.cookies.set('avelonn_pending_plan', '', {
        path: '/',
        maxAge: 0,
        sameSite: 'lax',
        secure: isHttps,
      });
      res.cookies.delete('avelonn_pending_plan');
      return res;
    }
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  const supabaseUrl = resolveSupabasePublicUrl();
  const supabaseAnonKey = resolveSupabasePublicKey();

  if (!supabaseUrl || !supabaseAnonKey) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
    }
    return NextResponse.redirect(new URL('/connexion', request.url));
  }

  let response = NextResponse.next({ request: { headers: requestHeaders } });

  const supabase = createServerClient(
    supabaseUrl,
    supabaseAnonKey,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });
          response = NextResponse.next({ request: { headers: requestHeaders } });
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, {
              ...options,
              sameSite: options?.sameSite ?? 'lax',
              secure: isHttps,
            });
          });
        },
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
    }
    return NextResponse.redirect(new URL('/connexion', request.url));
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp)$).*)'],
};
