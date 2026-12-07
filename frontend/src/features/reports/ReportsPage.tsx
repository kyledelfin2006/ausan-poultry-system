/**
 * Reports read like a statement: the period, the headline amounts, then one view at a time (sales and cash, profit,
 * stock value). Dates, view and grouping live in the address; every amount is the server's own.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import type { InventoryLine, InventoryValue, PaymentMethod, ReportGranularity, ReportSummary } from '@/api/types';
import { useSession } from '@/auth/session';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/Alert';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { TextField } from '@/components/ui/Field';
import { Money } from '@/components/ui/Money';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { branchName, useBranches } from '@/features/catalog/queries';
import { LineGapChart } from '@/features/dashboard/charts/LineGapChart';
import { cn } from '@/lib/cn';
import { formatDay, formatMonth, manilaToday } from '@/lib/dates';
import { formatMoney, formatUnitCost } from '@/lib/money';
import { formatQuantity } from '@/lib/numbers';
import { paymentLabel } from '@/lib/paymentMethods';
import { defaultGranularity, isCalendarDay, presetForRange, rangeForPreset, reportRangeError, type ReportPeriod } from './period';
import {
  downloadReportCsv,
  useInventoryValue,
  useProfitReport,
  useProfitSeries,
  useReportSeries,
  useReportSummary,
  type ReportCsv,
} from './queries';
import { ReportCsvButton } from './ReportCsvButton';

const presets = [
  { value: 'this-month', label: 'This month' },
  { value: 'last-month', label: 'Last month' },
  { value: 'this-year', label: 'This year' },
] as const;
const groupings = [
  { value: 'DAY', label: 'By day' },
  { value: 'MONTH', label: 'By month' },
] as const;
const views = ['sales', 'profit', 'stock'] as const;
const panelCard = 'flex flex-col gap-5 rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-[var(--shadow-card)] tablet:p-6';

/** Download state shared by every export button, because the server runs only three at once. */
interface Exports {
  full: boolean;
  onBusyChange: (delta: 1 | -1) => void;
}

/** What a period-based view needs from the page. */
interface PanelProps {
  period: ReportPeriod;
  granularity: ReportGranularity;
  onGranularity: (value: ReportGranularity) => void;
  exports: Exports;
}

/** The report screen; assistants get sales and collections only. */
export function ReportsPage() {
  const [params, setParams] = useSearchParams();
  const { can } = useSession();
  const owner = can('VIEW_COST_AND_PROFIT');
  const today = manilaToday();
  const rawFrom = params.get('from');
  const rawTo = params.get('to');
  const from = isCalendarDay(rawFrom) ? rawFrom : rangeForPreset('this-month', today).from;
  const to = isCalendarDay(rawTo) ? rawTo : today;
  const period: ReportPeriod = { from, to };
  const rawGranularity = params.get('granularity');
  // Only an explicit choice is kept in the address, so a long period can default to months.
  const granularity: ReportGranularity = rawGranularity === 'DAY' || rawGranularity === 'MONTH' ? rawGranularity : defaultGranularity(from, to);
  const view = views.find((v) => v === params.get('view')) ?? 'sales';
  const rangeError = reportRangeError(from, to);
  const [activeDownloads, setActiveDownloads] = useState(0);
  const exports: Exports = {
    full: activeDownloads >= 3,
    onBusyChange: (delta) => setActiveDownloads((count) => Math.max(0, count + delta)),
  };

  useEffect(() => {
    if (rawFrom === from && rawTo === to) return;
    // Writing the dates into the address makes a copied link open the same period.
    const next = new URLSearchParams(params);
    next.set('from', from);
    next.set('to', to);
    setParams(next, { replace: true });
  }, [from, params, rawFrom, rawTo, setParams, to]);

  function updateSearch(values: Record<string, string | undefined>) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace: true });
  }

  const panel: PanelProps = { period, granularity, exports, onGranularity: (value) => updateSearch({ granularity: value }) };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Reports" description={rangeError ? 'Choose a period to report on.' : periodText(period)} />

      <div role="group" aria-label="Reporting period" className="flex flex-col gap-3 desktop:flex-row desktop:items-end desktop:justify-between">
        <Segmented
          label="Quick periods"
          options={presets}
          value={presetForRange(period, today)}
          // A new preset drops the grouping so it fits the new length.
          onChange={(value) => updateSearch({ ...rangeForPreset(value, today), granularity: undefined })}
        />
        <div className="grid grid-cols-2 gap-3">
          <TextField label="From" type="date" value={from} onChange={(event) => event.target.value && updateSearch({ from: event.target.value })} />
          <TextField label="To" type="date" value={to} onChange={(event) => event.target.value && updateSearch({ to: event.target.value })} />
        </div>
      </div>

      {rangeError ? (
        <Alert tone="error">{rangeError}</Alert>
      ) : (
        <>
          <Headlines period={period} owner={owner} />
          {owner ? (
            <Tabs
              label="Report"
              selected={view}
              onSelect={(id) => updateSearch({ view: id })}
              items={[
                { id: 'sales', label: 'Sales and cash', panel: <SalesPanel {...panel} owner /> },
                { id: 'profit', label: 'Profit', panel: <ProfitPanel {...panel} /> },
                { id: 'stock', label: 'Stock value', panel: <StockPanel exports={exports} /> },
              ]}
            />
          ) : (
            <SalesPanel {...panel} owner={false} />
          )}
        </>
      )}
    </div>
  );
}

/** The period in words, for example "Dec 1, 2026 to Dec 7, 2026". */
function periodText({ from, to }: ReportPeriod) {
  return from === to ? formatDay(from) : `${formatDay(from)} to ${formatDay(to)}`;
}

/** A row of mutually exclusive choices. */
function Segmented<T extends string>({ label, options, value, onChange }: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: string;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex w-full overflow-hidden rounded-[var(--radius-control)] border border-border-strong tablet:w-auto tablet:self-start desktop:self-auto">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            'min-h-11 flex-1 px-3 text-sm font-semibold whitespace-nowrap tablet:flex-none tablet:px-4',
            value === option.value ? 'bg-brand text-on-brand' : 'bg-surface text-text hover:bg-bg',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** The period's amounts side by side, each kept separate and explained in one line. */
function Headlines({ period, owner }: { period: ReportPeriod; owner: boolean }) {
  const summary = useReportSummary(period);
  const profit = useProfitReport(period, owner);
  const data = summary.data;
  return (
    <section aria-label="Period summary">
      {summary.isPending ? (
        <Skeleton label="Loading period summary" />
      ) : summary.isError ? (
        <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />
      ) : data ? (
        // The one-pixel gap over a border colour draws the dividers at every column count.
        <dl className={cn('grid gap-px overflow-hidden rounded-[var(--radius-card)] border border-border bg-border tablet:grid-cols-2', owner && 'desktop:grid-cols-4')}>
          <Headline title="Sales" amount={data.sales?.net} explanation="After cancellations and returns." details={nonZero([['Cancelled', data.sales?.cancelled]])} />
          <Headline
            title="Collected"
            amount={data.collections?.netCollected}
            explanation="Payments less refunds."
            details={nonZero([['Refunded', data.collections?.refunds], ['Still held', data.collections?.retainedOnCancelledDeliveries]])}
          />
          {owner ? (
            <>
              <Headline title="Cash movement" amount={data.cashMovement?.total} explanation="Collected less purchases and expenses." details={cashDetails(data)} />
              <Headline
                title="Profit"
                amount={profit.data?.profit}
                explanation={profit.isError ? 'Profit could not be loaded.' : 'Sales less cost of goods and expenses.'}
              />
            </>
          ) : null}
        </dl>
      ) : null}
    </section>
  );
}

/** One headline amount with its explanation and any non-zero parts. */
function Headline({ title, amount, explanation, details }: { title: string; amount: number | undefined; explanation: string; details?: string[] }) {
  return (
    <div className="flex flex-col gap-1 bg-surface p-4">
      <dt className="font-semibold">{title}</dt>
      <dd className="font-heading text-2xl font-bold tabular">{amount == null ? '—' : <Money amount={amount} />}</dd>
      <dd className="text-sm text-muted">{explanation}</dd>
      {details?.map((detail) => (
        <dd key={detail} className="text-sm tabular">{detail}</dd>
      ))}
    </div>
  );
}

/** Labels only the amounts that are not zero, so quiet periods stay quiet. */
function nonZero(parts: [string, number | undefined][]): string[] {
  return parts.filter(([, amount]) => amount).map(([label, amount]) => `${label} ${formatMoney(amount ?? 0)}`);
}

/** Cash movement's parts: payment methods used, then money that went out. */
function cashDetails(summary: ReportSummary) {
  const methods = Object.entries(summary.cashMovement?.byMethod ?? {}).map(
    ([method, amount]): [string, number] => [paymentLabel(method as PaymentMethod), amount],
  );
  return nonZero([...methods, ['Stock purchases', summary.stockPurchases], ['Other expenses', summary.otherExpenses]]);
}

/** A view's heading with its grouping choice and exports. */
function PanelHeading({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id={id} className="text-xl">{title}</h2>
      <div className="flex flex-wrap items-start gap-3">{children}</div>
    </div>
  );
}

/** One export button. */
function Csv({ label, report, period, granularity, exports }: {
  label: string;
  report: ReportCsv;
  period?: ReportPeriod;
  granularity?: ReportGranularity;
  exports: Exports;
}) {
  return <ReportCsvButton label={label} disabled={exports.full} onDownload={() => downloadReportCsv(report, period, granularity)} onBusyChange={exports.onBusyChange} />;
}

/** Sales against collections over the period, with the owner's cash columns in the table. */
function SalesPanel({ period, granularity, onGranularity, exports, owner }: PanelProps & { owner: boolean }) {
  const series = useReportSeries(period, granularity);
  const unit = granularity === 'DAY' ? 'day' : 'month';
  return (
    <section aria-labelledby="sales-trend-heading" className={panelCard}>
      <PanelHeading id="sales-trend-heading" title={`Sales and collections by ${unit}`}>
        <Segmented label="Group figures" options={groupings} value={granularity} onChange={onGranularity} />
        <Csv label="Download summary CSV" report="summary" period={period} exports={exports} />
        <Csv label={`Download ${granularity === 'DAY' ? 'daily' : 'monthly'} CSV`} report="series" period={period} granularity={granularity} exports={exports} />
      </PanelHeading>
      {series.isPending ? (
        <Skeleton label="Loading sales and collections" />
      ) : series.isError ? (
        <ErrorState error={series.error} onRetry={() => void series.refetch()} />
      ) : (
        <Trend
          points={series.data?.points ?? []}
          totals={series.data?.totals}
          columns={[
            ['netSales', 'Net sales'],
            ['netCollected', 'Net collected'],
            ...(owner
              ? ([['cashMovement', 'Cash movement'], ['stockPurchases', 'Stock purchases'], ['otherExpenses', 'Other expenses']] as const)
              : []),
          ]}
          plot={['netSales', 'netCollected']}
          labels={['Net sales', 'Net collected']}
          gapLabel="Sold, not yet collected"
          granularity={granularity}
          caption={`Sales and collections by ${unit}`}
        />
      )}
    </section>
  );
}

/** The profit calculation as a ledger, then profit against sales over the period. */
function ProfitPanel({ period, granularity, onGranularity, exports }: PanelProps) {
  const report = useProfitReport(period);
  const series = useProfitSeries(period, granularity);
  const unit = granularity === 'DAY' ? 'day' : 'month';
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="profit-report-heading" className={panelCard}>
        <PanelHeading id="profit-report-heading" title="How profit is worked out">
          <Csv label="Download profit CSV" report="profit" period={period} exports={exports} />
        </PanelHeading>
        {report.isPending ? (
          <Skeleton label="Loading profit" />
        ) : report.isError ? (
          <ErrorState error={report.error} onRetry={() => void report.refetch()} />
        ) : report.data ? (
          <>
            <dl className="max-w-xl tabular">
              <LedgerLine label="Net sales" amount={report.data.netSales} />
              <LedgerLine label="Less cost of goods" amount={report.data.costOfGoods?.net} indent />
              <LedgerLine label="Gross profit" amount={report.data.grossProfit} className="border-t border-border-strong font-semibold" />
              <LedgerLine label="Less other expenses" amount={report.data.otherExpenses} indent />
              <LedgerLine label="Profit" amount={report.data.profit} className="border-t-4 border-double border-text font-heading text-xl font-bold" />
            </dl>
            <p className="max-w-prose text-sm text-muted">Buying stock lowers cash when you pay. It lowers profit only when the stock is delivered.</p>
          </>
        ) : null}
      </section>

      <section aria-labelledby="profit-trend-heading" className={panelCard}>
        <PanelHeading id="profit-trend-heading" title={`Profit by ${unit}`}>
          <Segmented label="Group figures" options={groupings} value={granularity} onChange={onGranularity} />
          <Csv label={`Download profit by ${unit} CSV`} report="profit-series" period={period} granularity={granularity} exports={exports} />
        </PanelHeading>
        {series.isPending ? (
          <Skeleton label="Loading profit trend" />
        ) : series.isError ? (
          <ErrorState error={series.error} onRetry={() => void series.refetch()} />
        ) : (
          <Trend
            points={series.data?.points ?? []}
            totals={series.data?.totals}
            columns={[
              ['netSales', 'Net sales'],
              ['costOfGoods', 'Cost of goods'],
              ['otherExpenses', 'Other expenses'],
              ['profit', 'Profit'],
            ]}
            plot={['netSales', 'profit']}
            labels={['Net sales', 'Profit']}
            granularity={granularity}
            caption={`Profit by ${unit}`}
          />
        )}
      </section>
    </div>
  );
}

/** One line of the profit calculation. */
function LedgerLine({ label, amount, indent = false, className }: { label: string; amount: number | undefined; indent?: boolean; className?: string }) {
  return (
    <div className={cn('flex items-baseline justify-between gap-4 py-2', className)}>
      <dt className={cn(indent && 'pl-4 text-muted')}>{label}</dt>
      <dd className="text-right">{amount == null ? '—' : <Money amount={amount} />}</dd>
    </div>
  );
}

/** A chart with its figures folded underneath; empty periods are left out of the table but not the chart. */
function Trend<K extends string>({ points, totals, columns, plot, labels, gapLabel, granularity, caption }: {
  points: ({ from?: string; to?: string } & Partial<Record<K, number>>)[];
  totals: Partial<Record<K, number>> | undefined;
  columns: (readonly [K, string])[];
  plot: [NoInfer<K>, NoInfer<K>];
  labels: [string, string];
  gapLabel?: string;
  granularity: ReportGranularity;
  caption: string;
}) {
  const unit = granularity === 'DAY' ? 'day' : 'month';
  const active = points.filter((point) => columns.some(([key]) => (point[key] ?? 0) !== 0));
  if (active.length === 0) return <EmptyState title="Nothing recorded in this period">Choose other dates to see figures.</EmptyState>;
  const hidden = points.length - active.length;
  interface Row {
    key: string;
    label: string;
    values: Partial<Record<K, number>>;
    total?: boolean;
  }
  const rows: Row[] = active.map((point) => ({
    key: point.from ?? '',
    label: !point.from ? '—' : granularity === 'MONTH' ? formatMonth(point.from) : formatDay(point.from),
    values: point,
  }));
  if (totals) rows.push({ key: 'TOTAL', label: 'Total', values: totals, total: true });
  const tableColumns: Column<Row>[] = [
    { key: 'period', header: granularity === 'DAY' ? 'Day' : 'Month', cell: (row) => row.label },
    ...columns.map(([key, header]): Column<Row> => ({
      key,
      header,
      align: 'right',
      cell: (row) => <Money amount={row.values[key] ?? 0} className={row.total ? 'font-bold' : undefined} />,
    })),
  ];
  return (
    <div className="flex flex-col gap-3">
      <LineGapChart
        points={points.map((point) => ({ from: point.from, to: point.to, first: point[plot[0]] ?? 0, second: point[plot[1]] ?? 0 }))}
        firstLabel={labels[0]}
        secondLabel={labels[1]}
        gapLabel={gapLabel}
        unit={unit}
        title={`${labels[0]} and ${labels[1].toLowerCase()}`}
        rangeLabel={caption}
      />
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-brand underline underline-offset-4">
          View {granularity === 'DAY' ? 'daily' : 'monthly'} figures
        </summary>
        {hidden ? (
          <p className="mb-2 text-sm text-muted">
            {hidden === 1 ? `1 ${unit} with nothing recorded is` : `${hidden} ${unit}s with nothing recorded are`} left out. The CSV has every {unit}.
          </p>
        ) : null}
        <DataTable caption={caption} rows={rows} rowKey={(row) => row.key} columns={tableColumns} />
      </details>
    </div>
  );
}

/** One product's row across branches, or the branch totals row. */
interface StockRow {
  key: string;
  name: string;
  lines: Map<number, InventoryLine>;
  total?: boolean;
}

/** Turns the per-branch lists into one row per product so branches compare side by side. */
function stockRows(data: InventoryValue): StockRow[] {
  const rows = new Map<number, StockRow>();
  for (const branch of data.branches ?? []) {
    for (const line of branch.lines ?? []) {
      const id = line.productId ?? 0;
      const row = rows.get(id) ?? { key: String(id), name: line.productName ?? 'Product', lines: new Map<number, InventoryLine>() };
      row.lines.set(branch.branchId ?? 0, line);
      rows.set(id, row);
    }
  }
  return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** What the stock is worth now, product by product for each branch; the chosen period does not apply. */
function StockPanel({ exports }: { exports: Exports }) {
  const inventory = useInventoryValue();
  const branches = useBranches();
  const data = inventory.data;
  const rows = data ? stockRows(data) : [];
  const columns: Column<StockRow>[] = [
    { key: 'product', header: 'Product', cell: (row) => row.name },
    ...(data?.branches ?? []).map((branch): Column<StockRow> => ({
      key: `branch-${branch.branchId}`,
      header: branchName(branches.data, branch.branchId),
      align: 'right',
      cell: (row) => {
        if (row.total) return <Money amount={branch.total ?? 0} className="font-bold" />;
        const line = row.lines.get(branch.branchId ?? 0);
        if (!line) return <span className="text-muted">None</span>;
        return (
          <>
            <Money amount={line.value ?? 0} />
            <span className="block text-muted">
              {`${formatQuantity(line.quantity ?? 0)} ${line.unit ?? ''}`.trim()} at {formatUnitCost(line.averageCost ?? 0)}
            </span>
          </>
        );
      },
    })),
  ];
  return (
    <section aria-labelledby="inventory-value-heading" className={panelCard}>
      <PanelHeading id="inventory-value-heading" title="Stock value as of today">
        <Csv label="Download stock value CSV" report="inventory-value" exports={exports} />
      </PanelHeading>
      <p className="max-w-prose text-sm text-muted">Quantity on hand at each branch&apos;s average cost. The dates above do not change it.</p>
      {inventory.isPending ? (
        <Skeleton label="Loading stock value" />
      ) : inventory.isError ? (
        <ErrorState error={inventory.error} onRetry={() => void inventory.refetch()} />
      ) : data && rows.length ? (
        <>
          <p className="flex flex-wrap items-baseline justify-between gap-2 border-y border-border py-3">
            <span className="font-semibold">Both branches</span>
            <Money amount={data.grandTotal ?? 0} className="font-heading text-2xl font-bold" />
          </p>
          <DataTable
            caption="Stock value by product and branch"
            rows={[...rows, { key: 'TOTAL', name: 'Total', lines: new Map<number, InventoryLine>(), total: true }]}
            rowKey={(row) => row.key}
            columns={columns}
          />
        </>
      ) : (
        <EmptyState title="No stock on hand">Record a purchase to give your stock a value.</EmptyState>
      )}
    </section>
  );
}
