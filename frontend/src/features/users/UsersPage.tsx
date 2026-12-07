/**
 * Users (owner only): add accounts, change name, role and active, and reset a password. Accounts are deactivated,
 * never deleted. Your own password is changed in Settings, which asks for the current one.
 */
import { useState } from 'react';
import { Link } from 'react-router';
import { Plus } from 'lucide-react';
import type { User } from '@/api/types';
import { useSession } from '@/auth/session';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/Alert';
import { Button, buttonStyles } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { ErrorState, Skeleton } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useUsers } from './queries';
import { AddUserForm, EditUserForm, ResetPasswordForm } from './UserForms';

type Open = { kind: 'add' } | { kind: 'edit' | 'password'; user: User };

export function UsersPage() {
  const { me, can } = useSession();
  const users = useUsers();
  const [open, setOpen] = useState<Open | null>(null);
  const [saved, setSaved] = useState('');
  const show = (next: Open) => {
    setSaved('');
    setOpen(next);
  };
  const form = {
    onClose: () => setOpen(null),
    onSaved: (message: string) => {
      setOpen(null);
      setSaved(message);
    },
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Users" description="Who can sign in, and what they may do." />
      {saved ? <Alert tone="info">{saved}</Alert> : null}
      <section aria-label="Accounts" className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-[var(--shadow-card)] tablet:p-6">
        <Button className="self-start" icon={<Plus className="size-5" />} onClick={() => show({ kind: 'add' })}>
          Add user
        </Button>
        {users.isPending ? (
          <Skeleton label="Loading users" />
        ) : users.isError ? (
          <ErrorState error={users.error} onRetry={() => void users.refetch()} />
        ) : (
          <DataTable
            caption="User accounts"
            rows={users.data}
            rowKey={(u) => u.id ?? u.username ?? ''}
            columns={[
              {
                key: 'name',
                header: 'Name',
                cell: (u) => (
                  <>
                    {u.displayName}
                    {u.id === me?.id ? <span className="font-normal text-muted"> (you)</span> : null}
                    <span className="block font-mono text-sm font-normal text-muted">{u.username}</span>
                  </>
                ),
              },
              { key: 'role', header: 'Role', cell: (u) => (u.role === 'OWNER' ? 'Owner' : 'Assistant') },
              {
                key: 'status',
                header: 'Status',
                cell: (u) => (
                  <>
                    {u.active === false ? <StatusBadge tone="cancelled">Inactive</StatusBadge> : <StatusBadge tone="done">Active</StatusBadge>}
                    {u.mustChangePassword ? <span className="block text-sm text-muted">Must change password</span> : null}
                  </>
                ),
              },
              {
                key: 'actions',
                header: 'Actions',
                cell: (u) => (
                  <span className="flex flex-wrap justify-end gap-2 tablet:justify-start">
                    <Button variant="secondary" size="sm" aria-label={`Edit ${u.displayName}`} onClick={() => show({ kind: 'edit', user: u })}>
                      Edit
                    </Button>
                    {u.id === me?.id ? (
                      <Link to="/settings" className={buttonStyles({ variant: 'ghost', size: 'sm' })}>
                        Change my password
                      </Link>
                    ) : (
                      <Button variant="ghost" size="sm" aria-label={`Reset password for ${u.displayName}`} onClick={() => show({ kind: 'password', user: u })}>
                        Reset password
                      </Button>
                    )}
                    {can('VIEW_AUDIT_LOG') ? (
                      <Link to={`/audit?entityType=USER&entityId=${u.id}`} className={buttonStyles({ variant: 'ghost', size: 'sm' })} aria-label={`History of ${u.displayName}`}>
                        History
                      </Link>
                    ) : null}
                  </span>
                ),
              },
            ]}
          />
        )}
      </section>
      {open?.kind === 'add' ? <AddUserForm {...form} /> : null}
      {open?.kind === 'edit' ? <EditUserForm user={open.user} self={open.user.id === me?.id} {...form} /> : null}
      {open?.kind === 'password' ? <ResetPasswordForm user={open.user} {...form} /> : null}
    </div>
  );
}
