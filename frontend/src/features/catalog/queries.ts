/**
 * Catalog reads (products, branches, packages). They change rarely, so they stay fresh for five minutes and every
 * screen shares one copy.
 */
import { useQuery } from '@tanstack/react-query';
import { api, call } from '@/api/client';
import type { Branch, Product, SalesPackage } from '@/api/types';

const FIVE_MINUTES = 5 * 60 * 1000;

export const catalogKeys = {
  products: ['catalog', 'products'] as const,
  branches: ['catalog', 'branches'] as const,
  packages: ['catalog', 'packages'] as const,
};

/** Every product, active or not (the list says which). */
export function useProducts() {
  return useQuery({ queryKey: catalogKeys.products, queryFn: () => call<Product[]>(api.GET('/api/products')), staleTime: FIVE_MINUTES });
}

/** Every branch, active or not. */
export function useBranches() {
  return useQuery({ queryKey: catalogKeys.branches, queryFn: () => call<Branch[]>(api.GET('/api/branches')), staleTime: FIVE_MINUTES });
}

/** Every sales package with its fixed contents. */
export function usePackages() {
  return useQuery({ queryKey: catalogKeys.packages, queryFn: () => call<SalesPackage[]>(api.GET('/api/packages')), staleTime: FIVE_MINUTES });
}

/** Branch id to name, for views that carry only `branchId`. */
export function branchName(branches: Branch[] | undefined, id: number | undefined): string {
  return branches?.find((b) => b.id === id)?.name ?? `Branch ${id ?? '?'}`;
}
