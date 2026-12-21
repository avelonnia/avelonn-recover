export function parseAmountToCents(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0) return null;
    return Math.round(raw * 100);
  }
  const cleaned = raw
    .trim()
    .replace(/[\s\u00A0\u202F€$£CHF]/gi, '')
    .replace(/[^\d.,-]/g, '');
  if (!cleaned || cleaned.startsWith('-')) return null;

  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');
  let normalized = cleaned;

  if (lastComma > lastDot) {
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (lastDot > lastComma) {
    normalized = cleaned.replace(/,/g, '');
  }

  const parts = normalized.split('.');
  if (parts.length > 2) return null;
  const whole = parts[0] || '0';
  const frac = (parts[1] ?? '').padEnd(2, '0').slice(0, 2);
  if (!/^\d+$/.test(whole) || !/^\d{2}$/.test(frac)) return null;

  return Number(BigInt(whole) * 100n + BigInt(frac));
}

export function formatMoney(cents: number, currency: string, locale: 'fr' | 'en'): string {
  return new Intl.NumberFormat(locale === 'fr' ? 'fr-FR' : 'en-US', {
    style: 'currency',
    currency: currency.toUpperCase(),
  }).format(cents / 100);
}

export function formatPercent(value: number, locale: 'fr' | 'en'): string {
  return new Intl.NumberFormat(locale === 'fr' ? 'fr-FR' : 'en-US', {
    style: 'percent',
    maximumFractionDigits: 0,
  }).format(value / 100);
}

export function toReportingCents(cents: number, fxRateMicro: number): number {
  const num = BigInt(cents) * BigInt(fxRateMicro);
  return Number((num + 500_000n) / 1_000_000n);
}
