/**
 * Session state for the whole app: who is signed in, what they may do, and how the session ends.
 * The UI is driven by `capabilities` from /api/auth/me, never by role names (ui-design.md §8).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, call } from '@/api/client';
import type { Capability, LoginResponse, Me } from '@/api/types';
import { clock, MAX_TIMEOUT_MS } from '@/lib/clock';
import { tokenStore, type EndReason } from './tokenStore';

export const ME_QUERY_KEY = ['auth', 'me'] as const;

interface SessionValue {
  /** True while a token is held (the profile may still be loading). */
  signedIn: boolean;
  /** The signed-in user, once loaded. */
  me: Me | undefined;
  /** Loading or failure state of the profile request. */
  meStatus: 'pending' | 'error' | 'success';
  meError: unknown;
  /** Token expiry instant (ISO), when signed in. */
  expiresAt: string | undefined;
  /** Why the last session ended; shown once on the sign-in page. */
  endReason: EndReason | null;
  /** Whether the signed-in user holds a capability. */
  can: (capability: Capability) => boolean;
  /** Signs in; throws ApiError on failure (401 wrong credentials, 429 throttled). */
  signIn: (username: string, password: string) => Promise<Me>;
  /** Ends every session of this user on the server, then locally. */
  signOut: () => Promise<void>;
  /** Ends the session locally for a reason (password change, expiry). */
  endSession: (reason: EndReason) => void;
}

const SessionContext = createContext<SessionValue | null>(null);

/** Provides session state; mount once inside QueryClientProvider. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState(tokenStore.get);
  const [endReason, setEndReason] = useState<EndReason | null>(null);

  // Any 401 anywhere clears the store; mirror it here and drop every cached figure of the old user.
  useEffect(
    () =>
      tokenStore.subscribe((reason) => {
        setSession(tokenStore.get());
        if (reason) {
          setEndReason(reason);
          queryClient.clear();
        }
      }),
    [queryClient],
  );

  // The token cannot be refreshed, so end the session the moment it expires.
  useEffect(() => {
    if (!session) return;
    const remaining = Date.parse(session.expiresAt) - clock.now();
    const timer = window.setTimeout(() => tokenStore.clear('expired'), Math.min(MAX_TIMEOUT_MS, Math.max(0, remaining)));
    return () => window.clearTimeout(timer);
  }, [session]);

  const meQuery = useQuery({
    queryKey: ME_QUERY_KEY,
    queryFn: () => call(api.GET('/api/auth/me')),
    enabled: session !== null,
    staleTime: 60_000,
  });

  const signIn = useCallback(
    async (username: string, password: string) => {
      const login = (await call(api.POST('/api/auth/login', { body: { username, password } }))) as unknown as LoginResponse;
      tokenStore.set({ token: login.token, expiresAt: login.expiresAt });
      setEndReason(null);
      // Fetch the profile now so the caller can route on mustChangePassword.
      return queryClient.fetchQuery({ queryKey: ME_QUERY_KEY, queryFn: () => call(api.GET('/api/auth/me')), staleTime: 0 });
    },
    [queryClient],
  );

  const endSession = useCallback((reason: EndReason) => tokenStore.clear(reason), []);

  const signOut = useCallback(async () => {
    try {
      await call(api.POST('/api/auth/logout'));
    } catch {
      // Sign out locally even if the server cannot be reached; the token expires on its own.
    }
    tokenStore.clear('signed-out');
  }, []);

  const value = useMemo<SessionValue>(() => {
    const me = session ? meQuery.data : undefined;
    const caps = new Set(me?.capabilities ?? []);
    return {
      signedIn: session !== null,
      me,
      meStatus: meQuery.status,
      meError: meQuery.error,
      expiresAt: session?.expiresAt,
      endReason,
      can: (capability) => caps.has(capability),
      signIn,
      signOut,
      endSession,
    };
  }, [session, meQuery.data, meQuery.status, meQuery.error, endReason, signIn, signOut, endSession]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

/** Reads the session; throws outside SessionProvider. */
export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside SessionProvider');
  return value;
}
