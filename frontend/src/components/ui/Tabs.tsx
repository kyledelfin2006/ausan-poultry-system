/**
 * Tabs per the WAI-ARIA pattern (ui-components.md §3): arrow keys, Home and End move between tabs, only the selected
 * tab is in the tab order, and each panel is labelled by its tab.
 */
import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface TabItem {
  id: string;
  label: string;
  count?: number;
  panel: ReactNode;
}

export function Tabs({ label, items, selected, onSelect }: { label: string; items: TabItem[]; selected: string; onSelect: (id: string) => void }) {
  const base = useId();
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const index = Math.max(0, items.findIndex((t) => t.id === selected));

  const move = (event: KeyboardEvent) => {
    const last = items.length - 1;
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const target = items[(next + items.length) % items.length]!;
    onSelect(target.id);
    refs.current[target.id]?.focus();
  };

  const current = items[index];
  return (
    <div>
      <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border">
        {items.map((t) => {
          const isSelected = t.id === current?.id;
          return (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[t.id] = el;
              }}
              type="button"
              role="tab"
              id={`${base}-tab-${t.id}`}
              aria-selected={isSelected}
              aria-controls={`${base}-panel-${t.id}`}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onSelect(t.id)}
              onKeyDown={move}
              className={cn(
                '-mb-px min-h-11 border-b-4 px-3 tablet:px-4 font-semibold whitespace-nowrap',
                isSelected ? 'border-brand text-brand' : 'border-transparent text-muted hover:text-text',
              )}
            >
              {t.label}
              {t.count !== undefined ? <span className="ml-2 rounded-full bg-bg px-2 py-0.5 text-xs tabular">{t.count}</span> : null}
            </button>
          );
        })}
      </div>
      {current ? (
        <div role="tabpanel" id={`${base}-panel-${current.id}`} aria-labelledby={`${base}-tab-${current.id}`} className="pt-4">
          {current.panel}
        </div>
      ) : null}
    </div>
  );
}
