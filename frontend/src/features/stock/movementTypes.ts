/**
 * Stock movement types in plain words (ui-design.md §5) and the rules the form needs: who may record each type,
 * which way it moves stock, and which extra fields it asks for (docs/api/rules.md, Stock).
 */
import type { Capability, MovementType } from '@/api/types';

export interface MovementTypeInfo {
  label: string;
  /** One line under the choice explaining when to use it. */
  description: string;
  /** add: quantity sent positive; remove: sent negative; either: the user picks (adjustments). */
  direction: 'add' | 'remove' | 'either';
  /** Recordable from the form; delivery movements only come from deliveries. */
  recordable: boolean;
  /** Needed to record it; absent means every role. */
  capability?: Capability;
  needsCost: boolean;
  needsReason: boolean;
}

export const movementTypes: Record<MovementType, MovementTypeInfo> = {
  PURCHASE: { label: 'Purchase', description: 'Bought from a supplier. Records the payment and updates the average cost.', direction: 'add', recordable: true, needsCost: true, needsReason: false },
  DONATION: { label: 'Donation', description: 'Received free of charge. Costs nothing.', direction: 'add', recordable: true, needsCost: false, needsReason: false },
  USAGE: { label: 'Usage', description: 'Used up or lost, such as feed given to birds or a broken item.', direction: 'remove', recordable: true, needsCost: false, needsReason: true },
  OPENING: { label: 'Opening stock', description: 'What was already on the shelf when Ausan started using this system.', direction: 'add', recordable: true, capability: 'ADJUST_STOCK', needsCost: false, needsReason: false },
  ADJUSTMENT: { label: 'Adjustment', description: 'A correction after a physical count. Needs a reason.', direction: 'either', recordable: true, capability: 'ADJUST_STOCK', needsCost: false, needsReason: true },
  DELIVERY_OUT: { label: 'Delivery', description: 'Taken out by a delivery.', direction: 'remove', recordable: false, needsCost: false, needsReason: false },
  DELIVERY_REVERSAL: { label: 'Delivery reversed', description: 'Returned to stock by a cancelled or returned delivery.', direction: 'add', recordable: false, needsCost: false, needsReason: false },
};

/** The types this user may record, in the order the form offers them. */
export function recordableTypes(can: (c: Capability) => boolean): MovementType[] {
  return (['PURCHASE', 'DONATION', 'USAGE', 'OPENING', 'ADJUSTMENT'] as const).filter((t) => {
    const info = movementTypes[t];
    return info.recordable && (!info.capability || can(info.capability));
  });
}

export const paymentMethods = [
  { value: 'CASH', label: 'Cash' },
  { value: 'GCASH', label: 'GCash' },
  { value: 'BANK_TRANSFER', label: 'Bank transfer' },
  { value: 'OTHER', label: 'Other' },
] as const;
