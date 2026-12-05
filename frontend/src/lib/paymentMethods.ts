/** Payment methods in plain words, shared by purchases, deliveries and refunds. */
import type { PaymentMethod } from '@/api/types';

export const paymentMethods: { value: PaymentMethod; label: string }[] = [
  { value: 'CASH', label: 'Cash' },
  { value: 'GCASH', label: 'GCash' },
  { value: 'BANK_TRANSFER', label: 'Bank transfer' },
  { value: 'OTHER', label: 'Other' },
];

/** The plain word for a payment method. */
export function paymentLabel(method: PaymentMethod | undefined): string {
  return paymentMethods.find((m) => m.value === method)?.label ?? '—';
}
