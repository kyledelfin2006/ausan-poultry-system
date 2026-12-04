/**
 * Labelled text inputs per ui-components.md §3: a visible label, help and error linked by aria-describedby,
 * error shown with an icon and words, 16 px text so phones do not zoom.
 */
import { useId, useState, type InputHTMLAttributes, type Ref } from 'react';
import { CircleExclamationPoint, Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string;
  /** Extra guidance under the input. */
  help?: string;
  /** Error message; sets aria-invalid. */
  error?: string;
  ref?: Ref<HTMLInputElement>;
}

const inputClass =
  'block min-h-11 w-full rounded-[var(--radius-control)] border border-border-strong bg-surface px-3 text-base text-text placeholder:text-muted disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-error-fg';

/** A labelled single-line input. */
export function TextField({ label, help, error, className, ref, ...input }: TextFieldProps) {
  const id = useId();
  const helpId = help ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label htmlFor={id} className="text-sm font-semibold text-text">
        {label}
      </label>
      <input
        id={id}
        ref={ref}
        className={inputClass}
        aria-invalid={error ? true : undefined}
        aria-describedby={[helpId, errorId].filter(Boolean).join(' ') || undefined}
        {...input}
      />
      {help ? (
        <p id={helpId} className="text-sm text-muted">
          {help}
        </p>
      ) : null}
      <FieldError id={errorId} message={error} />
    </div>
  );
}

/** A password input with a show/hide toggle. */
export function PasswordField({ label, help, error, className, ref, ...input }: TextFieldProps) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const helpId = help ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label htmlFor={id} className="text-sm font-semibold text-text">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          ref={ref}
          type={shown ? 'text' : 'password'}
          className={cn(inputClass, 'pr-12')}
          aria-invalid={error ? true : undefined}
          aria-describedby={[helpId, errorId].filter(Boolean).join(' ') || undefined}
          {...input}
        />
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-r-[var(--radius-control)] text-muted hover:text-text"
          aria-label={shown ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={shown}
          aria-controls={id}
        >
          {shown ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
        </button>
      </div>
      {help ? (
        <p id={helpId} className="text-sm text-muted">
          {help}
        </p>
      ) : null}
      <FieldError id={errorId} message={error} />
    </div>
  );
}

function FieldError({ id, message }: { id: string | undefined; message: string | undefined }) {
  if (!message) return null;
  return (
    <p id={id} className="flex items-start gap-1 text-sm font-semibold text-error-fg">
      <CircleExclamationPoint aria-hidden className="mt-0.5 size-4 shrink-0" />
      {message}
    </p>
  );
}
