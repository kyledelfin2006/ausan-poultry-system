/** Query defaults: never retry a 4xx (the answer will not change), retry a network or 5xx failure once. */
import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '@/api/errors';

/** Creates a client; tests build their own so caches never leak between them. */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: (count, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 1,
        refetchOnWindowFocus: true,
      },
      // Writes are never retried automatically (errors.md: only REQUEST_IN_PROGRESS is safe, handled per form).
      mutations: { retry: false },
    },
  });
}
