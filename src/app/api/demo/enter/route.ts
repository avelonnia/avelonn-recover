import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { getAppUrl } from '@/lib/app-url';

const enterSchema = z.object({
  email: z.string().trim().email('Adresse email invalide').max(200),
  companyName: z.string().trim().max(120).optional().or(z.literal('')),
  gdprConsent: z.literal(true, {
    message: 'Veuillez accepter l’envoi de votre accès à la démo.',
  }),
  source: z.string().trim().max(40).optional(),
});

function hashIp(ip: string): string {
  const salt = process.env.UNSUBSCRIBE_SECRET || process.env.CRON_SECRET || 'avelonn-demo-salt';
  return crypto.createHash('sha256').update(`${salt}:${ip}`).digest('hex').slice(0, 32);
}

async function sendDemoRecapEmail(email: string, companyName: string | null) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail = process.env.RESEND_FROM_EMAIL?.trim();
  if (!apiKey || !fromEmail || apiKey.startsWith('re_...')) return;

  const appUrl = getAppUrl();
  const demoUrl = `${appUrl}/demo`;
  const signupUrl = `${appUrl}/signup?email=${encodeURIComponent(email)}`;
  const companyLine = companyName ? ` pour ${companyName}` : '';

  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(8_000),
      body: JSON.stringify({
        from: fromEmail,
        to: [email],
        subject: 'Votre accès à la démo interactive Avelonn Recover',
        text: [
          `Bonjour,`,
          ``,
          `Votre espace de démonstration interactive Avelonn Recover${companyLine} est prêt.`,
          ``,
          `Rouvrir la démo : ${demoUrl}`,
          `Créer votre espace réel (essai 7 jours) : ${signupUrl}`,
          ``,
          `À très vite,`,
          `L’équipe Avelonn Recover`,
        ].join('\n'),
      }),
    });
  } catch {
    // Non-blocking recap email
  }
}

export async function POST(request: NextRequest) {
  const forwardedFor = request.headers.get('x-forwarded-for') ?? '';
  const clientIp = forwardedFor.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown';

  const rl = await checkRateLimit('demo-enter', clientIp, 12, '10 m');
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'RATE_LIMITED', message: 'Trop de tentatives. Réessayez dans quelques minutes.' },
      { status: 429 }
    );
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = enterSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'VALIDATION_ERROR', message: 'Renseignez un email professionnel valide et cochez la case de consentement.' },
      { status: 400 }
    );
  }

  const email = parsed.data.email.toLowerCase();
  const company = parsed.data.companyName?.trim() || null;
  const source = parsed.data.source?.trim() || 'web';

  // Persist lead when Supabase Admin is configured (non-blocking if local env lacks keys)
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const admin = createSupabaseAdmin();
      await admin.from('demo_leads').insert({
        email,
        company,
        source,
        ip_hash: hashIp(clientIp),
      });
    } catch (err) {
      console.error('[demo/enter] lead insert failed:', err instanceof Error ? err.message : 'unknown');
    }
  }

  // Send discrete recap email asynchronously without blocking sandbox entry
  void sendDemoRecapEmail(email, company);

  const isHttps =
    request.headers.get('x-forwarded-proto') === 'https' ||
    request.nextUrl.protocol === 'https:';

  const res = NextResponse.json({ ok: true, email });

  res.cookies.set('avelonn_demo', '1', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });

  res.cookies.set('avelonn_demo_email', email, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });

  if (company) {
    res.cookies.set('avelonn_demo_company', company, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttps,
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });
  }

  return res;
}
