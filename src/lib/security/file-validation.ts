export type AllowedMime = 'application/pdf' | 'image/png' | 'image/jpeg' | 'image/webp';

const MAX_BYTES = 10 * 1024 * 1024; // 10 Mo

export function detectAllowedMime(bytes: Uint8Array): AllowedMime | null {
  if (bytes.length < 12) return null;

  // %PDF-
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d) {
    return 'application/pdf';
  }
  // PNG
  if (
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  // JPEG
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // WebP (RIFF....WEBP)
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

export function validateUploadBuffer(bytes: Uint8Array): { ok: true; mime: AllowedMime } | { ok: false; error: string } {
  if (bytes.byteLength === 0) return { ok: false, error: 'EMPTY_FILE' };
  if (bytes.byteLength > MAX_BYTES) return { ok: false, error: 'FILE_TOO_LARGE' };
  const mime = detectAllowedMime(bytes);
  if (!mime) return { ok: false, error: 'UNSUPPORTED_FILE_TYPE' };
  return { ok: true, mime };
}
