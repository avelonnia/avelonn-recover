import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { decryptSecret, encryptSecret } from '@/lib/security/encryption';

describe('encryption.ts', () => {
  it('encrypts and decrypts SMTP credentials using AES-256-GCM with unique IVs', () => {
    const secret = 'app-password-super-secret-2026';
    const c1 = encryptSecret(secret);
    const c2 = encryptSecret(secret);

    expect(c1).not.toBe(secret);
    expect(c1).not.toBe(c2);
    expect(c1.startsWith('v1:')).toBe(true);
    expect(decryptSecret(c1)).toBe(secret);
    expect(decryptSecret(c2)).toBe(secret);
  });

  it('throws on tampered ciphertexts', () => {
    const c = encryptSecret('secret-value');
    const parts = c.split(':');
    parts[3] = 'AAAA' + parts[3].slice(4);
    expect(() => decryptSecret(parts.join(':'))).toThrow();
  });
});
