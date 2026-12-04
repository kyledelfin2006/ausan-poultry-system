/**
 * Modal sheet on the native <dialog> element: the browser traps focus, closes on Escape and makes the page
 * behind inert. On phones it slides from the bottom; elsewhere it is a centred dialog (ui-components.md §2-3).
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      opener.current = document.activeElement;
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    // The backdrop click is a mouse-only convenience; Escape and the Close button are the keyboard routes.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={ref}
      aria-labelledby="sheet-title"
      onClose={() => {
        onClose();
        // Focus goes back to whatever opened the sheet.
        if (opener.current instanceof HTMLElement) opener.current.focus();
      }}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(event) => event.target === ref.current && ref.current?.close()}
      className="m-0 mt-auto w-full max-w-none rounded-t-[var(--radius-card)] bg-surface p-0 text-text shadow-[var(--shadow-dialog)] backdrop:bg-black/40 tablet:m-auto tablet:max-w-md tablet:rounded-[var(--radius-card)]"
    >
      <div className="flex items-center justify-between border-b border-border px-4 py-2">
        <h2 id="sheet-title" className="text-lg">
          {title}
        </h2>
        <button type="button" onClick={() => ref.current?.close()} aria-label="Close" className="inline-flex size-11 items-center justify-center rounded-[var(--radius-control)] hover:bg-bg">
          <X aria-hidden className="size-5" />
        </button>
      </div>
      <div className="p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">{children}</div>
    </dialog>
  );
}
