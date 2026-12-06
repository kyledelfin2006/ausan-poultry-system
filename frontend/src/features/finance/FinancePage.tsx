/** Read-only finance ledger with date/type filters, server values, visible direction and row links. */
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowDownLeft, ArrowUpRight, Download, Plus } from 'lucide-react';
import type { FinanceEntry, FinanceEntryType, PaymentMethod } from '@/api/types';
import { useSession } from '@/auth/session';
import { ApiError, describeError } from '@/api/errors';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/Alert';
import { Button, buttonStyles } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { SelectField, TextField } from '@/components/ui/Field';
import { Money } from '@/components/ui/Money';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import { formatDay, manilaToday } from '@/lib/dates';
import { useCountdown } from '@/lib/useCountdown';
import { paymentLabel } from '@/lib/paymentMethods';
import { downloadFinanceCsv, useFinanceEntries, type FinanceFilters } from './queries';

const entryTypes: { value: FinanceEntryType; label: string }[] = [
  { value: 'SALE', label: 'Sale' },
  { value: 'COST_OF_GOODS', label: 'Cost of goods' },
  { value: 'PAYMENT_IN', label: 'Collection' },
  { value: 'REFUND', label: 'Refund' },
  { value: 'STOCK_PURCHASE', label: 'Stock purchase' },
  { value: 'EXPENSE', label: 'Expense' },
  { value: 'SALE_REVERSAL', label: 'Sale reversal' },
  { value: 'COGS_REVERSAL', label: 'Cost reversal' },
];

const assistantTypes: FinanceEntryType[] = ['SALE', 'SALE_REVERSAL', 'PAYMENT_IN', 'REFUND'];
const directions: Record<FinanceEntryType, 'in' | 'out' | 'none'> = {
  SALE: 'none',
  COST_OF_GOODS: 'none',
  PAYMENT_IN: 'in',
  REFUND: 'out',
  STOCK_PURCHASE: 'out',
  EXPENSE: 'out',
  SALE_REVERSAL: 'none',
  COGS_REVERSAL: 'none',
};

function isCalendarDay(value: string | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function daysInclusive(from: string, to: string) {
  const start = from.split('-').map(Number) as [number, number, number];
  const end = to.split('-').map(Number) as [number, number, number];
  return (Date.UTC(end[0], end[1] - 1, end[2]) - Date.UTC(start[0], start[1] - 1, start[2])) / 86_400_000 + 1;
}

function entryTypeLabel(type: FinanceEntryType | undefined) {
  return entryTypes.find((item) => item.value === type)?.label ?? 'Entry';
}

function Direction({ entry }: { entry: FinanceEntry }) {
  const direction = directions[entry.type ?? 'SALE'];
  return direction === 'in' ? (
    <span className="inline-flex items-center gap-1 whitespace-nowrap"><ArrowDownLeft aria-hidden className="size-4" />In</span>
  ) : direction === 'out' ? (
    <span className="inline-flex items-center gap-1 whitespace-nowrap"><ArrowUpRight aria-hidden className="size-4" />Out</span>
  ) : (
    <span>No cash</span>
  );
}

function EntryDescription({ entry }: { entry: FinanceEntry }) {
  const description = entry.description || '—';
  return entry.sourceType === 'DELIVERY' && entry.sourceId != null ? (
    <Link to={'/deliveries/' + entry.sourceId} className="text-brand underline underline-offset-4">
      {description}
    </Link>
  ) : (
    description
  );
}

function ReversalReference({ entry }: { entry: FinanceEntry }) {
  return entry.reversesId == null ? null : (
    <span className="block text-xs text-muted">
      Reverses entry #{entry.reversesId}
      {entry.sourceType === 'DELIVERY' && entry.sourceId != null ? (
        <> · <Link to={'/deliveries/' + entry.sourceId} className="text-brand underline underline-offset-4" aria-label={'Delivery details for reversed entry #' + entry.reversesId}>delivery details</Link></>
      ) : null}
    </span>
  );
}

/** The API enforces the 366-day rule too; validate it before requesting so a bad range never reaches the server. */
export function FinancePage() {
  const [params, setParams] = useSearchParams();
  const { can } = useSession();
  const owner = can('VIEW_COST_AND_PROFIT');
  const today = manilaToday();
  const monthStart = today.slice(0, 7) + '-01';
  const rawFrom = params.get('from');
  const rawTo = params.get('to');
  const from = isCalendarDay(rawFrom) ? rawFrom : monthStart;
  const to = isCalendarDay(rawTo) ? rawTo : today;
  const allowedTypes = owner ? entryTypes.map((item) => item.value) : assistantTypes;
  const rawType = params.get('type');
  const type = allowedTypes.find((value) => value === rawType);
  const page = Math.max(0, Number(params.get('page')) || 0);
  const rangeError = from > to ? 'The start date must be before or the same as the end date.' : daysInclusive(from, to) > 366 ? 'Choose a period of 366 days or fewer.' : undefined;
  const filters: FinanceFilters = { from, to, ...(type ? { type } : {}) };
  const entries = useFinanceEntries(filters, page, !rangeError);
  const { remaining, start } = useCountdown();
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<unknown>();

  useEffect(() => {
    if (rawFrom === from && rawTo === to && (!rawType || type)) return;
    const next = new URLSearchParams(params);
    next.set('from', from);
    next.set('to', to);
    if (type) next.set('type', type);
    else next.delete('type');
    setParams(next, { replace: true });
  }, [from, params, rawFrom, rawTo, rawType, setParams, to, type]);

  function update(nextValues: Record<string, string | number | undefined>) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(nextValues)) {
      if (value === undefined || value === '') next.delete(key);
      else next.set(key, String(value));
    }
    next.delete('page');
    setParams(next, { replace: true });
  }

  function clearFilters() {
    setParams({ from: monthStart, to: today }, { replace: true });
  }

  async function downloadCsv() {
    setDownloading(true);
    setDownloadError(undefined);
    try {
      await downloadFinanceCsv(filters);
    } catch (error) {
      setDownloadError(error);
      if (error instanceof ApiError && error.status === 429 && error.retryAfterSeconds) start(error.retryAfterSeconds);
    } finally {
      setDownloading(false);
    }
  }

  const header = (
    <PageHeader
      title="Finance"
      description="An append-only ledger. Amounts are positive; the entry type shows what money did."
      action={
        <Link to="/finance/expense" className={buttonStyles()}>
          <Plus aria-hidden className="size-5" />
          Record expense
        </Link>
      }
    />
  );

  if (rangeError) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <section aria-label="Ledger filters" className="grid gap-4 rounded-[var(--radius-card)] border border-border bg-surface p-4 tablet:grid-cols-2 tablet:p-6">
          <TextField label="From" type="date" value={from} max={to} onChange={(event) => update({ from: event.target.value })} />
          <TextField label="To" type="date" value={to} min={from} onChange={(event) => update({ to: event.target.value })} />
        </section>
        <Alert tone="error">{rangeError}</Alert>
      </div>
    );
  }

  const columns = [
    { key: 'type', header: 'Entry', cell: (entry: FinanceEntry) => <><span>{entryTypeLabel(entry.type)}</span><ReversalReference entry={entry} /></> },
    { key: 'date', header: 'Date', cell: (entry: FinanceEntry) => entry.occurredOn ? formatDay(entry.occurredOn) : '—' },
    { key: 'description', header: 'Description', cell: (entry: FinanceEntry) => <EntryDescription entry={entry} /> },
    { key: 'method', header: 'Paid by', cell: (entry: FinanceEntry) => paymentLabel(entry.method as PaymentMethod | undefined) },
    { key: 'direction', header: 'Cash direction', cell: (entry: FinanceEntry) => <Direction entry={entry} /> },
    { key: 'amount', header: 'Amount', align: 'right' as const, cell: (entry: FinanceEntry) => <Money amount={entry.amount ?? 0} /> },
  ];

  return (
    <div className="flex flex-col gap-6">
      {header}
      <section aria-label="Ledger filters" className="grid gap-4 rounded-[var(--radius-card)] border border-border bg-surface p-4 tablet:grid-cols-2 tablet:p-6 desktop:grid-cols-4">
        <TextField label="From" type="date" value={from} max={to} onChange={(event) => update({ from: event.target.value })} />
        <TextField label="To" type="date" value={to} min={from} onChange={(event) => update({ to: event.target.value })} />
        <SelectField
          label="Entry type"
          value={type ?? ''}
          options={[{ value: '', label: 'All entries' }, ...entryTypes.filter((item) => allowedTypes.includes(item.value))]}
          onChange={(event) => update({ type: event.target.value || undefined })}
        />
        <div className="flex flex-wrap items-end gap-3">
          <Button variant="secondary" icon={<Download className="size-4" />} disabled={remaining > 0 || downloading} busy={downloading} onClick={() => void downloadCsv()}>
            {remaining > 0 ? 'Try again in ' + remaining + 's' : 'Download CSV'}
          </Button>
          <Button variant="ghost" size="sm" onClick={clearFilters}>Clear filters</Button>
        </div>
      </section>

      {downloadError ? (
        <Alert tone="error">
          {downloadError instanceof ApiError && downloadError.isNetwork
            ? 'The connection stopped during the streamed download; the file may be incomplete. Try again.'
            : describeError(downloadError)}
          {downloadError instanceof ApiError && downloadError.requestId && downloadError.status >= 500 ? ' Reference: ' + downloadError.requestId : ''}
        </Alert>
      ) : null}

      <section aria-label="Ledger entries" className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-[var(--shadow-card)] tablet:p-6">
        {entries.isPending ? <Skeleton label="Loading ledger entries" /> : entries.isError ? <ErrorState error={entries.error} onRetry={() => void entries.refetch()} /> : entries.data.content?.length ? (
          <>
            <p className="text-sm text-muted">{formatDay(from)} – {formatDay(to)} · newest first</p>
            <DataTable
              caption="Finance entries, newest first"
              rows={entries.data.content}
              rowKey={(entry) => entry.id ?? 0}
              columns={columns}
            />
            <Pagination page={page} totalPages={entries.data.page.totalPages} onPage={(nextPage) => update({ page: nextPage || undefined })} />
          </>
        ) : (
          <EmptyState title="No entries in this period" action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}>
            When sales, collections, purchases or expenses are recorded, they appear here.
          </EmptyState>
        )}
      </section>
      <span className="sr-only" aria-live="polite">
        {entries.isFetching && !entries.isPending ? 'Refreshing ledger entries' : ''}
      </span>
    </div>
  );
}
