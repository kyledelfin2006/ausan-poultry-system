/**
 * Loading, empty and error states every screen uses (ui-components.md §4), so no screen shows a blank region.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ApiError, describeError } from '@/api/errors';
import { Mark } from '@/components/brand/Mark';
import { Button } from './Button';
import { cn } from '@/lib/cn';

/** Placeholder shaped like the content; appears after 300 ms so quick loads do not flash. */
export function Skeleton({ lines = 3, label = 'Loading', className }: { lines?: number; label?: string; className?: string }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 300);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div aria-busy="true" className={cn('flex flex-col gap-3', className)}>
      <span className="sr-only">{label}</span>
      {visible
        ? Array.from({ length: lines }, (_, i) => (
            <div key={i} aria-hidden className="h-4 animate-pulse rounded bg-border motion-reduce:animate-none" style={{ width: `${90 - i * 15}%` }} />
          ))
        : null}
    </div>
  );
}

/** First-use (with the next action) or no-match (with Clear filters). */
export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
      <Mark mono className="size-16 text-border-strong" />
      <h2 className="text-xl">{title}</h2>
      {children ? <p className="max-w-prose text-muted">{children}</p> : null}
      {action}
    </div>
  );
}

/** Error in the region that failed: load failed, not found or forbidden. */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const status = error instanceof ApiError ? error.status : undefined;
  const title = status === 403 ? 'You do not have access to this page' : status === 404 ? 'This record no longer exists' : 'This could not be loaded';
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-4 py-10 text-center">
      <h2 className="text-xl">{title}</h2>
      {status !== 403 && status !== 404 ? <p className="text-muted">{describeError(error)}</p> : null}
      {error instanceof ApiError && error.requestId && error.status >= 500 ? (
        <p className="text-sm text-muted">
          Reference: <span className="font-mono">{error.requestId}</span>
        </p>
      ) : null}
      {status === 403 || status === 404 ? (
        <Link to="/" className="font-semibold text-brand underline">
          Go to the dashboard
        </Link>
      ) : onRetry ? (
        <Button variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}
