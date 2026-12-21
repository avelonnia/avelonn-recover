import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';

const enterSchema = z.object({
  email: z.string().trim().email().optional(),
  companyName: z.string().trim().max(120).optional(),
});

export async function POST(request: NextRequest) {
  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const isHttps =
    request.headers.get('x-forwarded-proto') === 'https' ||
    request.nextUrl.protocol === 'https:';

  const parsed = enterSchema.safeParse(body);
  const res = NextResponse.json({ ok: true });

  res.cookies.set('avelonn_demo', '1', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: 60 * 60 * 24,
  });

  if (parsed.success && parsed.data.email) {
    res.cookies.set('avelonn_demo_email', parsed.data.email, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttps,
      path: '/',
      maxAge: 60 * 60 * 24,
    });
  }

  if (parsed.success && parsed.data.companyName) {
    res.cookies.set('avelonn_demo_company', parsed.data.companyName, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttps,
      path: '/',
      maxAge: 60 * 60 * 24,
    });
  }

  return res;
}
