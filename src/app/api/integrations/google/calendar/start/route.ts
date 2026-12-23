import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAppUrl } from '@/lib/app-url';
import { signScopedCookieValue } from '@/lib/security/reauth';
import { getGoogleCalendarOAuthConfig } from '@/lib/calendar/google';

export async function GET(request: NextRequest) {
  const appUrl = getAppUrl(request).replace(/\/+$/, '');
  const returnToRaw = request.nextUrl.searchParams.get('returnTo') || '/agenda';
  const returnTo =
    returnToRaw.startsWith('/') && !returnToRaw.startsWith('//') ? returnToRaw : '/agenda';

  const { enabled, clientId, clientSecret } = getGoogleCalendarOAuthConfig();
  if (!enabled || !clientId || !clientSecret) {
    return NextResponse.redirect(`${appUrl}${returnTo}?calendar_error=not_configured`);
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.redirect(`${appUrl}/login?next=${encodeURIComponent(returnTo)}`);
  }

  const signedState = signScopedCookieValue('gcal-oauth', user.id, 600);
  const stateParam = `${signedState}|${returnTo}`;
  const redirectUri = `${appUrl}/api/integrations/google/calendar/callback`;

  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set(
    'scope',
    'https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/userinfo.email'
  );
  authUrl.searchParams.set('access_type', 'offline');
  authUrl.searchParams.set('prompt', 'consent');
  authUrl.searchParams.set('state', stateParam);

  const isHttps = appUrl.startsWith('https://');
  const res = NextResponse.redirect(authUrl.toString());
  res.cookies.set('avelonn_gcal_oauth', signedState, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: 600,
  });
  return res;
}
