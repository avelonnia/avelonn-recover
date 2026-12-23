import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAppUrl } from '@/lib/app-url';
import { signScopedCookieValue } from '@/lib/security/reauth';

export async function GET(request: NextRequest) {
  const appUrl = getAppUrl(request).replace(/\/+$/, '');
  const returnToRaw = request.nextUrl.searchParams.get('returnTo') || '/settings';
  const returnTo = returnToRaw.startsWith('/') && !returnToRaw.startsWith('//') ? returnToRaw : '/settings';

  const enabled =
    process.env.NEXT_PUBLIC_ENABLE_MICROSOFT_OAUTH === 'true' ||
    process.env.NEXT_PUBLIC_ENABLE_EMAIL_OAUTH === 'true';
  const clientId = process.env.MICROSOFT_MAIL_CLIENT_ID?.trim();
  const clientSecret = process.env.MICROSOFT_MAIL_CLIENT_SECRET?.trim();

  if (!enabled || !clientId || !clientSecret) {
    return NextResponse.redirect(`${appUrl}${returnTo}?email_error=microsoft_validation_pending`);
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.redirect(`${appUrl}/login?next=${encodeURIComponent(returnTo)}`);
  }

  const signedState = signScopedCookieValue('microsoft-oauth', user.id, 600);
  const stateParam = `${signedState}|${returnTo}`;
  const redirectUri = `${appUrl}/api/email-connections/microsoft/callback`;

  const authUrl = new URL('https://login.microsoftonline.com/common/oauth2/v2.0/authorize');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('response_mode', 'query');
  authUrl.searchParams.set('scope', 'offline_access User.Read Mail.Send Mail.Read');
  authUrl.searchParams.set('prompt', 'consent');
  authUrl.searchParams.set('state', stateParam);

  const isHttps = appUrl.startsWith('https://');
  const res = NextResponse.redirect(authUrl.toString());
  res.cookies.set('avelonn_ms_oauth', signedState, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: 600,
  });
  return res;
}
