/** Calendar dates are Manila dates, not UTC dates. */
import { describe, expect, it } from 'vitest';
import { manilaToday } from './dates';

describe('manilaToday', () => {
  it('is already the next day in Manila when UTC is still on the previous day', () => {
    // 2026-12-04 17:30 UTC is 2026-12-05 01:30 in Manila (UTC+8).
    expect(manilaToday(Date.parse('2026-12-04T17:30:00Z'))).toBe('2026-12-05');
  });
  it('matches UTC during the Manila afternoon', () => {
    expect(manilaToday(Date.parse('2026-12-04T05:00:00Z'))).toBe('2026-12-04');
  });
});
