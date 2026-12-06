/** What needs a person today: deliveries on the road, products low on stock, and money held from cancelled deliveries. */
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Banknote, TriangleAlert, Truck } from 'lucide-react';
import type { Dashboard } from '@/api/types';
import { ChartCard } from './charts/ChartCard';
import { Money } from '@/components/ui/Money';
import { ErrorState, Skeleton } from '@/components/ui/States';
import { useDeliverySummary } from '@/features/deliveries/queries';
import { cn } from '@/lib/cn';

interface Row {
  key: string;
  icon: ReactNode;
  tone: string;
  title: string;
  why: string;
  to: string;
  value: ReactNode;
  /** Whether there is anything to do; quiet rows are shown muted. */
  open: boolean;
}

function RowLink({ row }: { row: Row }) {
  return (
    <li className="border-t border-border first:border-t-0">
      <Link to={row.to} className="group grid min-h-16 grid-cols-[2.5rem_1fr_auto] items-center gap-3 py-3.5">
        <span aria-hidden className={cn('grid size-10 place-items-center rounded-[10px]', row.open ? row.tone : 'bg-border text-muted')}>
          {row.icon}
        </span>
        <span>
          <span className="block font-semibold group-hover:underline group-hover:underline-offset-4">{row.title}</span>
          <span className="block text-sm text-muted">{row.why}</span>
        </span>
        <span className={cn('font-heading text-2xl font-bold tabular', !row.open && 'text-muted')}>{row.value}</span>
      </Link>
    </li>
  );
}

/** The "Needs attention" card. */
export function AttentionList({ dashboard }: { dashboard: { data?: Dashboard; isPending: boolean; error: unknown; refetch: () => unknown } }) {
  const counts = useDeliverySummary({});
  if (dashboard.isPending || counts.isPending) {
    return (
      <ChartCard id="attention" title="Needs attention">
        <Skeleton label="Loading what needs attention" />
      </ChartCard>
    );
  }
  if (dashboard.error || counts.isError || !dashboard.data) {
    return (
      <ChartCard id="attention" title="Needs attention">
        <ErrorState error={dashboard.error ?? counts.error} onRetry={() => void (dashboard.refetch(), counts.refetch())} />
      </ChartCard>
    );
  }
  const active = counts.data.active ?? 0;
  const low = dashboard.data.lowStockProducts ?? 0;
  const held = dashboard.data.retainedOnCancelledDeliveries;
  const rows: Row[] = [
    { key: 'road', icon: <Truck className="size-5" />, tone: 'bg-active-bg text-active-fg', title: 'Deliveries on the road', why: 'Open one to complete or cancel it', to: '/deliveries?status=ACTIVE', value: active, open: active > 0 },
    { key: 'low', icon: <TriangleAlert className="size-5" />, tone: 'bg-low-bg text-low-fg', title: 'Products low on stock', why: 'At or below their reorder level', to: '/stock?low=1', value: low, open: low > 0 },
    ...(held !== undefined
      ? [{ key: 'held', icon: <Banknote className="size-5" />, tone: 'bg-error-bg text-error-fg', title: 'Money still held', why: 'From cancelled and returned deliveries', to: '/deliveries?status=CANCELLED', value: <Money amount={held} className="text-xl" />, open: Number(held) > 0 }]
      : []),
  ];
  return (
    <ChartCard id="attention" title="Needs attention">
      {rows.every((row) => !row.open) ? <p className="mb-1 text-sm text-muted">All clear. Nothing needs you right now.</p> : null}
      <ul>
        {rows.map((row) => (
          <RowLink key={row.key} row={row} />
        ))}
      </ul>
    </ChartCard>
  );
}
