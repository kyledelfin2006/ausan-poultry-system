/** Report period presets use inclusive Manila calendar dates and never create ranges beyond the API limit. */
import { describe, expect, it } from 'vitest';
import { defaultGranularity, inclusiveDays, presetForRange, rangeForPreset, reportRangeError } from './period';

describe('report periods', () => {
  it('builds this month, last month and year-to-date ranges from Manila dates', () => {
    expect(rangeForPreset('this-month', '2026-01-03')).toEqual({ from: '2026-01-01', to: '2026-01-03' });
    expect(rangeForPreset('last-month', '2026-03-02')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(rangeForPreset('this-year', '2026-12-07')).toEqual({ from: '2026-01-01', to: '2026-12-07' });
  });

  it('groups by day up to 62 days and by month beyond that', () => {
    expect(defaultGranularity('2026-10-01', '2026-12-01')).toBe('DAY');
    expect(defaultGranularity('2026-10-01', '2026-12-02')).toBe('MONTH');
  });

  it('recognizes a preset from a shared range and guards the inclusive 366-day API limit', () => {
    expect(presetForRange({ from: '2026-12-01', to: '2026-12-07' }, '2026-12-07')).toBe('this-month');
    expect(inclusiveDays('2025-12-08', '2026-12-08')).toBe(366);
    expect(reportRangeError('2025-12-08', '2026-12-08')).toBeUndefined();
    expect(reportRangeError('2025-12-07', '2026-12-08')).toBe('Choose a period of 366 days or fewer.');
    expect(reportRangeError('2026-12-08', '2026-12-07')).toBe('The start date must be before or the same as the end date.');
  });
});
