import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const PUBLIC_PREFIXES = [
  '/',
  '/pricing',
  '/checkout',
  '/mentions-legales',
  '/cgu-cgv',
  '/confidentialite',
  '/login',
  '/signup',
  '/forgot-password',
  '/auth/callback',
  '/unsubscribe',
  '/api/demo/',
  '/api/unsubscribe',
  '/api/webhooks/',
  '/api/cron/',
  '/_next/',
  '/favicon.ico',
  '/icon.svg',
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
  const { pathname, searchParams } = request.nextUrl;
  const isHttps = isHttpsRequest(request);
  const requestHeaders = new Headers(request.headers);

  if (isPublicPath(pathname)) {
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  const wantsDemo = searchParams.get('demo') === '1';
  const isDemoCookie = request.cookies.get('avelonn_demo')?.value === '1';
  const allowDemoPage = !pathname.startsWith('/api/') && (wantsDemo || isDemoCookie);

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    if (allowDemoPage) {
      if (wantsDemo) requestHeaders.set('x-avelonn-demo', '1');
      const demoRes = NextResponse.next({ request: { headers: requestHeaders } });
      if (wantsDemo) {
        demoRes.cookies.set('avelonn_demo', '1', {
          httpOnly: true,
          sameSite: 'lax',
          secure: isHttps,
          path: '/',
          maxAge: 60 * 60 * 24,
        });
      }
      return demoRes;
    }
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
    }
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  const response = NextResponse.next({ request: { headers: requestHeaders } });

  const supabase = createServerClient(
    supabaseUrl,
    supabaseAnonKey,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, {
              ...options,
              httpOnly: true,
              sameSite: 'lax',
              secure: isHttps,
            });
          });
        },
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    if (allowDemoPage) {
      if (wantsDemo) requestHeaders.set('x-avelonn-demo', '1');
      const demoRes = NextResponse.next({ request: { headers: requestHeaders } });
      if (wantsDemo) {
        demoRes.cookies.set('avelonn_demo', '1', {
          httpOnly: true,
          sameSite: 'lax',
          secure: isHttps,
          path: '/',
          maxAge: 60 * 60 * 24,
        });
      }
      return demoRes;
    }
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
    }
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp)$).*)'],
};
