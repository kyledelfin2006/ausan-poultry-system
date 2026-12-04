/** Status badge: icon + word + colour pair (ui-design.md §4); colour is never the only signal. */
import { Check, CircleExclamationPoint, TriangleExclamationPoint, Truck, Undo2, X, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

export type StatusTone = 'active' | 'done' | 'low' | 'cancelled' | 'returned' | 'error';

const styles: Record<StatusTone, { className: string; icon: LucideIcon }> = {
  active: { className: 'bg-active-bg text-active-fg', icon: Truck },
  done: { className: 'bg-done-bg text-done-fg', icon: Check },
  low: { className: 'bg-low-bg text-low-fg', icon: TriangleExclamationPoint },
  cancelled: { className: 'bg-cancelled-bg text-cancelled-fg', icon: X },
  returned: { className: 'bg-returned-bg text-returned-fg', icon: Undo2 },
  error: { className: 'bg-error-bg text-error-fg', icon: CircleExclamationPoint },
};

/** A rounded badge such as "✓ Done". */
export function StatusBadge({ tone, children }: { tone: StatusTone; children: string }) {
  const { className, icon: Icon } = styles[tone];
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-semibold whitespace-nowrap', className)}>
      <Icon aria-hidden className="size-4" />
      {children}
    </span>
  );
}

/** Delivery status to badge tone and plain word. */
export const deliveryStatus = {
  ACTIVE: { tone: 'active', label: 'On the road' },
  DONE: { tone: 'done', label: 'Done' },
  CANCELLED: { tone: 'cancelled', label: 'Cancelled' },
  RETURNED: { tone: 'returned', label: 'Returned' },
} as const satisfies Record<string, { tone: StatusTone; label: string }>;
