/** Report responses and call logs for owner and assistant UI checks. */
import { http, HttpResponse } from 'msw';
import type { InventoryValue, ProfitReport, ProfitSeries, ReportSummary, Series, SeriesPoint } from '@/api/types';

let viewerIsOwner = true;

export const reportCalls = {
  summary: [] as URLSearchParams[],
  series: [] as URLSearchParams[],
  profit: [] as URLSearchParams[],
  profitSeries: [] as URLSearchParams[],
  inventoryValue: 0,
  downloads: [] as { path: string; authorization: string | null }[],
};

/** Makes report responses omit owner-only fields, as the real API does. */
export function reportViewerIsAssistant() {
  viewerIsOwner = false;
}

/** Restores the owner fixture and clears report request history. */
export function resetReportStore() {
  viewerIsOwner = true;
  reportCalls.summary.length = 0;
  reportCalls.series.length = 0;
  reportCalls.profit.length = 0;
  reportCalls.profitSeries.length = 0;
  reportCalls.inventoryValue = 0;
  reportCalls.downloads.length = 0;
}

function periodSummary(): ReportSummary {
  // The fixture mirrors the server role shape by omitting owner-only finance values for assistants.
  return {
    period: { from: '2026-12-01', to: '2026-12-07' },
    sales: { gross: 90000, cancelled: 20000, net: 70000 },
    collections: { received: 80000, refunds: 10000, netCollected: 70000, retainedOnCancelledDeliveries: 5000 },
    ...(viewerIsOwner ? {
      cashMovement: { total: 52000, byMethod: { CASH: 42000, GCASH: 10000 } },
      stockPurchases: 12000,
      otherExpenses: 6000,
    } : {}),
  };
}

function trend(): Series {
  // Return server totals alongside two sample periods so the UI never has to sum points.
  const first: SeriesPoint = {
    from: '2026-12-01', to: '2026-12-01', netSales: 30000, netCollected: 28000,
    ...(viewerIsOwner ? { cashMovement: 18000, stockPurchases: 8000, otherExpenses: 2000 } : {}),
  };
  const last: SeriesPoint = {
    from: '2026-12-07', to: '2026-12-07', netSales: 40000, netCollected: 42000,
    ...(viewerIsOwner ? { cashMovement: 34000, stockPurchases: 4000, otherExpenses: 4000 } : {}),
  };
  return { granularity: 'DAY', points: [first, last], totals: { netSales: 70000, netCollected: 70000, ...(viewerIsOwner ? { cashMovement: 52000, stockPurchases: 12000, otherExpenses: 6000 } : {}) } };
}

const profitReport: ProfitReport = {
  period: { from: '2026-12-01', to: '2026-12-07' },
  netSales: 70000,
  costOfGoods: { delivered: 30000, reversed: 5000, net: 25000 },
  grossProfit: 45000,
  otherExpenses: 6000,
  profit: 39000,
};

const profitTrend: ProfitSeries = {
  granularity: 'DAY',
  points: [
    { from: '2026-12-01', to: '2026-12-01', netSales: 30000, costOfGoods: 10000, otherExpenses: 2000, profit: 18000 },
    { from: '2026-12-07', to: '2026-12-07', netSales: 40000, costOfGoods: 15000, otherExpenses: 4000, profit: 21000 },
  ],
  totals: { netSales: 70000, costOfGoods: 25000, otherExpenses: 6000, profit: 39000 },
};

const inventoryValue: InventoryValue = {
  grandTotal: 45000,
  branches: [
    { branchId: 1, total: 30000, lines: [
      { productId: 1, productName: 'Layer chicken', quantity: 100, unit: 'pcs', averageCost: 200, value: 20000 },
      { productId: 2, productName: 'Feed', quantity: 20, unit: 'sacks', averageCost: 500, value: 10000 },
    ] },
    { branchId: 2, total: 15000, lines: [
      { productId: 1, productName: 'Layer chicken', quantity: 50, unit: 'pcs', averageCost: 300, value: 15000 },
    ] },
  ],
};

function csv(path: string, filename: string) {
  // Every export uses the same server filename contract as production.
  return http.get(`*/api/reports/${path}.csv`, ({ request }) => {
    reportCalls.downloads.push({ path, authorization: request.headers.get('Authorization') });
    return HttpResponse.text('metric,value\r\n', {
      headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${filename}"` },
    });
  });
}

/** The report trend; installed per test because the dashboard fixtures answer the same path with their own days. */
export const reportSeriesHandler = http.get('*/api/reports/series', ({ request }) => {
  reportCalls.series.push(new URL(request.url).searchParams);
  return HttpResponse.json(trend());
});

export const reportHandlers = [
  http.get('*/api/reports/summary', ({ request }) => {
    reportCalls.summary.push(new URL(request.url).searchParams);
    return HttpResponse.json(periodSummary());
  }),
  http.get('*/api/reports/profit', ({ request }) => {
    reportCalls.profit.push(new URL(request.url).searchParams);
    return viewerIsOwner ? HttpResponse.json(profitReport) : new HttpResponse(null, { status: 403 });
  }),
  http.get('*/api/reports/profit-series', ({ request }) => {
    reportCalls.profitSeries.push(new URL(request.url).searchParams);
    return viewerIsOwner ? HttpResponse.json(profitTrend) : new HttpResponse(null, { status: 403 });
  }),
  http.get('*/api/reports/inventory-value', () => {
    reportCalls.inventoryValue += 1;
    return viewerIsOwner ? HttpResponse.json(inventoryValue) : new HttpResponse(null, { status: 403 });
  }),
  csv('summary', 'report-summary.csv'),
  csv('series', 'report-series.csv'),
  csv('profit', 'report-profit.csv'),
  csv('profit-series', 'report-profit-series.csv'),
  csv('inventory-value', 'report-inventory-value.csv'),
];

resetReportStore();
