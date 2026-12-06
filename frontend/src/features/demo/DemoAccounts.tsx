/**
 * Demo sign-in on the sign-in page, shown only in demo mode. Below the form, after an "or try the demo" divider, one
 * row per role. The whole row is the trigger: it fills the form with that role's public credentials and signs in, so
 * trying the demo is one click (no "fill, then press Sign in" excise). The credentials stay visible as plain text for
 * anyone who prefers to type them. Deliberately quiet: no icons, badges or pills; red appears only where the user acts
 * (hover, focus, the arrow).
 */
import { useId } from 'react';
import { ArrowRight, LoaderCircle } from 'lucide-react';
import type { DemoAccount } from '@/api/types';
import { cn } from '@/lib/cn';
import { useDemo } from './useDemo';

const roles = {
  OWNER: { title: 'Owner', can: 'Sees everything, including cost and profit' },
  ASSISTANT: { title: 'Assistant', can: 'Records purchases, deliveries and expenses' },
} as const;

export interface DemoAccountsProps {
  /** Fills the form with the account and signs in. */
  onSignIn: (account: DemoAccount) => void;
  /** The account being signed in, if any: its row shows progress and every row waits. */
  busyUsername?: string;
  /** True while sign-in is paused (429 countdown). */
  disabled?: boolean;
}

export function DemoAccounts({ onSignIn, busyUsername, disabled = false }: DemoAccountsProps) {
  const { enabled, accounts } = useDemo();
  const noteId = useId();
  if (!enabled || accounts.length === 0) return null;
  return (
    <section aria-labelledby="demo-accounts" className="mt-6">
      <div className="flex items-center gap-3 text-sm text-muted">
        <span aria-hidden className="h-px flex-1 bg-border" />
        <h2 id="demo-accounts" className="text-sm font-semibold text-muted">
          Or try the demo
        </h2>
        <span aria-hidden className="h-px flex-1 bg-border" />
      </div>
      <ul className="mt-3 flex flex-col gap-2">
        {accounts.map((account) => {
          const role = roles[account.role === 'OWNER' ? 'OWNER' : 'ASSISTANT'];
          const busy = busyUsername === account.username;
          const detailsId = `${noteId}-${account.username}`;
          return (
            <li key={account.username}>
              <button
                type="button"
                onClick={() => onSignIn(account)}
                disabled={disabled || busyUsername !== undefined}
                aria-busy={busy || undefined}
                // A short name for screen readers; what the role can do, its credentials and the note are the description.
                aria-label={`Sign in as ${role.title}`}
                aria-describedby={`${detailsId} ${noteId}`}
                className={cn(
                  'group flex min-h-11 w-full items-center gap-3 rounded-[var(--radius-control)] border border-border bg-surface px-3 py-2.5 text-left',
                  'transition-[border-color,background-color,box-shadow,scale] duration-150 ease-out',
                  'not-disabled:hover:border-brand not-disabled:hover:bg-error-bg/40',
                  // Pressed: depressed and a touch smaller; a wide row needs less scale than a button to read as pressed.
                  'not-disabled:active:scale-[0.99] not-disabled:active:border-brand not-disabled:active:bg-error-bg not-disabled:active:shadow-[var(--shadow-pressed)] not-disabled:active:duration-100 motion-reduce:not-disabled:active:scale-100',
                  'disabled:pointer-events-none disabled:opacity-40',
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">Sign in as {role.title}</span>
                  <span id={detailsId} className="block">
                    <span className="block text-sm text-muted">{role.can}</span>
                    {/* Plain text, wrapping only between the two values, so neither is ever cut. */}
                    <span className="mt-1 block font-mono text-xs text-muted">
                      <span className="whitespace-nowrap">{account.username}</span> · <span className="whitespace-nowrap">{account.password}</span>
                    </span>
                  </span>
                </span>
                {busy ? (
                  <LoaderCircle aria-hidden className="size-5 shrink-0 animate-spin text-brand" />
                ) : (
                  <ArrowRight
                    aria-hidden
                    className="size-5 shrink-0 text-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-brand motion-reduce:transition-none"
                  />
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <p id={noteId} className="mt-2 text-xs text-muted">
        Sample data with public passwords. The owner can reset it in Settings.
      </p>
    </section>
  );
}
