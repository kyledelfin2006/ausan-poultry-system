/** Demo logins on the sign-in page, shown only when the server runs in demo mode. */
import { useDemo } from './useDemo';
import type { DemoAccount } from '@/api/types';

export function DemoAccounts({ onUse }: { onUse: (account: DemoAccount) => void }) {
  const { enabled, accounts } = useDemo();
  if (!enabled || accounts.length === 0) return null;
  return (
    <section aria-labelledby="demo-accounts" className="mt-6 rounded-[var(--radius-control)] border border-border bg-bg p-4">
      <h2 id="demo-accounts" className="text-base">
        Demo accounts
      </h2>
      <p className="mt-1 text-sm text-muted">This server runs with sample data. Pick an account to fill in the form.</p>
      <ul className="mt-3 flex flex-col gap-2">
        {accounts.map((account) => (
          // The button drops below the credentials when both do not fit on one line (phones).
          <li key={account.username} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <span className="min-w-0 flex-[1_1_11rem] text-sm">
              <span className="font-semibold">{account.role === 'OWNER' ? 'Owner' : 'Assistant'}</span>
              {/* Credentials wrap between username and password, never inside one: a cut-off password is useless. */}
              <span className="block font-mono text-muted">
                <span className="whitespace-nowrap">{account.username}</span> / <span className="whitespace-nowrap">{account.password}</span>
              </span>
            </span>
            <button
              type="button"
              onClick={() => onUse(account)}
              className="inline-flex min-h-11 shrink-0 items-center rounded-[var(--radius-control)] border border-border-strong bg-surface px-3 text-sm font-semibold hover:bg-bg"
            >
              Use {account.role === 'OWNER' ? 'owner' : 'assistant'}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
