import { describe, expect, it } from 'vitest';
import {
  buildEpcSepaPayload,
  formatIbanDisplay,
  generateEpcQrDataUrl,
  validateBic,
  validateIbanMod97,
} from '@/lib/billing/sepa';

describe('sepa.ts', () => {
  it('validates French IBAN via mod 97 and rejects corrupted check digits', () => {
    expect(validateIbanMod97('FR76 3000 6000 0112 3456 7890 189')).toBe(true);
    expect(validateIbanMod97('FR77 3000 6000 0112 3456 7890 189')).toBe(false);
    expect(validateIbanMod97('INVALID')).toBe(false);
    expect(formatIbanDisplay('fr7630006000011234567890189')).toBe('FR76 3000 6000 0112 3456 7890 189');
  });

  it('validates 8 and 11 char BIC codes', () => {
    expect(validateBic('AGRIFRPP')).toBe(true);
    expect(validateBic('agrifrpp842')).toBe(true);
    expect(validateBic('123')).toBe(false);
  });

  it('builds a valid EPC-069-12 SEPA payload and generates a PNG data URL locally', async () => {
    const payload = buildEpcSepaPayload({
      beneficiaryName: 'Atelier Avelonn',
      iban: 'FR76 3000 6000 0112 3456 7890 189',
      bic: 'AGRIFRPP',
      amountCents: 138050,
      currency: 'EUR',
      reference: 'FA-2026-001',
    });

    expect(payload).not.toBeNull();
    expect(payload).toContain('BCD\n002\n1\nSCT\nAGRIFRPP\nAtelier Avelonn\nFR7630006000011234567890189\nEUR1380.50\n\nFA-2026-001');

    const dataUrl = await generateEpcQrDataUrl(payload!);
    expect(dataUrl.startsWith('data:image/png;base64,')).toBe(true);
  });

  it('rejects non-EUR currency or non-positive amounts in EPC payload', () => {
    expect(
      buildEpcSepaPayload({
        beneficiaryName: 'Atelier Avelonn',
        iban: 'FR76 3000 6000 0112 3456 7890 189',
        bic: 'AGRIFRPP',
        amountCents: 1000,
        currency: 'USD',
        reference: 'FA-2026-001',
      })
    ).toBeNull();

    expect(
      buildEpcSepaPayload({
        beneficiaryName: 'Atelier Avelonn',
        iban: 'FR76 3000 6000 0112 3456 7890 189',
        bic: 'AGRIFRPP',
        amountCents: 0,
        currency: 'EUR',
        reference: 'FA-2026-001',
      })
    ).toBeNull();
  });
});
