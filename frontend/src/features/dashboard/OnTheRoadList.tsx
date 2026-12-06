/** Deliveries that have left and not yet finished, longest out first, each with how long it has been out. */
import { Link } from 'react-router';
import { Truck } from 'lucide-react';
import type { Delivery } from '@/api/types';
import { ChartCard } from './charts/ChartCard';
import { Money } from '@/components/ui/Money';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import { branchName, useBranches } from '@/features/catalog/queries';
import { clock } from '@/lib/clock';
import { cn } from '@/lib/cn';
import { paymentLabel } from '@/lib/paymentMethods';
import { useDashboardActiveDeliveries } from './queries';

/** A delivery out longer than this is flagged "out a while". */
export const OUT_A_WHILE_MINUTES = 180;
/** The bar is full at this many minutes out. */
const BAR_FULL_MINUTES = 240;

/** "25 min", "2 h 20 min" or "3 days" for a time out in whole minutes. */
export function formatElapsed(minutes: number): string {
  if (minutes < 60) return `${Math.max(0, minutes)} min`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  const days = Math.floor(minutes / (24 * 60));
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

/** Whole minutes between a start instant and now, read from the injected clock. */
export function minutesOut(startedAt: string | undefined, nowMs: number = clock.now()): number {
  const started = startedAt ? Date.parse(startedAt) : Number.NaN;
  return Number.isFinite(started) ? Math.max(0, Math.floor((nowMs - started) / 60_000)) : 0;
}

function Row({ delivery, place }: { delivery: Delivery; place: string }) {
  const minutes = minutesOut(delivery.startedAt);
  const late = minutes > OUT_A_WHILE_MINUTES;
  const out = formatElapsed(minutes);
  return (
    <li className="border-t border-border first:border-t-0">
      <Link
        to={'/deliveries/' + delivery.id}
        className="group grid min-h-16 grid-cols-[2.5rem_1fr_auto] items-center gap-x-4 gap-y-2 py-3.5 tablet:grid-cols-[2.5rem_minmax(0,1.4fr)_minmax(7rem,1fr)_9.5rem]"
      >
        <span aria-hidden className={cn('grid size-10 place-items-center rounded-[10px]', late ? 'bg-low-bg text-low-fg' : 'bg-active-bg text-active-fg')}>
          <Truck className="size-5" />
        </span>
        <span className="min-w-0">
          <span className="font-semibold text-brand group-hover:underline group-hover:underline-offset-4">{delivery.code ?? 'Delivery ' + delivery.id}</span>
          <span className="ml-2 rounded-full border border-border-strong px-2 text-xs font-semibold whitespace-nowrap text-muted">{place}</span>
          <span className="block truncate font-semibold">{delivery.customerName}</span>
          <span className="block truncate text-sm text-muted">
            {delivery.destination}
            {delivery.driverName ? ' · Driver ' + delivery.driverName : ''}
          </span>
        </span>
        <span className="text-right tablet:order-4">
          <Money amount={delivery.total ?? 0} className="block font-semibold" />
          <span className="text-sm text-muted">{paymentLabel(delivery.paymentMethod)}</span>
        </span>
        <span className="col-span-3 flex flex-col gap-1.5 text-sm text-muted tablet:col-span-1 tablet:order-3">
          <span>
            <b className={cn('font-semibold', late ? 'text-low-fg' : 'text-text')}>Out {out}</b>
            {late ? ' · out a while' : ''}
          </span>
          <span
            role="img"
            aria-label={`Out ${out}; the bar fills over ${BAR_FULL_MINUTES / 60} hours`}
            className="block h-1.5 rounded-full bg-border"
          >
            <span className={cn('block h-full rounded-full', late ? 'bg-[#c98a00]' : 'bg-active-fg')} style={{ width: `${Math.min(100, (minutes / BAR_FULL_MINUTES) * 100)}%` }} />
          </span>
        </span>
      </Link>
    </li>
  );
}

/** The "On the road now" card. */
export function OnTheRoadList() {
  const active = useDashboardActiveDeliveries();
  const branches = useBranches();
  const total = active.data?.page?.totalElements ?? 0;
  // Oldest start first, so a delivery that may be stuck is at the top.
  const rows = [...(active.data?.content ?? [])].sort((a, b) => Date.parse(a.startedAt ?? '') - Date.parse(b.startedAt ?? ''));
  return (
    <ChartCard id="on-road" title="On the road now" link={{ to: '/deliveries?status=ACTIVE', label: total > rows.length ? `View all ${total}` : 'View all' }}>
      {active.isPending || branches.isPending ? (
        <Skeleton label="Loading deliveries on the road" />
      ) : active.isError ? (
        <ErrorState error={active.error} onRetry={() => void active.refetch()} />
      ) : rows.length ? (
        <>
          <p className="mb-1 text-sm text-muted">Longest out first. The bar shows time since the driver left and turns amber after 3 hours.</p>
          <ul>
            {rows.map((delivery) => (
              <Row key={delivery.id} delivery={delivery} place={branchName(branches.data, delivery.fromBranchId)} />
            ))}
          </ul>
        </>
      ) : (
        <EmptyState title="Nothing on the road">New active deliveries will appear here.</EmptyState>
      )}
    </ChartCard>
  );
}
