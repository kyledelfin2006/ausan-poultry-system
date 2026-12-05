/**
 * Demo data, shown only in demo mode: two actions from one design family. Same card, icon badge, keep/remove lines and
 * typed confirmation; told apart by tone, neutral for restoring, destructive for clearing.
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
import { cn } from '@/lib/cn';

type Kind = 'reset' | 'clear';

interface ActionSpec {
  title: string;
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
    title: 'Reset data to default',
    summary: 'Start the demo over with its sample stock, deliveries and payments.',
    keeps: ['The two demo accounts', 'The catalog', 'Fresh sample data'],
    removes: ['Everything recorded since'],
    button: 'Reset data to default',
    confirmLabel: 'Reset all data',
    confirmTitle: 'Reset all data to the demo defaults?',
    confirmWord: 'RESET',
    path: '/api/demo/reset',
    endReason: 'demo-reset',
    tone: 'neutral',
    icon: <RotateCcw className="size-5 transition-transform duration-300 group-hover:-rotate-45 motion-reduce:transition-none" />,
  },
  clear: {
    title: 'Clear all data',
    summary: 'Empty the system: every stock quantity and money amount becomes 0.',
    keeps: ['The two demo accounts', 'The catalog: products, branches, packages'],
    removes: ['All deliveries, stock, payments and expenses', 'The audit history'],
    button: 'Clear all data',
    confirmLabel: 'Clear everything',
    confirmTitle: 'Clear all data and start from zero?',
    confirmWord: 'CLEAR',
    path: '/api/demo/clear',
    endReason: 'demo-cleared',
    tone: 'danger',
    icon: <Eraser className="size-5 transition-transform duration-300 group-hover:-translate-x-0.5 group-hover:-rotate-12 motion-reduce:transition-none" />,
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
      <p className="mt-1 max-w-prose text-muted">This server runs in demo mode. Start over with sample data, or empty it to try the system from zero.</p>

      {canRun ? (
        <div className="mt-4 grid gap-4 tablet:grid-cols-2">
          {(Object.keys(actions) as Kind[]).map((kind) => (
            <ActionCard key={kind} spec={actions[kind]} disabled={run.isPending} onOpen={() => setOpen(kind)} />
          ))}
        </div>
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

/** One action as a card: icon badge, title, summary, what it keeps and removes, and its button. */
function ActionCard({ spec, disabled, onOpen }: { spec: ActionSpec; disabled: boolean; onOpen: () => void }) {
  const descriptionId = useId();
  const danger = spec.tone === 'danger';
  return (
    <div
      className={cn(
        'flex flex-col gap-3 rounded-[var(--radius-card)] border bg-surface p-4 transition-shadow duration-150 hover:shadow-[var(--shadow-menu)]',
        // The tone shows in the top edge and the badge; the words and icon say the same, so colour is never alone.
        danger ? 'border-t-4 border-error-fg/40 border-t-error-fg' : 'border-t-4 border-border border-t-active-fg',
      )}
    >
      <div className="flex items-start gap-3">
        <span aria-hidden className={cn('inline-flex size-10 shrink-0 items-center justify-center rounded-full', danger ? 'bg-error-bg text-error-fg' : 'bg-active-bg text-active-fg')}>
          {danger ? <Eraser className="size-5" /> : <RotateCcw className="size-5" />}
        </span>
        <div className="min-w-0">
          <h3 className="text-lg">{spec.title}</h3>
          <p id={descriptionId} className="text-sm text-muted">
            {spec.summary}
          </p>
        </div>
      </div>
      <KeepRemove spec={spec} compact />
      <Button
        className="mt-auto"
        block
        variant={danger ? 'danger' : 'secondary'}
        icon={spec.icon}
        disabled={disabled}
        onClick={onOpen}
        aria-haspopup="dialog"
        aria-describedby={descriptionId}
        title={spec.summary}
      >
        {spec.button}
      </Button>
    </div>
  );
}

/** What an action keeps and removes, with a tick or a dash beside each line (not colour alone). */
function KeepRemove({ spec, compact = false }: { spec: ActionSpec; compact?: boolean }) {
  return (
    <ul className={cn('flex flex-col gap-1', compact ? 'text-sm' : 'text-base')}>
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
