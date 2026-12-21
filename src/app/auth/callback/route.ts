import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAppUrl } from '@/lib/app-url';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const oauthError = url.searchParams.get('error');
  const nextPath = url.searchParams.get('next');
  const safeNext = nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/dashboard';
  const appUrl = getAppUrl();

  if (oauthError) {
    console.error('[auth/callback] oauth error param received');
    return NextResponse.redirect(new URL('/login?auth_error=oauth', appUrl));
  }

  if (code) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) {
        console.error('[auth/callback] exchangeCodeForSession failed');
        return NextResponse.redirect(new URL('/login?auth_error=oauth', appUrl));
      }
    } catch {
      console.error('[auth/callback] unexpected exception');
      return NextResponse.redirect(new URL('/login?auth_error=oauth', appUrl));
    }
  }

  return NextResponse.redirect(new URL(safeNext, appUrl));
}
