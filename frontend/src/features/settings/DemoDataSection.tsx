/**
 * "Reset data to default", shown only in demo mode. Only the owner may reset; it wipes every record, restores the
 * demo accounts and sample data, and ends every session, so the UI signs out afterwards.
 */
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { RotateCcw } from 'lucide-react';
import { api, call } from '@/api/client';
import { ApiError, describeError } from '@/api/errors';
import { useSession } from '@/auth/session';
import { useDemo } from '@/features/demo/useDemo';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { TextField } from '@/components/ui/Field';

/** The word the owner types to confirm, so a stray click cannot wipe the data. */
const CONFIRM_WORD = 'RESET';

export function DemoDataSection() {
  const { enabled } = useDemo();
  const { can, endSession } = useSession();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const reset = useMutation({
    mutationFn: () => call(api.POST('/api/demo/reset')),
    // Users were recreated on the server, so this token no longer belongs to a session worth keeping.
    onSuccess: () => endSession('demo-reset'),
  });

  if (!enabled) return null;
  const canReset = can('MANAGE_USERS');

  const close = () => {
    setOpen(false);
    setTyped('');
    reset.reset();
  };

  return (
    <section aria-labelledby="demo-data" className="rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-[var(--shadow-card)] tablet:p-6">
      <h2 id="demo-data" className="text-xl">
        Demo data
      </h2>
      <p className="mt-2 max-w-prose text-muted">
        This server runs in demo mode with sample deliveries, stock and payments. Resetting restores the demo accounts and sample data and removes
        everything added since.
      </p>
      {canReset ? (
        <Button variant="danger" className="mt-4" icon={<RotateCcw className="size-5" />} onClick={() => setOpen(true)} aria-haspopup="dialog">
          Reset data to default
        </Button>
      ) : (
        <p className="mt-4 text-sm font-semibold text-muted">Only the owner can reset the demo data.</p>
      )}

      <ConfirmDialog
        open={open}
        title="Reset all data to the demo defaults?"
        confirmLabel="Reset all data"
        cancelLabel="Keep data"
        onConfirm={() => reset.mutate()}
        onCancel={close}
        busy={reset.isPending}
        confirmDisabled={typed.trim().toUpperCase() !== CONFIRM_WORD}
      >
        <p>
          Every delivery, stock movement, payment, expense, user and audit entry is deleted, and the demo accounts and sample data are restored. Everyone
          is signed out. <strong>This cannot be undone.</strong>
        </p>
        {reset.error ? (
          <Alert tone="error" requestId={reset.error instanceof ApiError && reset.error.status >= 500 ? reset.error.requestId : undefined}>
            {describeError(reset.error)}
          </Alert>
        ) : null}
        <TextField label={`Type ${CONFIRM_WORD} to confirm`} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} />
      </ConfirmDialog>
    </section>
  );
}
