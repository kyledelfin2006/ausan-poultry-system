/**
 * A required choice shown as cards (a native radio group, so arrow keys and screen readers work as usual). Used where
 * the choice decides which fields follow, such as the stock movement type.
 */
import { useId, type ReactNode } from 'react';
import { CircleExclamationPoint } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface Choice<T extends string> {
  value: T;
  label: string;
  description: string;
  icon?: ReactNode;
}

export interface ChoiceCardsProps<T extends string> {
  legend: string;
  name: string;
  choices: Choice<T>[];
  value: T | undefined;
  onChange: (value: T) => void;
  error?: string;
}

export function ChoiceCards<T extends string>({ legend, name, choices, value, onChange, error }: ChoiceCardsProps<T>) {
  const errorId = useId();
  return (
    <fieldset aria-describedby={error ? errorId : undefined} aria-invalid={error ? true : undefined}>
      <legend className="mb-2 text-sm font-semibold text-text">{legend}</legend>
      <div className="grid gap-2 tablet:grid-cols-2 desktop:grid-cols-3">
        {choices.map((c) => {
          const checked = c.value === value;
          return (
            <label
              key={c.value}
              className={cn(
                'flex min-h-11 cursor-pointer items-start gap-3 rounded-[var(--radius-control)] border bg-surface p-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus',
                // Selected: brand border plus a filled radio, never colour alone.
                checked ? 'border-2 border-brand bg-error-bg/40' : 'border-border-strong hover:bg-bg',
              )}
            >
              <input
                type="radio"
                name={name}
                value={c.value}
                checked={checked}
                onChange={() => onChange(c.value)}
                className="mt-1 size-4 shrink-0 accent-[var(--color-brand)] focus-visible:outline-none"
              />
              <span className="min-w-0">
                <span className="flex items-center gap-2 font-semibold">
                  {c.icon ? <span aria-hidden className="text-muted">{c.icon}</span> : null}
                  {c.label}
                </span>
                <span className="mt-0.5 block text-sm text-muted">{c.description}</span>
              </span>
            </label>
          );
        })}
      </div>
      {error ? (
        <p id={errorId} className="mt-1 flex items-start gap-1 text-sm font-semibold text-error-fg">
          <CircleExclamationPoint aria-hidden className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
