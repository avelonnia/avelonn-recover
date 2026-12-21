import { describe, expect, it } from 'vitest';
import {
  formatMoney,
  formatPercent,
  parseAmountToCents,
  toReportingCents,
} from '@/lib/billing/money';

describe('money.ts', () => {
  it('parses French, US, and numeric amounts into integer cents', () => {
    expect(parseAmountToCents('1 250,50 €')).toBe(125050);
    expect(parseAmountToCents('1,250.50')).toBe(125050);
    expect(parseAmountToCents('1250.5')).toBe(125050);
    expect(parseAmountToCents(99.99)).toBe(9999);
    expect(parseAmountToCents('-10.00')).toBeNull();
    expect(parseAmountToCents('')).toBeNull();
  });

  it('formats money and percentages per locale', () => {
    expect(formatMoney(148000, 'EUR', 'fr')).toContain('1');
    expect(formatMoney(148000, 'USD', 'en')).toBe('$1,480.00');
    expect(formatPercent(92, 'en')).toBe('92%');
    expect(formatPercent(92, 'fr')).toMatch(/92\s?%/);
  });

  it('converts cents using micro FX rates accurately', () => {
    expect(toReportingCents(10000, 1_000_000)).toBe(10000);
    expect(toReportingCents(10000, 920_000)).toBe(9200);
  });
});
