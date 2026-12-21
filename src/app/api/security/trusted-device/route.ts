import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { signScopedCookieValue, verifyScopedCookieValue } from '@/lib/security/reauth';

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const cookieVal = request.cookies.get('avelonn_trusted_device')?.value;
  const trusted = verifyScopedCookieValue(cookieVal, 'device', user.id);
  return NextResponse.json({ trusted });
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const isHttps =
    request.headers.get('x-forwarded-proto') === 'https' ||
    request.nextUrl.protocol === 'https:';
  const token = signScopedCookieValue('device', user.id, 60 * 60 * 24 * 30);
  const res = NextResponse.json({ ok: true, trusted: true });
  res.cookies.set('avelonn_trusted_device', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
