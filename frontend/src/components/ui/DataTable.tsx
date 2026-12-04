/**
 * A data table per ui-components.md §3: a real table with a caption and column headers from tablet width up, and a
 * card per row on phones. Only one of the two is displayed at a time (CSS), so screen readers meet it once.
 */
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  align?: 'left' | 'right';
  /** Leaves the column out of the phone card (for example a link that the card title already is). */
  hideOnPhone?: boolean;
}

export interface DataTableProps<T> {
  caption: string;
  /** Hide the caption visually when the page heading already says it. */
  captionHidden?: boolean;
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  /** The phone card's title; defaults to the first column. */
  cardTitle?: (row: T) => ReactNode;
}

export function DataTable<T>({ caption, captionHidden = true, columns, rows, rowKey, cardTitle }: DataTableProps<T>) {
  const [first, ...rest] = columns;
  return (
    <>
      <div className="hidden overflow-x-auto tablet:block">
        <table className="w-full border-collapse text-sm tabular">
          <caption className={cn('text-left', captionHidden ? 'sr-only' : 'mb-2 font-semibold')}>{caption}</caption>
          <thead>
            <tr className="border-b border-border">
              {columns.map((c) => (
                <th key={c.key} scope="col" className={cn('px-3 py-2 font-semibold whitespace-nowrap text-muted', c.align === 'right' ? 'text-right' : 'text-left')}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)} className="border-b border-border last:border-b-0 hover:bg-bg/60">
                {columns.map((c, i) =>
                  i === 0 ? (
                    <th key={c.key} scope="row" className="px-3 py-3 text-left font-semibold">
                      {c.cell(row)}
                    </th>
                  ) : (
                    <td key={c.key} className={cn('px-3 py-3 align-top', c.align === 'right' && 'text-right')}>
                      {c.cell(row)}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="flex flex-col gap-3 tablet:hidden" aria-label={caption}>
        {rows.map((row) => (
          <li key={rowKey(row)} className="rounded-[var(--radius-control)] border border-border bg-surface p-3">
            <div className="font-semibold">{cardTitle ? cardTitle(row) : first?.cell(row)}</div>
            <dl className="mt-2 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm tabular">
              {rest
                .filter((c) => !c.hideOnPhone)
                .map((c) => (
                  <div key={c.key} className="contents">
                    <dt className="text-muted">{c.header}</dt>
                    <dd className="text-right">{c.cell(row)}</dd>
                  </div>
                ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}
