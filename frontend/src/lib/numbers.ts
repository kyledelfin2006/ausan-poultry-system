/** Whole-number formatting for quantities (stock is counted in pieces, heads and bags). */
const count = new Intl.NumberFormat('en-PH', { maximumFractionDigits: 0 });

/** Formats a quantity with thousands separators, such as `1,250`. */
export function formatQuantity(value: number): string {
  return count.format(value);
}

/** Formats a signed change with an explicit sign and a real minus, such as `+20` or `−4`. */
export function formatDelta(value: number): string {
  if (value === 0) return '0';
  return `${value > 0 ? '+' : '−'}${count.format(Math.abs(value))}`;
}
