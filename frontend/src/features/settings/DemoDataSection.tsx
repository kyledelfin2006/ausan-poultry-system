/**
 * Demo data, shown only in demo mode, as a plain settings list of two rows (no cards, badges or checklists): each row
 * says what happens and has one compact button; the dialog it opens holds the full keeps/removes detail and the typed
 * confirmation. The destructive row is second and uses the outlined danger button.
 * - Reset data to default: wipes everything and restores the demo accounts and sample data.
 * - Clear all data: wipes everything and leaves an empty system (every quantity and amount at 0), keeping only what
 *   a fresh install has: the demo accounts, so someone can sign in, and the catalog.
 * Only the owner may do either. Both end every session, so the UI signs out and the sign-in page says what happened.
 */
import { useId, useState, type ReactNode } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Check, Eraser, Minus, RotateCcw } from 'lucide-react';
import { api, call } from '@/api/client';
import { ApiError, describeError } from '@/api/errors';
import { useSession } from '@/auth/session';
import type { EndReason } from '@/auth/tokenStore';
import { useDemo } from '@/features/demo/useDemo';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { TextField } from '@/components/ui/Field';

type Kind = 'reset' | 'clear';

interface ActionSpec {
  /** What the row is about, in the user's words; the button carries the action name. */
  rowTitle: string;
  summary: string;
  keeps: string[];
  removes: string[];
  button: string;
  /** The dialog's confirm button: names the effect, and differs from the card button that opens it. */
  confirmLabel: string;
  confirmTitle: string;
  confirmWord: string;
  path: '/api/demo/reset' | '/api/demo/clear';
  endReason: EndReason;
  tone: 'neutral' | 'danger';
  icon: ReactNode;
}

const actions: Record<Kind, ActionSpec> = {
  reset: {
    rowTitle: 'Start over with sample data',
    summary: 'Replaces everything with the original demo stock, deliveries and payments.',
    keeps: ['The two demo accounts', 'The catalog', 'Fresh sample data'],
    removes: ['Everything recorded since'],
    button: 'Reset data to default',
    confirmLabel: 'Reset all data',
    confirmTitle: 'Reset all data to the demo defaults?',
    confirmWord: 'RESET',
    path: '/api/demo/reset',
    endReason: 'demo-reset',
    tone: 'neutral',
    icon: <RotateCcw className="size-4 transition-transform duration-300 group-hover:-rotate-45 motion-reduce:transition-none" />,
  },
  clear: {
    rowTitle: 'Start from zero',
    summary: 'Removes every delivery, stock movement and payment, so quantities and amounts are 0. Accounts and catalog stay.',
    keeps: ['The two demo accounts', 'The catalog: products, branches, packages'],
    removes: ['All deliveries, stock, payments and expenses', 'The audit history'],
    button: 'Clear all data',
    confirmLabel: 'Clear everything',
    confirmTitle: 'Clear all data and start from zero?',
    confirmWord: 'CLEAR',
    path: '/api/demo/clear',
    endReason: 'demo-cleared',
    tone: 'danger',
    icon: <Eraser className="size-4 transition-transform duration-300 group-hover:-translate-x-0.5 group-hover:-rotate-12 motion-reduce:transition-none" />,
  },
};

export function DemoDataSection() {
  const { enabled } = useDemo();
  const { can, endSession } = useSession();
  const [open, setOpen] = useState<Kind | null>(null);
  const [typed, setTyped] = useState('');
  const run = useMutation({
    mutationFn: (kind: Kind) => call(api.POST(actions[kind].path)),
    // Accounts were recreated on the server, so this token no longer belongs to a session worth keeping.
    onSuccess: (_data, kind) => endSession(actions[kind].endReason),
  });

  if (!enabled) return null;
  const canRun = can('MANAGE_USERS');
  const spec = open ? actions[open] : null;

  const close = () => {
    setOpen(null);
    setTyped('');
    run.reset();
  };

  return (
    <section aria-labelledby="demo-data" className="rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-[var(--shadow-card)] tablet:p-6">
      <h2 id="demo-data" className="text-xl">
        Demo data
      </h2>
      <p className="mt-1 max-w-prose text-sm text-muted">This server runs in demo mode: every figure is sample data, not a real business record. Resetting or clearing signs everyone out.</p>

      {canRun ? (
        <ul className="mt-2 divide-y divide-border border-t border-border">
          {(Object.keys(actions) as Kind[]).map((kind) => (
            <ActionRow key={kind} spec={actions[kind]} disabled={run.isPending} onOpen={() => setOpen(kind)} />
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm font-semibold text-muted">Only the owner can reset or clear the demo data.</p>
      )}

      <ConfirmDialog
        open={spec !== null}
        title={spec?.confirmTitle ?? ''}
        confirmLabel={spec?.confirmLabel ?? ''}
        cancelLabel="Keep data"
        tone={spec?.tone === 'neutral' ? 'primary' : 'danger'}
        onConfirm={() => open && run.mutate(open)}
        onCancel={close}
        busy={run.isPending}
        confirmDisabled={!spec || typed.trim().toUpperCase() !== spec.confirmWord}
      >
        {spec ? (
          <>
            <KeepRemove spec={spec} />
            <p>
              Everyone is signed out. <strong>This cannot be undone.</strong>
            </p>
            {run.error ? (
              <Alert tone="error" requestId={run.error instanceof ApiError && run.error.status >= 500 ? run.error.requestId : undefined}>
                {describeError(run.error)}
              </Alert>
            ) : null}
            <TextField
              label={`Type ${spec.confirmWord} to confirm`}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
          </>
        ) : null}
      </ConfirmDialog>
    </section>
  );
}

/**
 * One action as a settings row: what happens on the left, a compact button on the right (stacked on phones). Rows
 * share one look; the destructive one differs only by its outlined danger button and its place second in the list,
 * so the rare action is less prominent without being hidden. The full keeps/removes detail lives in the dialog.
 */
function ActionRow({ spec, disabled, onOpen }: { spec: ActionSpec; disabled: boolean; onOpen: () => void }) {
  const descriptionId = useId();
  const danger = spec.tone === 'danger';
  return (
    <li className="flex flex-col gap-3 py-4 tablet:flex-row tablet:items-center tablet:justify-between tablet:gap-6">
      <div className="min-w-0">
        <h3 className="text-base">{spec.rowTitle}</h3>
        <p id={descriptionId} className="mt-0.5 max-w-prose text-sm text-muted">
          {spec.summary}
        </p>
      </div>
      <Button
        className="shrink-0 self-start tablet:self-auto"
        size="sm"
        variant={danger ? 'danger' : 'secondary'}
        icon={spec.icon}
        disabled={disabled}
        onClick={onOpen}
        aria-haspopup="dialog"
        aria-describedby={descriptionId}
      >
        {spec.button}
      </Button>
    </li>
  );
}

/** What an action keeps and removes, with a tick or a dash beside each line (not colour alone). */
function KeepRemove({ spec }: { spec: ActionSpec }) {
  return (
    <ul className="flex flex-col gap-1">
      {spec.keeps.map((k) => (
        <li key={k} className="flex items-start gap-2">
          <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-done-fg" />
          <span>
            <span className="sr-only">Keeps: </span>
            {k}
          </span>
        </li>
      ))}
      {spec.removes.map((r) => (
        <li key={r} className="flex items-start gap-2">
          <Minus aria-hidden className="mt-0.5 size-4 shrink-0 text-error-fg" />
          <span>
            <span className="sr-only">Removes: </span>
            {r}
          </span>
        </li>
      ))}
    </ul>
  );
}
