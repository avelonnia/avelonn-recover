import { describe, expect, it } from 'vitest';
import {
  getFrenchPublicHolidays,
  isFrenchPublicHolidayISO,
  isWithinPauseRangeISO,
} from '@/lib/billing/holidays';

describe('holidays.ts', () => {
  it('computes fixed and movable French public holidays for 2026', () => {
    const holidays = getFrenchPublicHolidays(2026);
    // 2026 Easter Sunday is April 5 -> Easter Monday April 6, Ascension May 14, Pentecôte May 25
    expect(holidays.has('2026-01-01')).toBe(true);
    expect(holidays.has('2026-04-06')).toBe(true);
    expect(holidays.has('2026-05-01')).toBe(true);
    expect(holidays.has('2026-05-14')).toBe(true);
    expect(holidays.has('2026-05-25')).toBe(true);
    expect(holidays.has('2026-07-14')).toBe(true);
    expect(holidays.has('2026-12-25')).toBe(true);

    expect(isFrenchPublicHolidayISO('2026-07-14')).toBe(true);
    expect(isFrenchPublicHolidayISO('2026-07-15')).toBe(false);
  });

  it('checks inclusive holiday pause date ranges', () => {
    expect(isWithinPauseRangeISO('2026-08-10', '2026-08-01', '2026-08-15')).toBe(true);
    expect(isWithinPauseRangeISO('2026-08-01', '2026-08-01', '2026-08-15')).toBe(true);
    expect(isWithinPauseRangeISO('2026-08-20', '2026-08-01', '2026-08-15')).toBe(false);
    expect(isWithinPauseRangeISO('2026-08-10', null, '2026-08-15')).toBe(false);
  });
});
