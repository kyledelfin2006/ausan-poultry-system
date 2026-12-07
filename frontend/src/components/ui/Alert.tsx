/**
 * Page and form messages (ui-components.md §3 Banner and Form). Errors use role="alert"; info and warnings use
 * role="status" so screen readers are not interrupted.
 */
import type { ReactNode } from 'react';
import { CircleExclamationPoint, Info } from 'lucide-react';
import { AlertSprite } from '@/components/brand/Sprites';
import { cn } from '@/lib/cn';

const tones = {
  info: { box: 'bg-active-bg text-active-fg', icon: Info, role: 'status' },
  warning: { box: 'bg-low-bg text-low-fg', icon: AlertSprite, role: 'status' },
  error: { box: 'bg-error-bg text-error-fg', icon: CircleExclamationPoint, role: 'alert' },
} as const;

export interface AlertProps {
  tone: keyof typeof tones;
  children: ReactNode;
  /** Optional title in bold before the message. */
  title?: string;
  /** Request id to quote when reporting an unexpected error. */
  requestId?: string;
  /** Action such as a Try again button. */
  action?: ReactNode;
  className?: string;
}

/** A message with an icon and words, never colour alone. */
export function Alert({ tone, title, children, requestId, action, className }: AlertProps) {
  const { box, icon: Icon, role } = tones[tone];
  return (
    <div role={role} className={cn('flex items-start gap-3 rounded-[var(--radius-control)] px-4 py-3', box, className)}>
      <Icon aria-hidden className="mt-0.5 size-5 shrink-0" />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        <div>{children}</div>
        {requestId ? <p className="mt-1 text-sm">Reference: <span className="font-mono">{requestId}</span></p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
