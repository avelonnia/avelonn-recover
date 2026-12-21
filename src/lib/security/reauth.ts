import 'server-only';
import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { timingSafeEqualStr } from '@/lib/security/tokens';

function getSigningSecret(): string {
  return (
    process.env.CREDENTIALS_ENCRYPTION_KEY?.trim() ||
    process.env.UNSUBSCRIBE_SECRET?.trim() ||
    process.env.CRON_SECRET?.trim() ||
    'avelonn-local-reauth-secret'
  );
}

export function signScopedCookieValue(scope: string, userId: string, ttlSeconds: number): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${scope}:${userId}:${exp}`;
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}:${sig}`;
}

export function verifyScopedCookieValue(
  rawValue: string | undefined,
  expectedScope: string,
  expectedUserId: string
): boolean {
  if (!rawValue) return false;
  const parts = rawValue.split(':');
  if (parts.length !== 4) return false;
  const [scope, userId, expStr, sig] = parts;
  if (scope !== expectedScope || userId !== expectedUserId) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Math.floor(Date.now() / 1000) > exp) return false;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${scope}:${userId}:${expStr}`)
    .digest('base64url');
  return timingSafeEqualStr(sig, expectedSig);
}

export async function hasRecentReauthCookie(userId: string): Promise<boolean> {
  const cookieStore = await cookies();
  return verifyScopedCookieValue(cookieStore.get('avelonn_reauth')?.value, 'reauth', userId);
}
