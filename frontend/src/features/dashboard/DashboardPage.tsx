/**
 * Working overview. Each card answers one question (how are sales and collections going, what needs me, where is stock
 * short, what is on the road); charts carry the shape and exact values appear on hover, focus and in the daily table.
 * Money comes from the server and is only formatted here; the browser scales numbers to pixels and angles, nothing more.
 */
import { useState } from 'react';
import type { ProductStock, SeriesPoint } from '@/api/types';
import { useSession } from '@/auth/session';
import { PageHeader } from '@/components/layout/PageHeader';
import { DataTable } from '@/components/ui/DataTable';
import { Money } from '@/components/ui/Money';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import { branchName, useBranches } from '@/features/catalog/queries';
import { useDeliverySummary } from '@/features/deliveries/queries';
import { useStockSummary } from '@/features/stock/queries';
import { cn } from '@/lib/cn';
import { addDays, formatDay, manilaToday } from '@/lib/dates';
import { AttentionList } from './AttentionList';
import { ChartCard } from './charts/ChartCard';
import { ComparisonBars } from './charts/ComparisonBars';
import { Donut } from './charts/Donut';
import { LineGapChart } from './charts/LineGapChart';
import { ReorderBars, type ReorderBar } from './charts/ReorderBars';
import { Ring } from './charts/Ring';
import { OnTheRoadList } from './OnTheRoadList';
import { useDashboard, useDashboardSeries } from './queries';

const RANGES = [7, 30] as const;

function RangeSwitch({ value, onChange }: { value: number; onChange: (days: number) => void }) {
  return (
    <div role="group" aria-label="Chart range" className="inline-flex overflow-hidden rounded-[var(--radius-control)] border border-border">
      {RANGES.map((days) => (
        <button
          key={days}
          type="button"
          aria-pressed={value === days}
          onClick={() => onChange(days)}
          className={cn('min-h-11 px-4 text-sm font-semibold', value === days ? 'bg-brand text-on-brand' : 'bg-surface text-text hover:bg-bg')}
        >
          {days} days
        </button>
      ))}
    </div>
  );
}

/**
 * A server amount without its minus sign, for sentences that say "took back" or "refunded" instead of printing a
 * negative figure. It changes how the value is shown, not what it is.
 */
function unsigned(amount: string | number): string {
  return String(amount).replace(/^-/, '');
}

function SalesCard({ dashboard }: { dashboard: ReturnType<typeof useDashboard> }) {
  const [days, setDays] = useState<number>(30);
  const today = manilaToday();
  const series = useDashboardSeries(addDays(today, -(days - 1)), today);
  const figures = dashboard.data?.today;
  const sold = figures?.netSales ?? 0;
  const collected = figures?.netCollected ?? 0;
  const points: SeriesPoint[] = series.data?.points ?? [];
  return (
    <ChartCard id="sales-collections" title="Sales and collections" aside={<RangeSwitch value={days} onChange={setDays} />}>
      {dashboard.isPending ? (
        <Skeleton lines={2} label="Loading today's sales" />
      ) : dashboard.isError ? (
        <ErrorState error={dashboard.error} onRetry={() => void dashboard.refetch()} />
      ) : (
        <p className="mb-3 max-w-[32ch] font-heading text-2xl leading-tight font-bold tabular tablet:text-[26px]">
          {sold > 0 ? (
            <>
              <span className="text-brand">
                <Money amount={sold} /> sold
              </span>{' '}
              today, <span className="text-[var(--color-chart-collections)]"><Money amount={collected} /> collected</span>.
            </>
          ) : sold < 0 ? (
            <>
              No new sales today. Cancellations and returns took back{' '}
              <span className="text-brand"><Money amount={unsigned(sold)} /></span> of earlier sales
              {collected < 0 ? (
                <>
                  , and <span className="text-[var(--color-chart-collections)]"><Money amount={unsigned(collected)} /> was refunded</span>.
                </>
              ) : collected > 0 ? (
                <>
                  , with <span className="text-[var(--color-chart-collections)]"><Money amount={collected} /> collected</span>.
                </>
              ) : (
                '.'
              )}
            </>
          ) : collected > 0 ? (
            <>
              No sales today, <span className="text-[var(--color-chart-collections)]"><Money amount={collected} /> collected</span>.
            </>
          ) : (
            'No sales or collections yet today.'
          )}
        </p>
      )}
      {series.isPending ? (
        <Skeleton label="Loading daily sales and collections" />
      ) : series.isError ? (
        <ErrorState error={series.error} onRetry={() => void series.refetch()} />
      ) : points.length ? (
        <>
          <LineGapChart
            points={points.map((p) => ({ from: p.from, to: p.to, first: p.netSales ?? 0, second: p.netCollected ?? 0 }))}
            gapLabel="Sold, not yet collected"
            rangeLabel={`Sales and collections for the last ${days} days`}
          />
          <details>
            <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-brand underline underline-offset-4">View daily figures</summary>
            <DataTable
              caption="Sales and collections by day"
              rows={points}
              rowKey={(point) => point.from ?? ''}
              columns={[
                { key: 'day', header: 'Day', cell: (point) => (point.from ? formatDay(point.from) : '—') },
                { key: 'sales', header: 'Sales', align: 'right', cell: (point) => <Money amount={point.netSales ?? 0} /> },
                { key: 'collections', header: 'Collections', align: 'right', cell: (point) => <Money amount={point.netCollected ?? 0} /> },
              ]}
            />
          </details>
        </>
      ) : (
        <EmptyState title="No sales or collections yet">Daily figures will appear here as activity is recorded.</EmptyState>
      )}
    </ChartCard>
  );
}

function CollectedCard({ dashboard }: { dashboard: ReturnType<typeof useDashboard> }) {
  const today = manilaToday();
  const sold = dashboard.data?.today?.netSales ?? 0;
  const collected = dashboard.data?.today?.netCollected ?? 0;
  return (
    <ChartCard id="collected-today" title="Collected today" link={{ to: `/finance?from=${today}&to=${today}`, label: 'Open ledger' }}>
      {dashboard.isPending ? (
        <Skeleton label="Loading collections" />
      ) : dashboard.isError ? (
        <ErrorState error={dashboard.error} onRetry={() => void dashboard.refetch()} />
      ) : sold > 0 ? (
        <div className="flex items-center gap-5">
          <Ring part={collected} whole={sold} color="var(--color-chart-collections)" label={`Collected ${collected} of ${sold} sold today`}>
            <Money amount={collected} className="font-heading text-lg leading-tight font-bold" />
            <span className="text-xs text-muted">collected</span>
          </Ring>
          <p className="text-sm text-muted">
            of <Money amount={sold} className="font-semibold text-text" /> sold today. The rest is still to be collected.
          </p>
        </div>
      ) : collected < 0 ? (
        <div>
          <Money amount={unsigned(collected)} className="font-heading text-3xl font-bold text-brand" />
          <p className="mt-1 text-sm text-muted">refunded today. There are no sales today to compare it with.</p>
        </div>
      ) : collected > 0 ? (
        <div>
          <Money amount={collected} className="font-heading text-3xl font-bold text-[var(--color-chart-collections)]" />
          <p className="mt-1 text-sm text-muted">collected today. Net sales are not above zero, so there is nothing to compare it with.</p>
        </div>
      ) : (
        <EmptyState title="No sales yet today">Collections show here once a delivery is sold.</EmptyState>
      )}
    </ChartCard>
  );
}

function StatusCard() {
  const counts = useDeliverySummary({});
  return (
    <ChartCard id="delivery-status" title="Deliveries by status" link={{ to: '/deliveries', label: 'View all' }}>
      {counts.isPending ? (
        <Skeleton label="Loading delivery counts" />
      ) : counts.isError ? (
        <ErrorState error={counts.error} onRetry={() => void counts.refetch()} />
      ) : (counts.data.total ?? 0) > 0 ? (
        <Donut
          total={counts.data.total ?? 0}
          centreLabel="deliveries"
          slices={[
            { label: 'Done', value: counts.data.done ?? 0, color: 'var(--color-done-fg)', to: '/deliveries?status=DONE' },
            { label: 'On the road', value: counts.data.active ?? 0, color: 'var(--color-active-fg)', to: '/deliveries?status=ACTIVE' },
            { label: 'Cancelled', value: counts.data.cancelled ?? 0, color: 'var(--color-cancelled-fg)', to: '/deliveries?status=CANCELLED' },
            { label: 'Returned', value: counts.data.returned ?? 0, color: 'var(--color-returned-fg)', to: '/deliveries?status=RETURNED' },
          ]}
        />
      ) : (
        <EmptyState title="No deliveries yet">Record a delivery and its status shows here.</EmptyState>
      )}
    </ChartCard>
  );
}

/** The few product and branch pairs furthest below their reorder level. */
function lowBars(products: ProductStock[], branches: ReturnType<typeof useBranches>['data']): ReorderBar[] {
  return products
    .flatMap((product) =>
      (product.branches ?? [])
        .filter((branch) => branch.low && product.reorderLevel !== undefined)
        .map((branch) => ({
          key: `${product.productId}-${branch.branchId}`,
          name: product.productName ?? 'Product',
          place: branchName(branches, branch.branchId),
          quantity: branch.quantity ?? 0,
          reorderLevel: product.reorderLevel ?? 0,
          unit: product.unit ?? 'units',
        })),
    )
    .sort((a, b) => a.quantity / Math.max(1, a.reorderLevel) - b.quantity / Math.max(1, b.reorderLevel))
    .slice(0, 5);
}

function StockCard() {
  const lowStock = useStockSummary(true);
  const branches = useBranches();
  const pending = lowStock.isPending || branches.isPending;
  const failed = lowStock.isError || branches.isError;
  const bars = pending || failed ? [] : lowBars(lowStock.data ?? [], branches.data);
  return (
    <ChartCard id="low-stock" title="Stock to reorder" link={{ to: '/stock?low=1', label: 'View all' }}>
      {pending ? (
        <Skeleton label="Loading low stock" />
      ) : failed ? (
        <ErrorState error={lowStock.error ?? branches.error} onRetry={() => void (lowStock.refetch(), branches.refetch())} />
      ) : bars.length ? (
        <>
          <ReorderBars bars={bars} />
          <p className="mt-3 text-sm text-muted">The black tick is the reorder level.</p>
        </>
      ) : (
        <EmptyState title="Stock is fine">Products at or below their reorder level will appear here.</EmptyState>
      )}
    </ChartCard>
  );
}

function MonthCard({ dashboard }: { dashboard: ReturnType<typeof useDashboard> }) {
  const month = dashboard.data?.monthToDate;
  const period = month?.from && month.to ? formatDay(month.from) + ' – ' + formatDay(month.to) : undefined;
  const ledger = month?.from && month.to ? `/finance?from=${month.from}&to=${month.to}` : '/finance';
  return (
    <ChartCard id="month-to-date" title="Month to date" link={{ to: ledger, label: 'Open ledger' }}>
      {dashboard.isPending ? (
        <Skeleton label="Loading month to date" />
      ) : dashboard.isError || !month ? (
        <ErrorState error={dashboard.error} onRetry={() => void dashboard.refetch()} />
      ) : (
        <div className="grid items-center gap-5 tablet:grid-cols-[14rem_1fr]">
          <div>
            {period ? <p className="text-sm text-muted">{period}</p> : null}
            {/* Profit is a quiet line, not a headline, so the card stays about the shape of the month. */}
            <p className="mt-2 text-sm text-muted">
              Profit so far <Money amount={month.profit ?? 0} className={cn('font-semibold', Number(month.profit) < 0 ? 'text-brand' : 'text-text')} />
            </p>
            <p className="mt-1 text-sm text-muted">
              Cash movement <Money amount={month.cashMovement ?? 0} className="font-semibold text-text" />
            </p>
          </div>
          <ComparisonBars
            bars={[
              { label: 'Net sales', value: month.netSales ?? 0, color: 'var(--color-brand)' },
              { label: 'Collected', value: month.netCollected ?? 0, color: 'var(--color-chart-collections)' },
              { label: 'Stock purchases', value: month.stockPurchases ?? 0, color: 'var(--color-border-strong)' },
              { label: 'Other expenses', value: month.otherExpenses ?? 0, color: 'var(--color-border-strong)' },
            ]}
          />
        </div>
      )}
    </ChartCard>
  );
}

/** The dashboard. The owner also sees month-to-date cost figures; the assistant never receives them. */
export function DashboardPage() {
  const { can } = useSession();
  const owner = can('VIEW_COST_AND_PROFIT');
  const dashboard = useDashboard();
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Dashboard" description="How trading is going and what needs you today." />
      <div className="grid gap-5 desktop:grid-cols-[2fr_1fr]">
        <SalesCard dashboard={dashboard} />
        <AttentionList dashboard={dashboard} />
      </div>
      <div className="grid gap-5 tablet:grid-cols-2 desktop:grid-cols-3">
        <CollectedCard dashboard={dashboard} />
        <StatusCard />
        <StockCard />
      </div>
      {owner ? <MonthCard dashboard={dashboard} /> : null}
      <OnTheRoadList />
    </div>
  );
}
