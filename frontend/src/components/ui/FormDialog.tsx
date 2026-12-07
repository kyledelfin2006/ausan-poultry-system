/**
 * A small form in a native modal dialog: focus is trapped, Escape and Cancel close it unless a save is running, and
 * focus returns to the button that opened it. Mount it only while it is open, so every opening starts clean.
 */
import { useEffect, useId, useRef, type FormEventHandler, type ReactNode } from 'react';
import { ApiError, describeError } from '@/api/errors';
import { Alert } from './Alert';
import { Button } from './Button';

export interface FormDialogProps {
  title: string;
  submitLabel: string;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onClose: () => void;
  busy: boolean;
  /** A failure that is not already shown on a field. */
  error?: unknown;
  children: ReactNode;
  /** A secondary action beside Cancel, such as removing the value being edited. */
  extra?: ReactNode;
}

export function FormDialog({ title, submitLabel, onSubmit, onClose, busy, error, children, extra }: FormDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      dialog?.close();
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // Escape must not abandon a save that is already running.
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(32rem,calc(100%-2rem))] overflow-y-auto rounded-[var(--radius-card)] bg-surface p-0 text-text shadow-[var(--shadow-dialog)] backdrop:bg-black/40"
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4 p-4 tablet:p-6">
        <h2 id={titleId} className="text-xl">
          {title}
        </h2>
        {error ? (
          <Alert tone="error" requestId={error instanceof ApiError && error.status >= 500 ? error.requestId : undefined}>
            {describeError(error)}
          </Alert>
        ) : null}
        {children}
        <div className="flex flex-col-reverse gap-3 tablet:flex-row tablet:items-center tablet:justify-end">
          {extra ? <div className="flex flex-col tablet:mr-auto">{extra}</div> : null}
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" busy={busy}>
            {submitLabel}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
