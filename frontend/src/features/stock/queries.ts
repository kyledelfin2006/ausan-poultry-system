/** Stock reads and the one write. Recording a movement refreshes every stock view, since balances derive from it. */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, call } from '@/api/client';
import type { Balance, Movement, MovementPage, ProductStock, RecordMovement } from '@/api/types';

export const stockKeys = {
  all: ['stock'] as const,
  summary: (lowOnly: boolean) => ['stock', 'summary', lowOnly] as const,
  balances: (branchId: number) => ['stock', 'balances', branchId] as const,
  movements: (productId: number, branchId: number, page: number) => ['stock', 'movements', productId, branchId, page] as const,
};

/** Products with per-branch quantities and low flags. */
export function useStockSummary(lowOnly: boolean) {
  return useQuery({
    queryKey: stockKeys.summary(lowOnly),
    queryFn: () => call<ProductStock[]>(api.GET('/api/stock/summary', { params: { query: { lowOnly } } })),
  });
}

/** Balances at one branch, for the "now / after" preview while recording. */
export function useBalances(branchId: number | undefined) {
  return useQuery({
    queryKey: stockKeys.balances(branchId ?? 0),
    queryFn: () => call<Balance[]>(api.GET('/api/stock/balances', { params: { query: { branchId } } })),
    enabled: branchId !== undefined,
  });
}

export const HISTORY_PAGE_SIZE = 20;

/** One page of a product's movements at a branch, newest first; the previous page stays shown while the next loads. */
export function useMovements(productId: number | undefined, branchId: number | undefined, page: number) {
  return useQuery({
    queryKey: stockKeys.movements(productId ?? 0, branchId ?? 0, page),
    queryFn: () =>
      call<MovementPage>(
        api.GET('/api/stock/movements', { params: { query: { productId: productId!, branchId: branchId!, page, size: HISTORY_PAGE_SIZE } } }),
      ),
    enabled: productId !== undefined && branchId !== undefined,
    placeholderData: keepPreviousData,
  });
}

/** Records a movement; on success every stock query is refetched. */
export function useRecordMovement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: RecordMovement) => call<Movement>(api.POST('/api/stock/movements', { body })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: stockKeys.all }),
  });
}
