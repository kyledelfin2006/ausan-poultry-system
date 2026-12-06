/** Labelled horizontal bars scaled to the largest value. The values printed beside them are server money. */
import { Money } from '@/components/ui/Money';

export interface ComparisonBar {
  label: string;
  value: number;
  /** A CSS colour value for the bar. */
  color: string;
}

/** Bars share one scale so lengths compare honestly. */
export function ComparisonBars({ bars }: { bars: ComparisonBar[] }) {
  const largest = Math.max(1, ...bars.map((bar) => bar.value));
  return (
    <ul className="flex flex-col gap-3">
      {bars.map((bar) => (
        <li key={bar.label} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 text-sm tablet:grid-cols-[8rem_1fr_7rem] tablet:gap-x-4">
          <span>{bar.label}</span>
          <Money amount={bar.value} className="text-right text-muted tablet:order-3" />
          <span aria-hidden className="col-span-2 h-3.5 rounded bg-border tablet:order-2 tablet:col-span-1">
            <span className="block h-full rounded" style={{ width: `${Math.max(0, (bar.value / largest) * 100)}%`, background: bar.color }} />
          </span>
        </li>
      ))}
    </ul>
  );
}
