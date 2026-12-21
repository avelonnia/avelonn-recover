import { describe, expect, it } from 'vitest';
import { detectAllowedMime, validateUploadBuffer } from '@/lib/security/file-validation';

describe('file-validation.ts', () => {
  it('detects PDF, PNG, JPEG, and WebP via magic bytes', () => {
    const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0, 0, 0, 0]);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);

    expect(detectAllowedMime(pdf)).toBe('application/pdf');
    expect(detectAllowedMime(png)).toBe('image/png');
    expect(detectAllowedMime(jpg)).toBe('image/jpeg');
    expect(detectAllowedMime(webp)).toBe('image/webp');
    expect(validateUploadBuffer(pdf)).toEqual({ ok: true, mime: 'application/pdf' });
  });

  it('rejects empty, oversized, and spoofed files', () => {
    expect(validateUploadBuffer(new Uint8Array(0))).toEqual({ ok: false, error: 'EMPTY_FILE' });
    expect(validateUploadBuffer(new Uint8Array(10 * 1024 * 1024 + 1))).toEqual({
      ok: false,
      error: 'FILE_TOO_LARGE',
    });
    const fakePdf = new Uint8Array([0x3c, 0x73, 0x63, 0x72, 0x69, 0x70, 0x74, 0x3e, 0, 0, 0, 0]);
    expect(validateUploadBuffer(fakePdf)).toEqual({ ok: false, error: 'UNSUPPORTED_FILE_TYPE' });
  });
});
