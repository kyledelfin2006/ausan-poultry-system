/** Unknown address inside the app. */
import { PageHeader } from '@/components/layout/PageHeader';
import { EmptyState } from '@/components/ui/States';

export function NotFoundPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Page not found" />
      <EmptyState title="There is nothing at this address">Check the link, or use the menu to find the page.</EmptyState>
    </div>
  );
}
