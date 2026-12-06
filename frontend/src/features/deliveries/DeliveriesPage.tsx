/**
 * Deliveries list (ui-design.md §7.4): status tabs with counts, filters for branch, customer and dates, newest first,
 * paged. Every filter lives in the address, so a filtered list can be bookmarked, shared or reloaded.
 */
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Plus } from 'lucide-react';
import type { Delivery, DeliveryStatus } from '@/api/types';
import { PageHeader } from '@/components/layout/PageHeader';
import { buttonStyles } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { SelectField, TextField } from '@/components/ui/Field';
import { Money } from '@/components/ui/Money';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import { deliveryStatus, StatusBadge } from '@/components/ui/StatusBadge';
import { Tabs } from '@/components/ui/Tabs';
import { branchName, useBranches } from '@/features/catalog/queries';
import { formatDateTime } from '@/lib/dates';
import { useDeliveries, useDeliverySummary, type DeliveryFilters } from './queries';

const statusTabs: { id: 'ALL' | DeliveryStatus; label: string; count: keyof NonNullable<ReturnType<typeof useDeliverySummary>['data']> }[] = [
  { id: 'ALL', label: 'All', count: 'total' },
  { id: 'ACTIVE', label: 'On the road', count: 'active' },
  { id: 'DONE', label: 'Done', count: 'done' },
  { id: 'CANCELLED', label: 'Cancelled', count: 'cancelled' },
  { id: 'RETURNED', label: 'Returned', count: 'returned' },
];

export function DeliveriesPage() {
  const [params, setParams] = useSearchParams();
  const branches = useBranches();
  const status = (params.get('status') as DeliveryStatus | null) ?? undefined;
  const filters: Omit<DeliveryFilters, 'status'> = {
    branchId: Number(params.get('branchId')) || undefined,
    customer: params.get('customer') || undefined,
    from: params.get('from') || undefined,
    to: params.get('to') || undefined,
  };
  const page = Math.max(0, Number(params.get('page')) || 0);
  const list = useDeliveries({ ...filters, status }, page);
  const summary = useDeliverySummary(filters);

  // Customer search is typed freely; the address (and the request) follow after a short pause.
  const [customer, setCustomer] = useState(filters.customer ?? '');
  useEffect(() => {
    // Nothing typed since the address last changed (including on first load): leave the address, and its page, alone.
    if ((customer.trim() || undefined) === filters.customer) return;
    const timer = window.setTimeout(() => update({ customer: customer.trim() || undefined }), 300);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the typed text should restart the pause
  }, [customer]);

  function update(next: Record<string, string | number | undefined>) {
    setParams(
      (current) => {
        const merged = new URLSearchParams(current);
        for (const [k, v] of Object.entries(next)) {
          if (v === undefined || v === '') merged.delete(k);
          else merged.set(k, String(v));
        }
        // Any filter change starts again at the newest page.
        if (!('page' in next)) merged.delete('page');
        return merged;
      },
      { replace: true },
    );
  }

  const filtered = Boolean(filters.branchId || filters.customer || filters.from || filters.to || status);
  const clear = () => {
    setCustomer('');
    setParams({}, { replace: true });
  };

  const content = list.isPending ? (
    <Skeleton label="Loading deliveries" />
  ) : list.isError ? (
    <ErrorState error={list.error} onRetry={() => void list.refetch()} />
  ) : list.data.content?.length ? (
    <div className="flex flex-col gap-4" aria-busy={list.isFetching || undefined}>
      <DataTable
        caption="Deliveries, newest first"
        rows={list.data.content}
        rowKey={(d) => d.id ?? 0}
        cardTitle={(d) => (
          <span className="flex flex-wrap items-center justify-between gap-2">
            <CodeLink delivery={d} />
            <Status delivery={d} />
          </span>
        )}
        columns={[
          { key: 'code', header: 'Delivery', cell: (d) => <CodeLink delivery={d} /> },
          { key: 'customer', header: 'Customer', cell: (d) => d.customerName },
          { key: 'destination', header: 'Destination', cell: (d) => d.destination },
          { key: 'branch', header: 'From', cell: (d) => branchName(branches.data, d.fromBranchId) },
          { key: 'started', header: 'Started', cell: (d) => <span className="whitespace-nowrap">{d.startedAt ? formatDateTime(d.startedAt) : ''}</span> },
          { key: 'total', header: 'Total', align: 'right', cell: (d) => <Money amount={d.total ?? 0} /> },
          { key: 'status', header: 'Status', hideOnPhone: true, cell: (d) => <Status delivery={d} /> },
        ]}
      />
      <Pagination page={page} totalPages={list.data.page.totalPages} onPage={(p) => update({ page: p || undefined })} />
    </div>
  ) : filtered ? (
    <EmptyState
      title="Nothing matches these filters"
      action={
        <button type="button" onClick={clear} className={buttonStyles({ variant: 'secondary' })}>
          Clear filters
        </button>
      }
    />
  ) : (
    <EmptyState
      title="No deliveries yet"
      action={
        <Link to="/deliveries/new" className={buttonStyles()}>
          Create delivery
        </Link>
      }
    >
      Each delivery sells packages from one branch and records the payment.
    </EmptyState>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Deliveries"
        description="Newest first. Open one to mark it done, or (owner) to cancel, return or refund it."
        action={
          <Link to="/deliveries/new" className={buttonStyles()}>
            <Plus aria-hidden className="size-5" />
            Create delivery
          </Link>
        }
      />
      <section aria-label="Filters" className="grid gap-4 rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-[var(--shadow-card)] tablet:grid-cols-2 tablet:p-6 desktop:grid-cols-4">
        <SelectField
          label="Branch"
          value={String(filters.branchId ?? '')}
          onChange={(e) => update({ branchId: e.target.value || undefined })}
          options={[{ value: '', label: 'All branches' }, ...(branches.data ?? []).map((b) => ({ value: String(b.id), label: b.name ?? `Branch ${b.id}` }))]}
        />
        <TextField label="Customer" type="search" value={customer} onChange={(e) => setCustomer(e.target.value)} autoComplete="off" />
        <TextField label="Started from" type="date" value={filters.from ?? ''} max={filters.to} onChange={(e) => update({ from: e.target.value || undefined })} />
        <TextField label="Started to" type="date" value={filters.to ?? ''} min={filters.from} onChange={(e) => update({ to: e.target.value || undefined })} />
      </section>
      <section className="rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-[var(--shadow-card)] tablet:p-6">
        <Tabs
          label="Delivery status"
          selected={status ?? 'ALL'}
          onSelect={(id) => update({ status: id === 'ALL' ? undefined : id })}
          items={statusTabs.map((t) => ({ id: t.id, label: t.label, count: summary.data?.[t.count], panel: content }))}
        />
      </section>
    </div>
  );
}

function CodeLink({ delivery }: { delivery: Delivery }) {
  return (
    <Link to={`/deliveries/${delivery.id}`} className="font-semibold whitespace-nowrap text-brand underline">
      {delivery.code}
    </Link>
  );
}

function Status({ delivery }: { delivery: Delivery }) {
  const s = deliveryStatus[delivery.status ?? 'ACTIVE'];
  return <StatusBadge tone={s.tone}>{s.label}</StatusBadge>;
}
