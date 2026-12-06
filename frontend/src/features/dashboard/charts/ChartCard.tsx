/** The shared frame of a dashboard card: one question as the title, one link, and room for the chart. */
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { cn } from '@/lib/cn';

interface ChartCardProps {
  /** Id of the card heading, so the section is named for screen readers. */
  id: string;
  title: string;
  /** Optional "view all" style link placed beside the title. */
  link?: { to: string; label: string };
  /** Optional control (for example a range switch) placed beside the title instead of a link. */
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** A bordered card with a heading row. Loading, error and empty states are the child's job. */
export function ChartCard({ id, title, link, aside, className, children }: ChartCardProps) {
  return (
    <section
      aria-labelledby={id}
      className={cn('min-w-0 rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-[var(--shadow-card)] tablet:p-5', className)}
    >
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={id} className="text-lg">
          {title}
        </h2>
        {aside}
        {link ? (
          <Link to={link.to} className="text-sm font-semibold text-brand underline underline-offset-4">
            {link.label}
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}
