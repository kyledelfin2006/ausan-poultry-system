/** Finance ledger reads and expense writes. Expenses refresh every ledger and dashboard view. */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, call, downloadFile } from '@/api/client';
import type { FinanceEntry, FinanceEntryType, FinancePage, RecordExpense } from '@/api/types';
import { dashboardKeys } from '@/features/dashboard/queries';

export interface FinanceFilters {
  from: string;
  to: string;
  type?: FinanceEntryType;
}

export const financeKeys = {
  all: ['finance'] as const,
  entries: (filters: FinanceFilters, page: number) => ['finance', 'entries', filters, page] as const,
};

export const FINANCE_PAGE_SIZE = 20;

export function useFinanceEntries(filters: FinanceFilters, page: number, enabled = true) {
  return useQuery({
    queryKey: financeKeys.entries(filters, page),
    queryFn: () =>
      call<FinancePage>(api.GET('/api/finance/entries', { params: { query: { ...filters, page, size: FINANCE_PAGE_SIZE } } })),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useRecordExpense() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: RecordExpense) => call<FinanceEntry>(api.POST('/api/finance/expenses', { body })),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: financeKeys.all }),
        queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
      ]),
  });
}

/** Uses the authenticated client and saves the streamed ledger with its server-provided filename. */
export function downloadFinanceCsv(filters: FinanceFilters) {
  return downloadFile('/api/finance/entries.csv', { from: filters.from, to: filters.to, type: filters.type });
}
