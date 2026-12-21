import { describe, expect, it } from 'vitest';
import { computeDocumentTotals, computeLineTotals, formatVatRateLabel } from '@/lib/billing/invoice-math';

describe('invoice-math.ts', () => {
  it('computes line discounts and multi-rate VAT breakdown accurately', () => {
    const line1 = computeLineTotals(
      { label: 'Audit', quantity: 2, unit_price_cents: 50000, discount_pct: 10, vat_rate_bps: 2000 },
      false
    );
    expect(line1.lineHtCents).toBe(90000);
    expect(line1.lineVatCents).toBe(18000);
    expect(line1.lineTtcCents).toBe(108000);

    const doc = computeDocumentTotals(
      [
        { label: 'Audit', quantity: 2, unit_price_cents: 50000, discount_pct: 10, vat_rate_bps: 2000 },
        { label: 'Formation', quantity: 1, unit_price_cents: 100000, discount_pct: 0, vat_rate_bps: 1000 },
      ],
      false
    );

    expect(doc.subtotalHtCents).toBe(190000);
    expect(doc.vatTotalCents).toBe(28000);
    expect(doc.totalTtcCents).toBe(218000);
    expect(doc.vatBreakdown).toEqual([
      { rate_bps: 1000, base_ht_cents: 100000, vat_cents: 10000 },
      { rate_bps: 2000, base_ht_cents: 90000, vat_cents: 18000 },
    ]);
  });

  it('forces 0% VAT across all lines under art. 293 B exemption', () => {
    const doc = computeDocumentTotals(
      [{ label: 'Design', quantity: 1, unit_price_cents: 100000, vat_rate_bps: 2000 }],
      true
    );
    expect(doc.subtotalHtCents).toBe(100000);
    expect(doc.vatTotalCents).toBe(0);
    expect(doc.totalTtcCents).toBe(100000);
    expect(formatVatRateLabel(550)).toBe('5,5\u00A0%');
  });
});
