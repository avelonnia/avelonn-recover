import 'server-only';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export function sha256Hex(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function signUnsubscribeToken(contactId: string, secret: string): string {
  const payload = Buffer.from(JSON.stringify({ cid: contactId })).toString('base64url');
  const sig = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyUnsubscribeToken(token: string, secret: string): string | null {
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = createHmac('sha256', secret).update(payload).digest('base64url');
  if (!timingSafeEqualStr(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { cid?: string };
    return typeof parsed.cid === 'string' && /^[0-9a-f-]{36}$/.test(parsed.cid) ? parsed.cid : null;
  } catch {
    return null;
  }
}

export function verifySvixSignature(params: {
  rawBody: string;
  svixId: string | null;
  svixTimestamp: string | null;
  svixSignature: string | null;
  secret: string;
}): boolean {
  const { rawBody, svixId, svixTimestamp, svixSignature, secret } = params;
  if (!svixId || !svixTimestamp || !svixSignature) return false;

  const ts = Number(svixTimestamp);
  if (!Number.isFinite(ts) || Math.abs(Math.floor(Date.now() / 1000) - ts) > 300) {
    return false;
  }

  const keyBytes = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
  const signedPayload = `${svixId}.${svixTimestamp}.${rawBody}`;
  const expected = createHmac('sha256', keyBytes).update(signedPayload).digest('base64');

  const candidates = svixSignature.split(' ').map((part) => {
    const [version, value] = part.split(',');
    return version === 'v1' ? value : null;
  }).filter((v): v is string => Boolean(v));

  return candidates.some((candidate) => timingSafeEqualStr(candidate, expected));
}
