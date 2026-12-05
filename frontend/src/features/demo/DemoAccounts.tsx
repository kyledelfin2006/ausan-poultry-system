/**
 * Demo logins on the sign-in page, shown only when the server runs in demo mode. Styled in the sign-in page's brand
 * red: a red edge and header, and one compact row per role with a red badge, what the role can do, its credentials
 * in labelled monospace chips (they wrap but never break inside a word), and a button that fills the form. Signing
 * in stays a deliberate click.
 */
import { ShieldCheck, Sparkles, UserRound } from 'lucide-react';
import type { DemoAccount } from '@/api/types';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { useDemo } from './useDemo';

const roles = {
  // Owner gets the solid brand badge, assistant the soft one: same family, still told apart (and by the words).
  OWNER: { title: 'Owner', can: 'Everything, incl. cost and profit', icon: ShieldCheck, badge: 'bg-brand text-on-brand' },
  ASSISTANT: { title: 'Assistant', can: 'Purchases, deliveries, expenses', icon: UserRound, badge: 'bg-error-bg text-brand' },
} as const;

export function DemoAccounts({ onUse }: { onUse: (account: DemoAccount) => void }) {
  const { enabled, accounts } = useDemo();
  if (!enabled || accounts.length === 0) return null;
  return (
    <section aria-labelledby="demo-accounts" className="mt-6 overflow-hidden rounded-[var(--radius-card)] border border-error-bg border-l-4 border-l-brand bg-surface">
      <div className="flex items-center gap-2 border-b border-error-bg bg-error-bg/60 px-3 py-2">
        <Sparkles aria-hidden className="size-4 text-brand" />
        <h2 id="demo-accounts" className="text-sm text-brand">
          Demo accounts
        </h2>
        <span className="ml-auto rounded-full border border-brand/30 bg-surface px-2 py-0.5 text-xs font-semibold text-brand">Sample data</span>
      </div>
      <ul className="divide-y divide-border">
        {accounts.map((account) => {
          const role = roles[account.role === 'OWNER' ? 'OWNER' : 'ASSISTANT'];
          const Icon = role.icon;
          const label = account.role === 'OWNER' ? 'owner' : 'assistant';
          return (
            <li key={account.username} className="flex flex-col gap-2 px-3 py-3">
              <div className="flex items-center gap-2.5">
                <span aria-hidden className={cn('inline-flex size-8 shrink-0 items-center justify-center rounded-full', role.badge)}>
                  <Icon className="size-4" />
                </span>
                <div className="min-w-0 flex-1 leading-tight">
                  <p className="text-sm font-semibold">{role.title}</p>
                  <p className="text-xs text-muted">{role.can}</p>
                </div>
                {/* 36 px to look compact; the ::after margin keeps the 44 px touch target (ui-design.md §5). */}
                <Button variant="secondary" size="sm" className="relative min-h-9 shrink-0 border-brand/40 px-2.5 text-brand after:absolute after:-inset-1 after:content-['']" onClick={() => onUse(account)}>
                  Use {label}
                </Button>
              </div>
              <dl className="flex flex-wrap gap-1.5 pl-[42px] text-xs">
                <Credential name="User" value={account.username} />
                <Credential name="Password" value={account.password} />
              </dl>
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
    <div className="inline-flex items-center overflow-hidden rounded-full border border-error-bg">
      <dt className="bg-error-bg px-2 py-0.5 font-semibold text-brand">{name}</dt>
      <dd className="px-2 py-0.5 font-mono whitespace-nowrap text-text">{value}</dd>
    </div>
  );
}
