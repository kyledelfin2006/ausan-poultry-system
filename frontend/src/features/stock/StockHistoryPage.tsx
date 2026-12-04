/**
 * Movement history for one product at one branch (the API needs both), newest first, 20 per page. Read-only: a
 * mistake is corrected by a new movement, so reversals and adjustments appear as their own rows.
 */
import { Link, useSearchParams } from 'react-router';
import { ArrowDownToLine, ArrowUpFromLine } from 'lucide-react';
import type { Movement, MovementType } from '@/api/types';
import { useSession } from '@/auth/session';
import type { Column } from '@/components/ui/DataTable';
import { PageHeader } from '@/components/layout/PageHeader';
import { buttonStyles } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { SelectField } from '@/components/ui/Field';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import { branchName, useBranches, useProducts } from '@/features/catalog/queries';
import { formatDateTime, formatDay } from '@/lib/dates';
import { formatUnitCost } from '@/lib/money';
import { formatDelta } from '@/lib/numbers';
import { movementTypes } from './movementTypes';
import { useMovements } from './queries';

export function StockHistoryPage() {
  const [params, setParams] = useSearchParams();
  const { can } = useSession();
  // Assistants never get a cost column, not even an empty one (ui-design.md §1). The API still returns the price on
  // their own purchases, so the column is left out by capability rather than by whether a value arrived.
  const showCost = can('VIEW_COST_AND_PROFIT');
  const products = useProducts();
  const branches = useBranches();

  // Default to the first product and branch so the page shows something useful straight away.
  const productId = Number(params.get('productId')) || products.data?.[0]?.id;
  const branchId = Number(params.get('branchId')) || branches.data?.find((b) => b.active !== false)?.id;
  const page = Math.max(0, Number(params.get('page')) || 0);
  const movements = useMovements(productId, branchId, page);
  const product = products.data?.find((p) => p.id === productId);

  const go = (next: { productId?: number; branchId?: number; page?: number }) =>
    setParams(
      {
        productId: String(next.productId ?? productId ?? ''),
        branchId: String(next.branchId ?? branchId ?? ''),
        // Changing the product or branch starts again at the newest page.
        ...(next.page ? { page: String(next.page) } : {}),
      },
      { replace: next.page === undefined },
    );

  const header = <PageHeader title="Stock history" description="Every movement for one product at one branch, newest first. Nothing here can be edited." />;
  if (products.isPending || branches.isPending)
    return (
      <div className="flex flex-col gap-6">
        {header}
        <Skeleton />
      </div>
    );
  if (products.isError || branches.isError)
    return (
      <div className="flex flex-col gap-6">
        {header}
        <ErrorState error={products.error ?? branches.error} onRetry={() => void (products.refetch(), branches.refetch())} />
      </div>
    );

  return (
    <div className="flex flex-col gap-6">
      {header}
      <section aria-labelledby="history-list" className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-[var(--shadow-card)] tablet:p-6">
        <h2 id="history-list" className="sr-only">
          Movements
        </h2>
        <div className="grid gap-4 tablet:grid-cols-2">
          <SelectField
            label="Product"
            value={String(productId ?? '')}
            onChange={(e) => go({ productId: Number(e.target.value) })}
            options={(products.data ?? []).map((p) => ({ value: String(p.id), label: `${p.name}${p.active === false ? ' (inactive)' : ''}` }))}
          />
          <SelectField
            label="Branch"
            value={String(branchId ?? '')}
            onChange={(e) => go({ branchId: Number(e.target.value) })}
            options={(branches.data ?? []).map((b) => ({ value: String(b.id), label: `${b.name}${b.active === false ? ' (inactive)' : ''}` }))}
          />
        </div>

        {movements.isPending ? (
          <Skeleton label="Loading movements" />
        ) : movements.isError ? (
          <ErrorState error={movements.error} onRetry={() => void movements.refetch()} />
        ) : movements.data.content?.length ? (
          <div aria-busy={movements.isFetching || undefined} className="flex flex-col gap-4">
            <DataTable
              caption={`Movements of ${product?.name ?? 'the product'} at ${branchName(branches.data, branchId)}`}
              rows={movements.data.content}
              rowKey={(m) => m.id ?? 0}
              cardTitle={(m) => <TypeLabel movement={m} withDate />}
              columns={[
                { key: 'date', header: 'Date', cell: (m) => <span className="whitespace-nowrap">{formatDay(m.occurredOn ?? '')}</span> },
                { key: 'type', header: 'Type', cell: (m) => <TypeLabel movement={m} /> },
                {
                  key: 'change',
                  header: `Change (${product?.unit ?? 'units'})`,
                  align: 'right',
                  cell: (m) => <span className="font-bold">{formatDelta(m.quantityDelta ?? 0)}</span>,
                },
                ...(showCost
                  ? [{ key: 'cost', header: 'Unit cost', align: 'right', cell: (m) => (m.unitCost != null ? formatUnitCost(m.unitCost) : <span className="text-muted">—</span>) } satisfies Column<Movement>]
                  : []),
                { key: 'details', header: 'Details', cell: (m) => <Details movement={m} /> },
                { key: 'recorded', header: 'Recorded', cell: (m) => <span className="text-muted">{m.createdAt ? formatDateTime(m.createdAt) : ''}</span> },
              ]}
            />
            <Pagination page={page} totalPages={movements.data.page.totalPages} onPage={(p) => go({ page: p })} />
          </div>
        ) : (
          <EmptyState
            title="No movements yet"
            action={
              <Link to="/stock/record" className={buttonStyles()}>
                Record a movement
              </Link>
            }
          >
            {product?.name ?? 'This product'} has never been bought, counted or delivered at {branchName(branches.data, branchId)}.
          </EmptyState>
        )}
      </section>
    </div>
  );
}

/** The type in words with an in/out arrow from the type itself, never from colour alone. */
function TypeLabel({ movement, withDate = false }: { movement: Movement; withDate?: boolean }) {
  const type = (movement.type ?? 'ADJUSTMENT') as MovementType;
  const into = (movement.quantityDelta ?? 0) > 0;
  const Icon = into ? ArrowDownToLine : ArrowUpFromLine;
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon aria-hidden className={into ? 'size-4 text-done-fg' : 'size-4 text-error-fg'} />
      {movementTypes[type].label}
      <span className="sr-only">{into ? ' (into stock)' : ' (out of stock)'}</span>
      {withDate ? <span className="font-normal text-muted"> · {formatDay(movement.occurredOn ?? '')}</span> : null}
    </span>
  );
}

/** The reason, the delivery it came from, and what it reverses. */
function Details({ movement }: { movement: Movement }) {
  const parts = [];
  if (movement.sourceType === 'DELIVERY' && movement.sourceId != null)
    parts.push(
      <Link key="source" to={`/deliveries/${movement.sourceId}`} className="font-semibold text-brand underline">
        Delivery #{movement.sourceId}
      </Link>,
    );
  if (movement.reversesId != null) parts.push(<span key="rev">Reverses movement #{movement.reversesId}</span>);
  if (movement.reason) parts.push(<span key="reason">{movement.reason}</span>);
  if (parts.length === 0) return <span className="text-muted">—</span>;
  return <span className="flex flex-col gap-0.5">{parts}</span>;
}
