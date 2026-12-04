/** Route guards: signed in, password changed, and holding a capability. */
import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { ApiError } from '@/api/errors';
import type { Capability } from '@/api/types';
import { ErrorState, Skeleton } from '@/components/ui/States';
import { useSession } from './session';

/** Only lets a safe in-app path through as the post-sign-in destination (no open redirect). */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/login')) return '/';
  return next;
}

/** Requires a session and a loaded profile; sends a user who must change their password to that form. */
export function RequireAuth() {
  const { signedIn, me, meStatus, meError, endReason } = useSession();
  const location = useLocation();
  const here = location.pathname + location.search;

  // Only an expired session returns to the same page; after signing out or changing password, start fresh.
  if (!signedIn) return <Navigate to={endReason && endReason !== 'expired' ? '/login' : `/login?next=${encodeURIComponent(here)}`} replace />;
  if (meStatus === 'error')
    return (
      <div className="mx-auto max-w-md p-6">
        <ErrorState error={meError} onRetry={() => window.location.reload()} />
      </div>
    );
  if (!me)
    return (
      <div className="mx-auto max-w-md p-6">
        <Skeleton label="Loading your account" />
      </div>
    );
  // mustChangePassword blocks everything but the password form and sign out (integration-guide.md §2).
  if (me.mustChangePassword && location.pathname !== '/change-password') return <Navigate to="/change-password" replace />;
  return <Outlet />;
}

/** Shows children only with the capability; otherwise the forbidden state (never a sign-out). */
export function RequireCapability({ capability, children }: { capability: Capability; children: ReactNode }) {
  const { can } = useSession();
  if (!can(capability)) {
    return <ErrorState error={new ApiError(403, undefined, undefined, undefined, undefined)} />;
  }
  return children;
}
