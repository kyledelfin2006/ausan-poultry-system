/**
 * Button per ui-components.md §3: four variants, busy state with spinner, 44 px touch target.
 *
 * Interaction states (design-skills interaction-design state table): hover deepens the fill (solid buttons also lift
 * with a soft shadow); pressed is a depressed appearance with a scale reduction: 97 % in 100 ms with an inner shadow
 * and a deeper fill, released in 150 ms; focus is the global 2 px ring; disabled is 40 % opacity with no pointer
 * events; busy never reacts. Under prefers-reduced-motion there is no scaling, and the fill and shadow still show it.
 */
import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { LoaderCircle } from 'lucide-react';
import { cn } from '@/lib/cn';

export const buttonStyles = cva(
  [
    'group inline-flex min-h-11 select-none items-center justify-center gap-2 rounded-[var(--radius-control)] px-4 font-semibold whitespace-nowrap',
    'transition-[color,background-color,box-shadow,scale] duration-150 ease-out',
    // Pressed: depressed (inner shadow) and slightly smaller, 100 ms in so it feels immediate; released in 150 ms.
    'not-disabled:active:scale-[0.97] not-disabled:active:shadow-[var(--shadow-pressed)] not-disabled:active:duration-100 motion-reduce:not-disabled:active:scale-100',
    'disabled:pointer-events-none disabled:opacity-40',
  ].join(' '),
  {
    variants: {
      variant: {
        primary:
          'bg-brand text-on-brand not-disabled:hover:bg-brand-hover not-disabled:hover:shadow-[var(--shadow-raised)] not-disabled:active:bg-[#5e0006] not-disabled:active:shadow-[var(--shadow-pressed)]',
        secondary: 'border border-border-strong bg-surface text-text not-disabled:hover:bg-bg not-disabled:active:bg-border',
        ghost: 'text-text not-disabled:hover:bg-border/60 not-disabled:active:bg-border',
        // Destructive actions are outlined, never solid red, because red is also the brand (ui-design.md §4).
        danger: 'border border-error-fg bg-surface text-error-fg not-disabled:hover:bg-error-bg not-disabled:active:bg-[var(--color-error-pressed)]',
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
  ref?: Ref<HTMLButtonElement>;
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
