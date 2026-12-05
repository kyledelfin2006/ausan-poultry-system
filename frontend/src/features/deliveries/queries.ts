/**
 * Delivery reads and writes. Every write refreshes the delivery lists and the stock views, because creating, cancelling
 * and returning move stock.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, call } from '@/api/client';
import type { CreateDelivery, Delivery, DeliveryPage, DeliveryQuote, DeliveryReceipt, DeliveryStatus, PaymentMethod, StatusCounts } from '@/api/types';

export interface DeliveryFilters {
  status?: DeliveryStatus;
  branchId?: number;
  customer?: string;
  from?: string;
  to?: string;
}

export const deliveryKeys = {
  all: ['deliveries'] as const,
  list: (f: DeliveryFilters, page: number) => ['deliveries', 'list', f, page] as const,
  summary: (f: DeliveryFilters) => ['deliveries', 'summary', f] as const,
  one: (id: number) => ['deliveries', 'one', id] as const,
  receipt: (id: number) => ['deliveries', 'receipt', id] as const,
};

export const DELIVERY_PAGE_SIZE = 20;

/** One page of deliveries, newest first (the API ignores sort). */
export function useDeliveries(filters: DeliveryFilters, page: number) {
  return useQuery({
    queryKey: deliveryKeys.list(filters, page),
    queryFn: () => call<DeliveryPage>(api.GET('/api/deliveries', { params: { query: { ...filters, page, size: DELIVERY_PAGE_SIZE } } })),
    placeholderData: keepPreviousData,
  });
}

/** Counts per status for the same filters (the status itself is not a filter here). */
export function useDeliverySummary(filters: Omit<DeliveryFilters, 'status'>) {
  return useQuery({
    queryKey: deliveryKeys.summary(filters),
    queryFn: () => call<StatusCounts>(api.GET('/api/deliveries/summary', { params: { query: filters } })),
  });
}

export function useDelivery(id: number) {
  return useQuery({ queryKey: deliveryKeys.one(id), queryFn: () => call<Delivery>(api.GET('/api/deliveries/{id}', { params: { path: { id } } })) });
}

/** The owner's cost-and-profit receipt; only requested with VIEW_COST_AND_PROFIT. */
export function useReceipt(id: number, enabled: boolean) {
  return useQuery({
    queryKey: deliveryKeys.receipt(id),
    queryFn: () => call<DeliveryReceipt>(api.GET('/api/deliveries/{id}/receipt', { params: { path: { id } } })),
    enabled,
  });
}

export interface QuoteLine {
  packageId: number;
  quantity: number;
  unitPrice?: number;
}

/** The server's price and stock check for a draft delivery; the browser never adds money up itself. */
export function useQuote(fromBranchId: number | undefined, lines: QuoteLine[]) {
  return useQuery({
    queryKey: ['deliveries', 'quote', fromBranchId, lines] as const,
    queryFn: () => call<DeliveryQuote>(api.POST('/api/deliveries/quote', { body: { fromBranchId: fromBranchId!, lines } })),
    enabled: fromBranchId !== undefined && lines.length > 0,
    // Keep the last answer on screen while a changed quantity is re-priced, so the total does not flicker away.
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
}

function useInvalidateAfterWrite() {
  const queryClient = useQueryClient();
  return () => Promise.all([queryClient.invalidateQueries({ queryKey: deliveryKeys.all }), queryClient.invalidateQueries({ queryKey: ['stock'] })]);
}

/** Creates a delivery with an Idempotency-Key, so a retry of the same submission can never sell twice. */
export function useCreateDelivery() {
  const invalidate = useInvalidateAfterWrite();
  return useMutation({
    mutationFn: ({ body, key }: { body: CreateDelivery; key: string }) =>
      call<Delivery>(api.POST('/api/deliveries', { body, params: { header: { 'Idempotency-Key': key } } })),
    onSuccess: invalidate,
  });
}

export function useMarkDone(id: number) {
  const invalidate = useInvalidateAfterWrite();
  return useMutation({
    mutationFn: (completedAt: string) => call<Delivery>(api.POST('/api/deliveries/{id}/done', { params: { path: { id } }, body: { completedAt } })),
    onSuccess: invalidate,
  });
}

export function useCancel(id: number) {
  const invalidate = useInvalidateAfterWrite();
  return useMutation({
    mutationFn: (reason: string) => call<Delivery>(api.POST('/api/deliveries/{id}/cancel', { params: { path: { id } }, body: { reason } })),
    onSuccess: invalidate,
  });
}

export function useReturn(id: number) {
  const invalidate = useInvalidateAfterWrite();
  return useMutation({
    mutationFn: (reason: string) => call<Delivery>(api.POST('/api/deliveries/{id}/return', { params: { path: { id } }, body: { reason } })),
    onSuccess: invalidate,
  });
}

export function useRefund(id: number) {
  const invalidate = useInvalidateAfterWrite();
  return useMutation({
    mutationFn: (body: { amount: number; method: PaymentMethod; description?: string }) =>
      call<Delivery>(api.POST('/api/deliveries/{id}/refund', { params: { path: { id } }, body })),
    onSuccess: invalidate,
  });
}
