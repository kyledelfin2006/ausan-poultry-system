/**
 * Demo logins on the sign-in page, shown only when the server runs in demo mode. Each role is a card: an icon badge,
 * what the role can do, its credentials in labelled monospace chips (they wrap but never break inside a word, so a
 * password is never cut), and a button that fills the form. Signing in stays a deliberate click.
 */
import { ShieldCheck, Sparkles, UserRound } from 'lucide-react';
import type { DemoAccount } from '@/api/types';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { useDemo } from './useDemo';

const roles = {
  OWNER: { title: 'Owner', can: 'Everything, including cost, profit and resets', icon: ShieldCheck, badge: 'bg-error-bg text-brand' },
  ASSISTANT: { title: 'Assistant', can: 'Records purchases, deliveries and expenses', icon: UserRound, badge: 'bg-active-bg text-active-fg' },
} as const;

export function DemoAccounts({ onUse }: { onUse: (account: DemoAccount) => void }) {
  const { enabled, accounts } = useDemo();
  if (!enabled || accounts.length === 0) return null;
  return (
    <section
      aria-labelledby="demo-accounts"
      // The yolk edge marks the demo panel; it is decoration beside words, never the only signal (ui-design.md §4).
      className="mt-6 overflow-hidden rounded-[var(--radius-card)] border border-border border-l-4 border-l-accent bg-bg"
    >
      <div className="flex items-center gap-2 px-4 pt-4">
        <Sparkles aria-hidden className="size-4 text-low-fg" />
        <h2 id="demo-accounts" className="text-base">
          Demo accounts
        </h2>
        <span className="ml-auto rounded-full bg-low-bg px-2 py-0.5 text-xs font-semibold text-low-fg">Sample data</span>
      </div>
      <p className="px-4 pt-1 text-sm text-muted">Pick a role to fill in the form, then sign in.</p>
      <ul className="flex flex-col gap-2 p-3">
        {accounts.map((account) => {
          const role = roles[account.role === 'OWNER' ? 'OWNER' : 'ASSISTANT'];
          const Icon = role.icon;
          const label = account.role === 'OWNER' ? 'owner' : 'assistant';
          return (
            <li
              key={account.username}
              className="flex items-start gap-3 rounded-[var(--radius-control)] border border-border bg-surface p-3 transition-shadow duration-150 hover:shadow-[var(--shadow-card)]"
            >
              <span aria-hidden className={cn('inline-flex size-10 shrink-0 items-center justify-center rounded-full', role.badge)}>
                <Icon className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{role.title}</p>
                <p className="text-sm text-muted">{role.can}</p>
                <dl className="mt-2 flex flex-wrap gap-1.5 text-xs">
                  <Credential name="User" value={account.username} />
                  <Credential name="Password" value={account.password} />
                </dl>
                {/* Under the credentials, lined up with the text, so the card reads top to bottom at any width. */}
                <Button variant="secondary" size="sm" className="mt-3" onClick={() => onUse(account)}>
                  Use {label}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** A "Password demo-owner-pass" chip: the value is monospace and never broken mid-word. */
function Credential({ name, value }: { name: string; value: string }) {
  return (
    <div className="inline-flex items-center overflow-hidden rounded-full border border-border">
      <dt className="bg-bg px-2 py-0.5 font-semibold text-muted">{name}</dt>
      <dd className="px-2 py-0.5 font-mono whitespace-nowrap text-text">{value}</dd>
    </div>
  );
}
