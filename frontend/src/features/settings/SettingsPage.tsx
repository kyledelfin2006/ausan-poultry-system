/**
 * Settings: your profile, password and sign-out, and in demo mode the owner's "Reset data to default".
 */
import { Link } from 'react-router';
import { KeyRound, LogOut } from 'lucide-react';
import { useSession } from '@/auth/session';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, buttonStyles } from '@/components/ui/Button';
import { formatTime } from '@/lib/dates';
import { DemoDataSection } from './DemoDataSection';

export function SettingsPage() {
  const { me, expiresAt, signOut } = useSession();
  if (!me) return null;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" />
      <section aria-labelledby="profile" className="rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-[var(--shadow-card)] tablet:p-6">
        <h2 id="profile" className="text-xl">
          Profile
        </h2>
        <dl className="mt-4 grid gap-x-6 gap-y-3 tablet:grid-cols-[max-content_1fr]">
          <dt className="text-sm font-semibold text-muted">Name</dt>
          <dd>{me.displayName}</dd>
          <dt className="text-sm font-semibold text-muted">Username</dt>
          <dd>{me.username}</dd>
          <dt className="text-sm font-semibold text-muted">Role</dt>
          <dd>{me.role === 'OWNER' ? 'Owner: everything, including cost and profit' : 'Assistant: records purchases, deliveries and expenses'}</dd>
          {expiresAt ? (
            <>
              <dt className="text-sm font-semibold text-muted">Session ends</dt>
              <dd>{formatTime(expiresAt)}</dd>
            </>
          ) : null}
        </dl>
      </section>

      <section aria-labelledby="security" className="rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-[var(--shadow-card)] tablet:p-6">
        <h2 id="security" className="text-xl">
          Password and sessions
        </h2>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link to="/change-password" className={buttonStyles({ variant: 'secondary' })}>
            <KeyRound aria-hidden className="size-5" />
            Change password
          </Link>
          <Button variant="ghost" icon={<LogOut className="size-5" />} onClick={() => void signOut()}>
            Sign out on every device
          </Button>
        </div>
      </section>

      <DemoDataSection />
    </div>
  );
}
