import QRCode from 'qrcode';

export function normalizeIban(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase();
}

export function formatIbanDisplay(raw: string): string {
  const clean = normalizeIban(raw);
  return clean.replace(/(.{4})/g, '$1 ').trim();
}

export function validateIbanMod97(raw: string): boolean {
  const iban = normalizeIban(raw);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) {
    return false;
  }
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const ch of rearranged) {
    const code = ch.charCodeAt(0);
    const digits = code >= 65 && code <= 90 ? String(code - 55) : ch;
    for (const d of digits) {
      remainder = (remainder * 10 + Number(d)) % 97;
    }
  }
  return remainder === 1;
}

export function normalizeBic(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase();
}

export function validateBic(raw: string): boolean {
  const bic = normalizeBic(raw);
  return /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(bic);
}

/**
 * Generates an EPC-069-12 compliant SEPA Credit Transfer QR payload.
 * https://www.europeanpaymentscouncil.eu/document-library/guidance-documents/quick-response-code-guidelines-enable-data-capture-initiation
 */
export function buildEpcSepaPayload(params: {
  beneficiaryName: string;
  iban: string;
  bic: string;
  amountCents: number;
  currency?: string;
  reference: string;
}): string | null {
  const iban = normalizeIban(params.iban);
  const bic = normalizeBic(params.bic);
  const currency = (params.currency ?? 'EUR').toUpperCase();

  if (currency !== 'EUR' || !validateIbanMod97(iban) || !validateBic(bic)) {
    return null;
  }
  if (params.amountCents <= 0 || params.amountCents > 99_999_999_99) {
    return null;
  }

  const beneficiary = params.beneficiaryName.trim().slice(0, 70);
  if (!beneficiary) return null;

  const amountStr = (params.amountCents / 100).toFixed(2);
  const reference = params.reference.trim().slice(0, 140);

  return [
    'BCD',
    '002',
    '1',
    'SCT',
    bic,
    beneficiary,
    iban,
    `EUR${amountStr}`,
    '',
    reference,
    '',
  ].join('\n');
}

export async function generateEpcQrDataUrl(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 160,
    color: {
      dark: '#111318',
      light: '#FFFFFF',
    },
  });
}
