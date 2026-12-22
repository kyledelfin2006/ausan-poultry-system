/**
 * Audit trail (owner only, read-only): who changed users, products, branches and packages, and who sold a delivery
 * away from a package's list price, newest first, with the
 * filters and page kept in the address. The server writes the summaries; they never contain secrets.
 */
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { api, call } from '@/api/client';
import type { AuditEntry, AuditPage as Entries } from '@/api/types';
import { useSession } from '@/auth/session';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { SelectField, TextField } from '@/components/ui/Field';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import { useUsers } from '@/features/users/queries';
import { formatDateTime, isCalendarDay } from '@/lib/dates';

const PAGE_SIZE = 20;

type EntityType = NonNullable<AuditEntry['entityType']>;

const entities: Record<EntityType, { one: string; many: string }> = {
  USER: { one: 'User', many: 'Users' },
  PRODUCT: { one: 'Product', many: 'Products' },
  BRANCH: { one: 'Branch', many: 'Branches' },
  PACKAGE: { one: 'Package', many: 'Packages' },
  DELIVERY: { one: 'Delivery', many: 'Delivery price overrides' },
};

const actions: Record<NonNullable<AuditEntry['action']>, string> = {
  CREATED: 'Added',
  UPDATED: 'Changed',
  PASSWORD_RESET: 'Password reset',
  PASSWORD_CHANGED: 'Password changed',
  SIGNED_OUT: 'Signed out',
  PRICE_OVERRIDDEN: 'Price overridden',
};

/** A positive whole number from the address, or undefined. */
function recordId(value: string | null): number | undefined {
  return value && /^[1-9]\d{0,14}$/.test(value) ? Number(value) : undefined;
}

export function AuditPage() {
  const [params, setParams] = useSearchParams();
  const { can } = useSession();
  const users = useUsers(can('MANAGE_USERS'));

  const rawType = params.get('entityType');
  const entityType = rawType && Object.hasOwn(entities, rawType) ? (rawType as EntityType) : undefined;
  const entityId = recordId(params.get('entityId'));
  const actorId = recordId(params.get('actorId'));
  const rawFrom = params.get('from');
  const rawTo = params.get('to');
  const from = isCalendarDay(rawFrom) ? rawFrom : undefined;
  const to = isCalendarDay(rawTo) ? rawTo : undefined;
  const page = Math.max(0, Math.floor(Number(params.get('page')) || 0));
  const rangeError = from && to && from > to ? 'The start date must be before or the same as the end date.' : undefined;
  const query = { entityType, entityId, actorId, from, to, page, size: PAGE_SIZE };
  const filtered = Boolean(entityType || entityId || actorId || from || to);

  const entries = useQuery({
    queryKey: ['audit', query],
    queryFn: () => call<Entries>(api.GET('/api/audit', { params: { query } })),
    enabled: !rangeError,
  });

  /** Changes filters; any change but paging goes back to the first page. */
  const update = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    if (!('page' in changes)) next.delete('page');
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace: true });
  };
  const clear = () => setParams({}, { replace: true });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Audit trail" description="Every change to users, products, branches and packages. Nothing here can be edited." />
      <section aria-label="Audit filters" className="grid gap-4 rounded-[var(--radius-card)] border border-border bg-surface p-4 tablet:grid-cols-2 tablet:p-6 desktop:grid-cols-4">
        <SelectField
          label="Record type"
          value={entityType ?? ''}
          options={[{ value: '', label: 'All records' }, ...Object.entries(entities).map(([value, name]) => ({ value, label: name.many }))]}
          // A record number only means something within its type.
          onChange={(event) => update({ entityType: event.target.value, entityId: undefined })}
        />
        <SelectField
          label="Changed by"
          value={actorId ?? ''}
          options={[{ value: '', label: 'Anyone' }, ...(users.data ?? []).map((u) => ({ value: u.id!, label: u.displayName ?? u.username ?? '' }))]}
          onChange={(event) => update({ actorId: event.target.value })}
        />
        <TextField label="From" type="date" value={from ?? ''} max={to} onChange={(event) => update({ from: event.target.value })} />
        <TextField label="To" type="date" value={to ?? ''} min={from} onChange={(event) => update({ to: event.target.value })} />
        {filtered ? (
          <div className="flex flex-wrap items-center gap-3 tablet:col-span-full">
            {entityId ? <span className="text-sm text-muted">Showing record #{entityId} only.</span> : null}
            <Button variant="ghost" size="sm" onClick={clear}>
              Clear filters
            </Button>
          </div>
        ) : null}
      </section>

      {rangeError ? (
        <Alert tone="error">{rangeError}</Alert>
      ) : (
        <section aria-label="Changes" className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-[var(--shadow-card)] tablet:p-6">
          {entries.isPending ? (
            <Skeleton label="Loading the audit trail" />
          ) : entries.isError ? (
            <ErrorState error={entries.error} onRetry={() => void entries.refetch()} />
          ) : entries.data.content.length === 0 ? (
            <EmptyState
              title={filtered ? 'No changes match these filters' : 'No changes yet'}
              action={
                filtered ? (
                  <Button variant="secondary" onClick={clear}>
                    Show every change
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <DataTable
                caption="Changes, newest first"
                rows={entries.data.content}
                rowKey={(e) => e.id ?? 0}
                columns={[
                  { key: 'when', header: 'When', cell: (e) => (e.occurredAt ? formatDateTime(e.occurredAt) : '—') },
                  { key: 'who', header: 'Who', cell: (e) => e.actorUsername ?? 'System' },
                  { key: 'record', header: 'Record', cell: (e) => `${e.entityType ? entities[e.entityType].one : 'Record'} #${e.entityId}` },
                  {
                    key: 'what',
                    header: 'What changed',
                    cell: (e) => (
                      <>
                        <span className="font-semibold">{e.action ? actions[e.action] : 'Changed'}</span>
                        <span className="block break-words">{e.summary}</span>
                      </>
                    ),
                  },
                  { key: 'request', header: 'Request id', cell: (e) => <span className="font-mono text-xs break-all text-muted">{e.requestId ?? '—'}</span> },
                ]}
              />
              <Pagination page={page} totalPages={entries.data.page.totalPages} onPage={(next) => update({ page: next ? String(next) : undefined })} />
            </>
          )}
        </section>
      )}
    </div>
  );
}
