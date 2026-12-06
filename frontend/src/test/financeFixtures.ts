/** Finance and report API fixtures with the same role omissions and filters as the backend. */
import { http, HttpResponse } from 'msw';
import type { Dashboard, FinanceEntry, FinanceEntryType, FinancePage, RecordExpense, Series } from '@/api/types';

const today = '2026-12-06';
let viewerIsOwner = true;
let nextEntryId = 400;
let entries: FinanceEntry[] = [];

export const financeCalls = {
  queries: [] as URLSearchParams[],
  expenses: [] as RecordExpense[],
};

export function financeViewerIsAssistant() {
  viewerIsOwner = false;
}

export function resetFinanceStore() {
  viewerIsOwner = true;
  nextEntryId = 400;
  entries = [
    { id: 201, type: 'SALE', amount: 70000, cashDirection: 'NONE', occurredOn: '2026-12-05', description: 'Santos Farm', sourceType: 'DELIVERY', sourceId: 4 },
    { id: 202, type: 'COST_OF_GOODS', amount: 51000, cashDirection: 'NONE', occurredOn: '2026-12-05', description: 'Cost of goods' },
    { id: 203, type: 'PAYMENT_IN', amount: 70000, cashDirection: 'IN', method: 'CASH', occurredOn: '2026-12-05', description: 'Collection from Santos Farm', sourceType: 'DELIVERY', sourceId: 4 },
    { id: 204, type: 'EXPENSE', amount: 1500, cashDirection: 'OUT', method: 'GCASH', occurredOn: '2026-12-04', description: 'Truck fuel' },
    { id: 205, type: 'REFUND', amount: 1000, cashDirection: 'OUT', method: 'CASH', occurredOn: '2026-12-04', description: 'Partial refund', reversesId: 203, sourceType: 'DELIVERY', sourceId: 2 },
    { id: 206, type: 'SALE_REVERSAL', amount: 70000, cashDirection: 'NONE', occurredOn: '2026-12-03', description: 'Cancelled delivery', reversesId: 201, sourceType: 'DELIVERY', sourceId: 2 },
    { id: 207, type: 'STOCK_PURCHASE', amount: 8000, cashDirection: 'OUT', method: 'BANK_TRANSFER', occurredOn: '2026-12-02', description: 'Feed supplier' },
  ];
  financeCalls.queries.length = 0;
  financeCalls.expenses.length = 0;
}

function dashboard(): Dashboard {
  const todayFigures = {
    from: today,
    to: today,
    netSales: 70000,
    netCollected: 69000,
    ...(viewerIsOwner ? { cashMovement: 62000, stockPurchases: 5000, otherExpenses: 2000, profit: 14000 } : {}),
  };
  const monthFigures = {
    from: '2026-12-01',
    to: today,
    netSales: 150000,
    netCollected: 140000,
    ...(viewerIsOwner ? { cashMovement: 100000, stockPurchases: 16000, otherExpenses: 7000, profit: 40000 } : {}),
  };
  return {
    today: todayFigures,
    monthToDate: monthFigures,
    lowStockProducts: 1,
    retainedOnCancelledDeliveries: 1000,
    ...(viewerIsOwner ? { inventoryValue: 450000 } : {}),
    asOf: today,
  };
}

function visibleEntries(type: FinanceEntryType | undefined, from: string, to: string) {
  const assistantVisible: FinanceEntryType[] = ['SALE', 'SALE_REVERSAL', 'PAYMENT_IN', 'REFUND'];
  return entries.filter(
    (entry) =>
      (!type || entry.type === type) &&
      (!entry.occurredOn || (entry.occurredOn >= from && entry.occurredOn <= to)) &&
      (viewerIsOwner || assistantVisible.includes(entry.type ?? 'SALE')),
  );
}

export const financeHandlers = [
  http.get('*/api/reports/dashboard', () => HttpResponse.json(dashboard())),
  http.get('*/api/reports/series', ({ request }) => {
    const query = new URL(request.url).searchParams;
    const from = query.get('from') ?? today;
    const to = query.get('to') ?? today;
    const body: Series = {
      granularity: 'DAY',
      points: [
        { from, to: from, netSales: 70000, netCollected: 69000 },
        ...(to === from ? [] : [{ from: to, to, netSales: 150000, netCollected: 140000 }]),
      ],
    };
    return HttpResponse.json(body);
  }),
  http.get('*/api/finance/entries.csv', ({ request }) => {
    const query = new URL(request.url).searchParams;
    const filename = 'ledger-entries-' + query.get('from') + '-to-' + query.get('to') + '.csv';
    return HttpResponse.text('id,occurredOn,type,amount\r\n', {
      headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="' + filename + '"' },
    });
  }),
  http.get('*/api/finance/entries', ({ request }) => {
    const query = new URL(request.url).searchParams;
    financeCalls.queries.push(new URLSearchParams(query));
    const page = Number(query.get('page') ?? 0);
    const size = Number(query.get('size') ?? 20);
    const rows = visibleEntries((query.get('type') as FinanceEntryType | null) ?? undefined, query.get('from') ?? today, query.get('to') ?? today);
    const body: FinancePage = {
      content: rows.slice(page * size, page * size + size),
      page: { number: page, size, totalElements: rows.length, totalPages: Math.max(1, Math.ceil(rows.length / size)) },
    };
    return HttpResponse.json(body);
  }),
  http.post('*/api/finance/expenses', async ({ request }) => {
    const body = (await request.json()) as RecordExpense;
    financeCalls.expenses.push(body);
    const entry: FinanceEntry = {
      ...body,
      id: nextEntryId++,
      type: 'EXPENSE',
      cashDirection: 'OUT',
      createdBy: viewerIsOwner ? 1 : 2,
    };
    entries.unshift(entry);
    return HttpResponse.json(entry, { status: 201 });
  }),
];

resetFinanceStore();
