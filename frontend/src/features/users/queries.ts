/** User accounts (owner only). */
import { useQuery } from '@tanstack/react-query';
import { api, call } from '@/api/client';
import type { User } from '@/api/types';

/** Every account, oldest first. */
export function useUsers(enabled = true) {
  return useQuery({ queryKey: ['users'], queryFn: () => call<User[]>(api.GET('/api/users')), enabled });
}
