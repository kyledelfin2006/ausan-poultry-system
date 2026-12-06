/** Dashboard reads are kept in their own cache so expense writes can refresh the figures without reloading other pages. */
import { useQuery } from '@tanstack/react-query';
import { api, call } from '@/api/client';
import type { Dashboard, DeliveryPage, Series } from '@/api/types';

export const dashboardKeys = {
  all: ['dashboard'] as const,
  figures: ['dashboard', 'figures'] as const,
  series: (from: string, to: string) => ['dashboard', 'series', from, to] as const,
  activeDeliveries: ['dashboard', 'active-deliveries'] as const,
};

export function useDashboard() {
  return useQuery({ queryKey: dashboardKeys.figures, queryFn: () => call<Dashboard>(api.GET('/api/reports/dashboard')) });
}

export function useDashboardSeries(from: string, to: string) {
  return useQuery({
    queryKey: dashboardKeys.series(from, to),
    queryFn: () => call<Series>(api.GET('/api/reports/series', { params: { query: { from, to, granularity: 'DAY' } } })),
  });
}

/** Up to eight current deliveries for the dashboard list; the full list remains paged on its own route. */
export function useDashboardActiveDeliveries() {
  return useQuery({
    queryKey: dashboardKeys.activeDeliveries,
    queryFn: () => call<DeliveryPage>(api.GET('/api/deliveries', { params: { query: { status: 'ACTIVE', page: 0, size: 8 } } })),
  });
}
