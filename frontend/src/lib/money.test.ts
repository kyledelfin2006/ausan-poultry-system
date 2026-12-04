/** Money is formatted from server values and typed amounts become 2-decimal strings. */
import { describe, expect, it } from 'vitest';
import { formatMoney, toMoneyInput } from './money';

describe('formatMoney', () => {
  it('formats server strings as PHP with two decimals', () => {
    expect(formatMoney('70000.00')).toBe('₱70,000.00');
    expect(formatMoney('0.5')).toBe('₱0.50');
  });
  it('shows a malformed value as-is instead of ₱0.00', () => {
    expect(formatMoney('abc')).toBe('abc');
  });
});

describe('toMoneyInput', () => {
  it('accepts at most two decimals and strips separators', () => {
    expect(toMoneyInput('1,250.5')).toBe('1250.50');
    expect(toMoneyInput('₱ 70000')).toBe('70000.00');
  });
  it('rejects more decimals, negatives and text', () => {
    expect(toMoneyInput('1.234')).toBeNull();
    expect(toMoneyInput('-5')).toBeNull();
    expect(toMoneyInput('ten')).toBeNull();
  });
});
