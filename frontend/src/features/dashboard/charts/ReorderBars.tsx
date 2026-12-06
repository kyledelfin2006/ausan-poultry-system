/** Horizontal bars of quantity on hand with a tick at the reorder level. Quantities are server counts. */
import { formatQuantity } from '@/lib/numbers';

export interface ReorderBar {
  key: string;
  name: string;
  /** Branch name shown after the product. */
  place: string;
  quantity: number;
  reorderLevel: number;
  unit: string;
}

/** One bar per product at a branch; red means at or below the reorder level (also said in words for screen readers). */
export function ReorderBars({ bars }: { bars: ReorderBar[] }) {
  return (
    <ul className="flex flex-col gap-4">
      {bars.map((bar) => {
        // The track runs to 1.6 times the reorder level so the tick sits clear of both ends.
        const track = Math.max(bar.reorderLevel * 1.6, bar.quantity, 1);
        return (
          <li key={bar.key}>
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0">
                <b className="font-semibold">{bar.name}</b> <span className="text-muted">{bar.place}</span>
              </span>
              <span className="tabular whitespace-nowrap">
                {formatQuantity(bar.quantity)} {bar.unit}
              </span>
            </div>
            <div
              role="img"
              aria-label={`${bar.name}, ${bar.place}: ${formatQuantity(bar.quantity)} ${bar.unit}, reorder level ${formatQuantity(bar.reorderLevel)}${bar.quantity <= bar.reorderLevel ? ', at or below it' : ''}`}
              className="relative h-2.5 rounded-full bg-border"
            >
              <div className="absolute inset-y-0 left-0 rounded-full bg-brand" style={{ width: `${(bar.quantity / track) * 100}%` }} />
              <i aria-hidden className="absolute -inset-y-1 w-0.5 rounded bg-text" style={{ left: `${(bar.reorderLevel / track) * 100}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
