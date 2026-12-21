import { describe, expect, it } from 'vitest';
import {
  addDaysISO,
  diffDaysISO,
  formatDateISO,
  isValidISODate,
  isWeekdayISO,
  todayInTimezoneISO,
} from '@/lib/billing/dates';

describe('dates.ts', () => {
  it('validates strict YYYY-MM-DD calendar dates', () => {
    expect(isValidISODate('2026-12-21')).toBe(true);
    expect(isValidISODate('2026-02-29')).toBe(false);
    expect(isValidISODate('21/12/2026')).toBe(false);
  });

  it('computes today in America/New_York without J-1 UTC shift', () => {
    // 2026-12-21T03:30:00Z is still 2026-12-20 22:30 in America/New_York
    const instant = new Date('2026-12-21T03:30:00Z');
    expect(todayInTimezoneISO('America/New_York', instant)).toBe('2026-12-20');
    expect(todayInTimezoneISO('Europe/Paris', instant)).toBe('2026-12-21');
  });

  it('computes pure UTC day differences, additions, weekdays, and formatting', () => {
    expect(diffDaysISO('2026-12-21', '2026-12-14')).toBe(7);
    expect(addDaysISO('2026-12-21', -3)).toBe('2026-12-18');
    expect(isWeekdayISO('2026-12-21')).toBe(true); // Monday
    expect(isWeekdayISO('2026-12-20')).toBe(false); // Sunday
    expect(formatDateISO('2026-12-21', 'fr')).toBe('21/12/2026');
    expect(formatDateISO('2026-12-21', 'en')).toBe('12/21/2026');
  });
});
