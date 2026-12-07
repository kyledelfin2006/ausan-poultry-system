/**
 * Stock overview (ui-design.md §7.5): every product with its quantity at each branch, the total, the reorder level and
 * a low flag. Owners also see the average cost per branch; assistants never see a cost column at all. Users who may
 * set reorder levels edit them in the "Reorder at" column.
 */
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { History, Pencil, Plus } from 'lucide-react';
import type { ProductStock } from '@/api/types';
import { useSession } from '@/auth/session';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/Alert';
import { buttonStyles } from '@/components/ui/Button';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { CheckboxField } from '@/components/ui/Field';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useBranches } from '@/features/catalog/queries';
import { formatUnitCost } from '@/lib/money';
import { formatQuantity } from '@/lib/numbers';
import { useStockSummary } from './queries';
import { ReorderLevelDialog } from './ReorderLevelDialog';

export function StockOverviewPage() {
  const [params, setParams] = useSearchParams();
  const lowOnly = params.get('low') === '1';
  const { can } = useSession();
  const showCost = can('VIEW_COST_AND_PROFIT');
  const summary = useStockSummary(lowOnly);
  const branches = useBranches();
  const canSetLevels = can('SET_REORDER_LEVELS');
  const [editing, setEditing] = useState<ProductStock | null>(null);

  const setLowOnly = (value: boolean) => setParams(value ? { low: '1' } : {}, { replace: true });

  // Columns follow the active branches; a product's branch entry may be missing if it never held stock there.
  const activeBranches = (branches.data ?? []).filter((b) => b.active !== false);
  const branchColumns: Column<ProductStock>[] = activeBranches.map((b) => ({
    key: `branch-${b.id}`,
    header: b.name ?? `Branch ${b.id}`,
    align: 'right',
    cell: (p) => {
      const entry = p.branches?.find((x) => x.branchId === b.id);
      const quantity = entry?.quantity ?? 0;
      return (
        <span className="inline-flex flex-col items-end">
          <span className={entry?.low ? 'font-bold text-low-fg' : 'font-semibold'}>
            {formatQuantity(quantity)}
            {entry?.low ? <span className="sr-only"> (low)</span> : null}
          </span>
          {showCost && entry?.averageCost != null ? (
            <span className="text-xs whitespace-nowrap text-muted">avg {formatUnitCost(entry.averageCost)}</span>
          ) : null}
        </span>
      );
    },
  }));

  const columns: Column<ProductStock>[] = [
    {
      key: 'product',
      header: 'Product',
      cell: (p) => (
        <span>
          {p.productName} <span className="font-normal text-muted">({p.unit})</span>
        </span>
      ),
    },
    ...branchColumns,
    { key: 'total', header: 'Total', align: 'right', cell: (p) => <span className="font-bold">{formatQuantity(p.totalQuantity ?? 0)}</span> },
    {
      key: 'level',
      header: 'Reorder at',
      align: 'right',
      cell: (p) => {
        const level = p.reorderLevel != null ? formatQuantity(p.reorderLevel) : <span className="text-muted">Not set</span>;
        return canSetLevels ? (
          <button
            type="button"
            onClick={() => setEditing(p)}
            className="-my-2 inline-flex min-h-11 min-w-11 items-center justify-end gap-1.5 font-semibold underline decoration-dotted underline-offset-4"
            aria-label={`Reorder level for ${p.productName}: ${p.reorderLevel ?? 'not set'}. Change`}
          >
            {level}
            <Pencil aria-hidden className="size-4 text-muted" />
          </button>
        ) : (
          level
        );
      },
    },
    { key: 'status', header: 'Status', cell: (p) => (p.low ? <StatusBadge tone="low">Low</StatusBadge> : <StatusBadge tone="done">In stock</StatusBadge>) },
    {
      key: 'history',
      header: 'History',
      cell: (p) => (
        <Link
          to={`/stock/history?productId=${p.productId}&branchId=${activeBranches[0]?.id ?? ''}`}
          className="font-semibold text-brand underline"
          aria-label={`Movement history for ${p.productName}`}
        >
          View
        </Link>
      ),
    },
  ];

  const lowCount = lowOnly ? undefined : summary.data?.filter((p) => p.low).length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Stock"
        description="Quantities at each branch. Low means a branch holds no more than the reorder level."
        action={
          <Link to="/stock/record" className={buttonStyles()}>
            <Plus aria-hidden className="size-5" />
            Record movement
          </Link>
        }
      />

      {lowCount ? (
        <Alert
          tone="warning"
          title={`${lowCount} ${lowCount === 1 ? 'product is' : 'products are'} low on stock.`}
          action={
            <button type="button" onClick={() => setLowOnly(true)} className="min-h-11 font-semibold underline">
              Show only these
            </button>
          }
        >
          Buy more before the next deliveries need it.
        </Alert>
      ) : null}

      <section aria-labelledby="stock-list" className="rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-[var(--shadow-card)] tablet:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 id="stock-list" className="text-xl">
            {lowOnly ? 'Low stock' : 'All products'}
          </h2>
          <div className="flex flex-wrap items-center gap-4">
            <CheckboxField label="Low stock only" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} />
            <Link to="/stock/history" className={buttonStyles({ variant: 'secondary', size: 'sm' })}>
              <History aria-hidden className="size-4" />
              Movement history
            </Link>
            {/* Phones have no header action: the record button lives here too. */}
            <Link to="/stock/record" className={buttonStyles({ size: 'sm', className: 'tablet:hidden' })}>
              <Plus aria-hidden className="size-4" />
              Record
            </Link>
          </div>
        </div>

        {summary.isPending || branches.isPending ? (
          <Skeleton label="Loading stock" />
        ) : summary.isError || branches.isError ? (
          // Without the branches the per-branch columns would silently vanish; say so and offer a retry instead.
          <ErrorState
            error={summary.error ?? branches.error}
            onRetry={() => {
              if (summary.isError) void summary.refetch();
              if (branches.isError) void branches.refetch();
            }}
          />
        ) : summary.data.length === 0 ? (
          lowOnly ? (
            <EmptyState
              title="Nothing is low on stock"
              action={
                <button type="button" onClick={() => setLowOnly(false)} className={buttonStyles({ variant: 'secondary' })}>
                  Show all products
                </button>
              }
            >
              Every branch holds more than each product's reorder level.
            </EmptyState>
          ) : (
            <EmptyState
              title="No products yet"
              action={
                <Link to="/stock/record?type=OPENING" className={buttonStyles()}>
                  Record opening stock
                </Link>
              }
            >
              Products are set up in the catalog; stock appears here once it is recorded.
            </EmptyState>
          )
        ) : (
          <DataTable
            caption={lowOnly ? 'Products low on stock' : 'Stock by product and branch'}
            rows={summary.data}
            rowKey={(p) => p.productId ?? p.productName ?? ''}
            columns={columns}
          />
        )}
      </section>
      {editing ? <ReorderLevelDialog product={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}
