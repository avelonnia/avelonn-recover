import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { signScopedCookieValue } from '@/lib/security/reauth';

const reauthSchema = z.discriminatedUnion('method', [
  z.object({
    method: z.literal('password'),
    password: z.string().min(1),
  }),
  z.object({
    method: z.literal('totp'),
    code: z.string().regex(/^\d{6}$/),
  }),
  z.object({
    method: z.literal('otp_email'),
    code: z.string().regex(/^\d{6}$/),
  }),
]);

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !user.email) {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  }

  const rl = await checkRateLimit('reauth', user.id, 10, '10 m');
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'RATE_LIMITED', message: 'Trop de tentatives. Réessayez dans quelques minutes.' },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = reauthSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', message: 'Saisie invalide.' }, { status: 400 });
  }

  let verified = false;
  if (parsed.data.method === 'password') {
    const { error } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: parsed.data.password,
    });
    verified = !error;
  } else if (parsed.data.method === 'totp') {
    const { data: factors } = await supabase.auth.mfa.listFactors();
    const totpFactor = factors?.totp?.find((f) => f.status === 'verified');
    if (totpFactor) {
      const { data: challenge, error: chErr } = await supabase.auth.mfa.challenge({
        factorId: totpFactor.id,
      });
      if (!chErr && challenge) {
        const { error: verErr } = await supabase.auth.mfa.verify({
          factorId: totpFactor.id,
          challengeId: challenge.id,
          code: parsed.data.code,
        });
        verified = !verErr;
      }
    }
  } else if (parsed.data.method === 'otp_email') {
    const { error } = await supabase.auth.verifyOtp({
      email: user.email,
      token: parsed.data.code,
      type: 'email',
    });
    verified = !error;
  }

  if (!verified) {
    return NextResponse.json(
      { error: 'REAUTH_FAILED', message: 'Vérification incorrecte. Réessayez.' },
      { status: 403 }
    );
  }

  const isHttps =
    request.headers.get('x-forwarded-proto') === 'https' ||
    request.nextUrl.protocol === 'https:';
  const token = signScopedCookieValue('reauth', user.id, 600);
  const res = NextResponse.json({ ok: true });
  res.cookies.set('avelonn_reauth', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: 600,
  });
  return res;
}
