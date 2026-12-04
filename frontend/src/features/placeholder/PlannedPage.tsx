/** Stand-in for a screen of a later phase, so navigation is complete and honest about what exists. */
import { PageHeader } from '@/components/layout/PageHeader';
import { EmptyState } from '@/components/ui/States';

export function PlannedPage({ title, phase, summary }: { title: string; phase: number; summary: string }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={title} />
      <div className="rounded-[var(--radius-card)] border border-border bg-surface shadow-[var(--shadow-card)]">
        <EmptyState title="Not built yet">
          {summary} This screen arrives in phase {phase} of the UI plan.
        </EmptyState>
      </div>
    </div>
  );
}

/** Unknown address inside the app. */
export function NotFoundPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Page not found" />
      <EmptyState title="There is nothing at this address">Check the link, or use the menu to find the page.</EmptyState>
    </div>
  );
}
