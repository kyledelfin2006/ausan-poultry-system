/**
 * The page's one h1 and its primary action (ui-components.md §3). It also sets the tab title, and the h1 is the
 * focus target after navigation (see RouteFocus).
 */
import { useEffect, type ReactNode } from 'react';

export const PAGE_TITLE_ID = 'page-title';

export function PageHeader({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) {
  useEffect(() => {
    document.title = `${title} - Ausan`;
  }, [title]);
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 id={PAGE_TITLE_ID} tabIndex={-1} className="text-2xl outline-none desktop:text-[2rem]">
          {title}
        </h1>
        {description ? <p className="mt-1 text-muted">{description}</p> : null}
      </div>
      {/* On phones the primary action lives in the (+) menu, so it is shown from tablet width up. */}
      {action ? <div className="hidden tablet:block">{action}</div> : null}
    </header>
  );
}
