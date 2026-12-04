/** Button per ui-components.md §3: four variants, busy state with spinner, 44 px touch target. */
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { LoaderCircle } from 'lucide-react';
import { cn } from '@/lib/cn';

export const buttonStyles = cva(
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-control)] px-4 font-semibold whitespace-nowrap transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50',
  {
    variants: {
      variant: {
        primary: 'bg-brand text-on-brand hover:bg-brand-hover active:bg-brand-hover',
        secondary: 'border border-border-strong bg-surface text-text hover:bg-bg',
        ghost: 'text-text hover:bg-border/60',
        // Destructive actions are outlined, never solid red, because red is also the brand (ui-design.md §4).
        danger: 'border border-error-fg bg-surface text-error-fg hover:bg-error-bg',
      },
      size: { md: 'text-base', sm: 'min-h-11 px-3 text-sm' },
      block: { true: 'w-full' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonStyles> {
  /** Shows a spinner, sets aria-busy and blocks clicks while an action runs. */
  busy?: boolean;
  /** Icon shown before the label; hidden from screen readers. */
  icon?: ReactNode;
}

/** A button; defaults to type="button" so it never submits a form by accident. */
export function Button({ variant, size, block, busy = false, icon, className, children, disabled, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(buttonStyles({ variant, size, block }), className)}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...rest}
    >
      {busy ? <LoaderCircle aria-hidden className="size-5 animate-spin" /> : icon ? <span aria-hidden className="inline-flex">{icon}</span> : null}
      {children}
    </button>
  );
}
