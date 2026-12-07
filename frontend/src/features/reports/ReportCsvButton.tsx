/** Authenticated report export button with the server's Retry-After window. */
import { useState } from 'react';
import { Download } from 'lucide-react';
import { ApiError, describeError } from '@/api/errors';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { useCountdown } from '@/lib/useCountdown';

/** A CSV action that never retries automatically and shares a three-download page limit. */
export function ReportCsvButton({ label, disabled, onDownload, onBusyChange }: {
  label: string;
  disabled: boolean;
  onDownload: () => Promise<void>;
  onBusyChange: (delta: 1 | -1) => void;
}) {
  const { remaining, start } = useCountdown();
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<unknown>();

  async function download() {
    // Treat 429 as a server-controlled wait; the user must choose when to try again.
    setDownloading(true);
    onBusyChange(1);
    setError(undefined);
    try {
      await onDownload();
    } catch (caught) {
      setError(caught);
      if (caught instanceof ApiError && caught.status === 429 && caught.retryAfterSeconds) start(caught.retryAfterSeconds);
    } finally {
      setDownloading(false);
      onBusyChange(-1);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button variant="secondary" icon={<Download className="size-4" />} disabled={disabled || remaining > 0} busy={downloading} onClick={() => void download()}>
        {remaining > 0 ? `Try again in ${remaining}s` : downloading ? 'Preparing CSV' : label}
      </Button>
      {error ? (
        <Alert tone="error" requestId={error instanceof ApiError && error.status >= 500 ? error.requestId : undefined}>
          {error instanceof ApiError && error.isNetwork ? 'The download did not complete. Check your connection and try again.' : describeError(error)}
        </Alert>
      ) : null}
    </div>
  );
}
