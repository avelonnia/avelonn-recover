import 'server-only';
import crypto from 'node:crypto';

function isUsableEncryptionSeed(raw: string | undefined): raw is string {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (trimmed.length < 16) return false;
  const lower = trimmed.toLowerCase();
  if (lower.includes('colle_ici') || lower.includes('votre-cle') || lower.includes('example')) {
    return false;
  }
  return true;
}

function getEncryptionKeyBuffer(): Buffer {
  const primary = process.env.CREDENTIALS_ENCRYPTION_KEY?.trim();
  if (isUsableEncryptionSeed(primary)) {
    return crypto.createHash('sha256').update(primary).digest();
  }

  const fallbackSeed =
    (isUsableEncryptionSeed(process.env.SUPABASE_SECRET_KEY) && process.env.SUPABASE_SECRET_KEY!.trim()) ||
    (isUsableEncryptionSeed(process.env.SUPABASE_SERVICE_ROLE_KEY) && process.env.SUPABASE_SERVICE_ROLE_KEY!.trim()) ||
    (isUsableEncryptionSeed(process.env.CRON_SECRET) && process.env.CRON_SECRET!.trim()) ||
    (isUsableEncryptionSeed(process.env.UNSUBSCRIBE_SECRET) && process.env.UNSUBSCRIBE_SECRET!.trim()) ||
    'avelonn-local-dev-key-only';

  if (process.env.NODE_ENV === 'production') {
    console.warn('[encryption] CREDENTIALS_ENCRYPTION_KEY missing or placeholder; using deterministic server fallback seed.');
  }
  return crypto.createHash('sha256').update(fallbackSeed).digest();
}

export function encryptSecret(plaintext: string): string {
  const key = getEncryptionKeyBuffer();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString('base64url')}:${authTag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

export function decryptSecret(payload: string): string {
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new Error('INVALID_ENCRYPTED_PAYLOAD');
  }
  const key = getEncryptionKeyBuffer();
  const iv = Buffer.from(parts[1], 'base64url');
  const authTag = Buffer.from(parts[2], 'base64url');
  const ciphertext = Buffer.from(parts[3], 'base64url');

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}
