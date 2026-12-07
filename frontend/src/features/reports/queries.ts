/** Read-only report queries and authenticated CSV downloads. */
import { useQuery } from '@tanstack/react-query';
import { api, call, downloadFile } from '@/api/client';
import type { InventoryValue, ProfitReport, ProfitSeries, ReportGranularity, ReportSummary, Series } from '@/api/types';
import type { ReportPeriod } from './period';

/** Stable cache keys keep each date range and granularity separate. */
export const reportKeys = {
  all: ['reports'] as const,
  summary: (period: ReportPeriod) => ['reports', 'summary', period] as const,
  series: (period: ReportPeriod, granularity: ReportGranularity) => ['reports', 'series', period, granularity] as const,
  profit: (period: ReportPeriod) => ['reports', 'profit', period] as const,
  profitSeries: (period: ReportPeriod, granularity: ReportGranularity) => ['reports', 'profit-series', period, granularity] as const,
  inventoryValue: ['reports', 'inventory-value'] as const,
};

/** Loads role-shaped sales, collection and cash totals for a valid period. */
export function useReportSummary(period: ReportPeriod, enabled = true) {
  return useQuery({
    queryKey: reportKeys.summary(period),
    queryFn: () => call<ReportSummary>(api.GET('/api/reports/summary', { params: { query: period } })),
    enabled,
  });
}

/** Loads the sales, collection and cash trend for a valid period. */
export function useReportSeries(period: ReportPeriod, granularity: ReportGranularity, enabled = true) {
  return useQuery({
    queryKey: reportKeys.series(period, granularity),
    queryFn: () => call<Series>(api.GET('/api/reports/series', { params: { query: { ...period, granularity } } })),
    enabled,
  });
}

/** Loads owner-only profit totals for a valid period. */
export function useProfitReport(period: ReportPeriod, enabled = true) {
  return useQuery({
    queryKey: reportKeys.profit(period),
    queryFn: () => call<ProfitReport>(api.GET('/api/reports/profit', { params: { query: period } })),
    enabled,
  });
}

/** Loads owner-only profit trend for a valid period. */
export function useProfitSeries(period: ReportPeriod, granularity: ReportGranularity, enabled = true) {
  return useQuery({
    queryKey: reportKeys.profitSeries(period, granularity),
    queryFn: () => call<ProfitSeries>(api.GET('/api/reports/profit-series', { params: { query: { ...period, granularity } } })),
    enabled,
  });
}

/** Loads current inventory value; the API intentionally has no historical date parameter. */
export function useInventoryValue(enabled = true) {
  return useQuery({
    queryKey: reportKeys.inventoryValue,
    queryFn: () => call<InventoryValue>(api.GET('/api/reports/inventory-value')),
    enabled,
  });
}

export type ReportCsv = 'summary' | 'series' | 'profit' | 'profit-series' | 'inventory-value';

/** Downloads a report with bearer auth and saves the server's Content-Disposition filename. */
export function downloadReportCsv(report: ReportCsv, period?: ReportPeriod, granularity: ReportGranularity = 'DAY'): Promise<void> {
  const paths: Record<ReportCsv, string> = {
    summary: '/api/reports/summary.csv',
    series: '/api/reports/series.csv',
    profit: '/api/reports/profit.csv',
    'profit-series': '/api/reports/profit-series.csv',
    'inventory-value': '/api/reports/inventory-value.csv',
  };
  if (report === 'inventory-value') return downloadFile(paths[report], {});
  if (!period) throw new Error('A date range is required for this report export.');
  if (report === 'series' || report === 'profit-series') {
    return downloadFile(paths[report], { from: period.from, to: period.to, granularity });
  }
  return downloadFile(paths[report], { from: period.from, to: period.to });
}
