/**
 * Demo mode status from GET /api/demo (public). When the server runs the `demo` profile it lists the demo logins and
 * the owner may reset all data; otherwise `enabled` is false. A failed request counts as "not demo".
 */
import { useQuery } from '@tanstack/react-query';
import { api, call } from '@/api/client';
import type { DemoAccount, DemoStatus } from '@/api/types';

export const DEMO_QUERY_KEY = ['demo'] as const;

export function useDemo(): DemoStatus {
  const { data } = useQuery({
    queryKey: DEMO_QUERY_KEY,
    queryFn: () => call(api.GET('/api/demo')),
    // The profile cannot change while the server runs.
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
  return { enabled: data?.enabled ?? false, accounts: (data?.accounts ?? []) as DemoAccount[] };
}
