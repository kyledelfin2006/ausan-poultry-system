/** Page-level banners: offline, and the session ending soon (the token cannot be refreshed). */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useSession } from '@/auth/session';
import { Alert } from '@/components/ui/Alert';
import { clock, MAX_TIMEOUT_MS } from '@/lib/clock';
import { formatTime } from '@/lib/dates';

const WARN_BEFORE_MS = 10 * 60 * 1000;

function subscribeOnline(callback: () => void) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

/** Whether the browser believes it is online. */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
}

export function SessionBanners() {
  const online = useOnline();
  const { expiresAt } = useSession();
  // The time last checked; a timer bumps it when the warning is due.
  const [checkedAt, setCheckedAt] = useState(clock.now);
  const warnAt = expiresAt ? Date.parse(expiresAt) - WARN_BEFORE_MS : Number.POSITIVE_INFINITY;
  const endingSoon = checkedAt >= warnAt;

  useEffect(() => {
    if (!Number.isFinite(warnAt)) return;
    const timer = window.setTimeout(() => setCheckedAt(clock.now()), Math.min(MAX_TIMEOUT_MS, Math.max(0, warnAt - clock.now())));
    return () => window.clearTimeout(timer);
  }, [warnAt]);

  if (online && !endingSoon) return null;
  return (
    <div className="flex flex-col gap-2 px-4 pt-3 tablet:px-6">
      {!online ? (
        <Alert tone="warning" title="You are offline.">
          Your typed input is kept; saving works again when you reconnect.
        </Alert>
      ) : null}
      {endingSoon && expiresAt ? (
        <Alert tone="warning" title={`Your session ends at ${formatTime(expiresAt)}.`}>
          Save your work. You will need to sign in again.
        </Alert>
      ) : null}
    </div>
  );
}
