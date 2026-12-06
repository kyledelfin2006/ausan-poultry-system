/** A single progress ring. The arc is geometry only; the words and amounts in and beside it are server values. */
import type { ReactNode } from 'react';

interface RingProps {
  /** The part, in the same unit as `whole`. Scaled to an angle only. */
  part: number;
  whole: number;
  /** Colour of the arc (a CSS value such as `var(--color-chart-collections)`). */
  color: string;
  /** Text read by screen readers in place of the picture. */
  label: string;
  children?: ReactNode;
}

/** A ring with content centred inside it. */
export function Ring({ part, whole, color, label, children }: RingProps) {
  const fraction = whole > 0 ? Math.max(0, Math.min(1, part / whole)) : 0;
  return (
    <div role="img" aria-label={label} className="relative size-32 shrink-0">
      <svg viewBox="0 0 36 36" aria-hidden className="size-full -rotate-90">
        <circle cx="18" cy="18" r="15.9155" fill="none" stroke="var(--color-border)" strokeWidth="4" />
        <circle cx="18" cy="18" r="15.9155" fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${fraction * 100} 100`} />
      </svg>
      <div aria-hidden className="absolute inset-0 grid place-content-center px-3 text-center">
        {children}
      </div>
    </div>
  );
}
