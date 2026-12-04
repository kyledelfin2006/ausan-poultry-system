/**
 * Formats server money for display. The browser never adds or multiplies money (docs/api/integration-guide.md §4);
 * it only formats the values the server sends.
 */
const php = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Formats a server amount such as `"70000.00"` as `₱70,000.00`. */
export function formatMoney(amount: string | number): string {
  const value = typeof amount === 'number' ? amount : Number(amount);
  // A malformed value is shown as-is rather than as a misleading ₱0.00.
  return Number.isFinite(value) ? php.format(value) : String(amount);
}

/** Converts a typed amount to the 2-decimal string the API expects; returns null when it is not a number. */
export function toMoneyInput(typed: string): string | null {
  const trimmed = typed.replace(/[,\s₱]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  return Number(trimmed).toFixed(2);
}
