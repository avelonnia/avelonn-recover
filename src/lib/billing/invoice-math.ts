import type { QuickDocumentLine, VatBreakdownEntry } from '@/lib/types';

export const ALLOWED_VAT_RATES_BPS = [0, 550, 1000, 2000] as const;

export function computeLineTotals(line: QuickDocumentLine, vatExempt293b: boolean): {
  lineHtCents: number;
  lineVatCents: number;
  lineTtcCents: number;
  effectiveVatBps: number;
} {
  const discountFactor = Math.max(0, Math.min(100, line.discount_pct ?? 0));
  const grossHt = Math.round(line.quantity * line.unit_price_cents);
  const lineHtCents = Math.round((grossHt * (100 - discountFactor)) / 100);
  const effectiveVatBps = vatExempt293b ? 0 : line.vat_rate_bps ?? 2000;
  const lineVatCents = Math.round((lineHtCents * effectiveVatBps) / 10000);
  return {
    lineHtCents,
    lineVatCents,
    lineTtcCents: lineHtCents + lineVatCents,
    effectiveVatBps,
  };
}

export function computeDocumentTotals(
  lines: QuickDocumentLine[],
  vatExempt293b: boolean
): {
  subtotalHtCents: number;
  vatTotalCents: number;
  totalTtcCents: number;
  vatBreakdown: VatBreakdownEntry[];
} {
  let subtotalHtCents = 0;
  let vatTotalCents = 0;
  const byRate = new Map<number, { base_ht_cents: number; vat_cents: number }>();

  for (const line of lines) {
    const calc = computeLineTotals(line, vatExempt293b);
    subtotalHtCents += calc.lineHtCents;
    vatTotalCents += calc.lineVatCents;

    const existing = byRate.get(calc.effectiveVatBps) ?? { base_ht_cents: 0, vat_cents: 0 };
    byRate.set(calc.effectiveVatBps, {
      base_ht_cents: existing.base_ht_cents + calc.lineHtCents,
      vat_cents: existing.vat_cents + calc.lineVatCents,
    });
  }

  const vatBreakdown: VatBreakdownEntry[] = [...byRate.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([rate_bps, sums]) => ({
      rate_bps,
      base_ht_cents: sums.base_ht_cents,
      vat_cents: sums.vat_cents,
    }));

  return {
    subtotalHtCents,
    vatTotalCents,
    totalTtcCents: subtotalHtCents + vatTotalCents,
    vatBreakdown,
  };
}

export function formatVatRateLabel(rateBps: number): string {
  const pct = rateBps / 100;
  return `${String(pct).replace('.', ',')}\u00A0%`;
}
