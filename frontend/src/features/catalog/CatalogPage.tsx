/**
 * Catalog: products, packages with their fixed contents, and branches. Users who may manage the catalog add and edit
 * here; others see no controls. Inactive records are listed and marked, never hidden.
 */
import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { Plus } from 'lucide-react';
import { useSession } from '@/auth/session';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { Money } from '@/components/ui/Money';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Tabs } from '@/components/ui/Tabs';
import type { Branch, Product, SalesPackage } from '@/api/types';
import { formatQuantity } from '@/lib/numbers';
import { BranchForm, PackageForm, ProductForm } from './CatalogForms';
import { useBranches, usePackages, useProducts } from './queries';

type TabId = 'products' | 'packages' | 'branches';

function ActiveBadge({ active }: { active: boolean | undefined }) {
  return active === false ? <StatusBadge tone="cancelled">Inactive</StatusBadge> : <StatusBadge tone="done">Active</StatusBadge>;
}

export function CatalogPage() {
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<TabId>((params.get('tab') as TabId) ?? 'products');
  const { can } = useSession();
  const products = useProducts();
  const packages = usePackages();
  const branches = useBranches();

  const canEdit = can('MANAGE_CATALOG');
  // The open form: which kind, and the record unless adding.
  const [editing, setEditing] = useState<Editing | null>(null);
  const [saved, setSaved] = useState('');
  const edit = canEdit
    ? (next: Editing) => {
        setSaved('');
        setEditing(next);
      }
    : undefined;
  const form = {
    onClose: () => setEditing(null),
    onSaved: (message: string) => {
      setEditing(null);
      setSaved(message);
    },
  };

  const select = (id: string) => {
    setTab(id as TabId);
    // Keep the tab in the address so a link or a reload opens the same list.
    setParams({ tab: id }, { replace: true });
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Catalog" description="What Ausan buys and sells. Packages always contain the same products." />
      {saved ? <Alert tone="info">{saved}</Alert> : null}
      <section className="rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-[var(--shadow-card)] tablet:p-6">
        <Tabs
          label="Catalog lists"
          selected={tab}
          onSelect={select}
          items={[
            { id: 'products', label: 'Products', count: products.data?.length, panel: <Products query={products} edit={edit} /> },
            { id: 'packages', label: 'Packages', count: packages.data?.length, panel: <Packages query={packages} edit={edit} /> },
            { id: 'branches', label: 'Branches', count: branches.data?.length, panel: <Branches query={branches} edit={edit} /> },
          ]}
        />
      </section>
      {editing?.kind === 'product' ? <ProductForm record={editing.record} {...form} /> : null}
      {editing?.kind === 'package' ? <PackageForm record={editing.record} products={products.data ?? []} {...form} /> : null}
      {editing?.kind === 'branch' ? <BranchForm record={editing.record} {...form} /> : null}
    </div>
  );
}

type Editing =
  | { kind: 'product'; record?: Product }
  | { kind: 'package'; record?: SalesPackage }
  | { kind: 'branch'; record?: Branch };

/** Absent for users who may not manage the catalog. */
type Edit = ((next: Editing) => void) | undefined;

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button className="mb-4" icon={<Plus className="size-5" />} onClick={onClick}>
      {label}
    </Button>
  );
}

function EditButton({ name, onClick }: { name: string | undefined; onClick: () => void }) {
  return (
    <Button variant="secondary" size="sm" aria-label={`Edit ${name}`} onClick={onClick}>
      Edit
    </Button>
  );
}

interface Query<T> {
  data: T | undefined;
  isPending: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => unknown;
}

function Loaded<T>({ query, empty, children }: { query: Query<T[]>; empty: string; children: (rows: T[]) => ReactNode }) {
  if (query.isPending) return <Skeleton />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (!query.data || query.data.length === 0) return <EmptyState title={empty} />;
  return <>{children(query.data)}</>;
}

function Products({ query, edit }: { query: Query<Product[]>; edit: Edit }) {
  return (
    <>
      {edit ? <AddButton label="Add product" onClick={() => edit({ kind: 'product' })} /> : null}
      <Loaded query={query} empty="No products yet">
        {(rows) => (
          <DataTable
            caption="Products"
            rows={rows}
            rowKey={(p) => p.id ?? p.name ?? ''}
            columns={[
              { key: 'name', header: 'Product', cell: (p) => p.name },
              { key: 'unit', header: 'Counted in', cell: (p) => p.unit },
              { key: 'price', header: 'Default price', align: 'right', cell: (p) => (p.defaultPrice != null ? <Money amount={p.defaultPrice} /> : '—') },
              { key: 'status', header: 'Status', cell: (p) => <ActiveBadge active={p.active} /> },
              ...(edit ? [{ key: 'edit', header: 'Edit', cell: (p: Product) => <EditButton name={p.name} onClick={() => edit({ kind: 'product', record: p })} /> }] : []),
            ]}
          />
        )}
      </Loaded>
    </>
  );
}

function Packages({ query, edit }: { query: Query<SalesPackage[]>; edit: Edit }) {
  return (
    <>
      {edit ? <AddButton label="Add package" onClick={() => edit({ kind: 'package' })} /> : null}
      <Loaded query={query} empty="No packages yet">
        {(rows) => (
          <ul className="grid gap-3 tablet:grid-cols-2 desktop:grid-cols-3">
            {rows.map((p) => (
              <li key={p.id} className="flex flex-col gap-3 rounded-[var(--radius-control)] border border-border p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-lg">{p.name}</h3>
                    <p className="font-mono text-sm text-muted">{p.sku}</p>
                  </div>
                  <ActiveBadge active={p.active} />
                </div>
                <Money amount={p.price ?? 0} className="font-heading text-2xl font-bold text-brand" />
                <table className="w-full text-sm tabular">
                  <caption className="sr-only">Contents of {p.name}</caption>
                  <thead className="sr-only">
                    <tr>
                      <th scope="col">Product</th>
                      <th scope="col">Quantity</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(p.items ?? []).map((i) => (
                      <tr key={i.productId} className="border-t border-border">
                        <th scope="row" className="py-1.5 text-left font-normal">
                          {i.productName}
                        </th>
                        <td className="py-1.5 text-right font-semibold">{formatQuantity(i.quantity ?? 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {edit ? (
                  <div className="mt-auto">
                    <EditButton name={p.name} onClick={() => edit({ kind: 'package', record: p })} />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Loaded>
    </>
  );
}

function Branches({ query, edit }: { query: Query<Branch[]>; edit: Edit }) {
  return (
    <>
      {edit ? <AddButton label="Add branch" onClick={() => edit({ kind: 'branch' })} /> : null}
      <Loaded query={query} empty="No branches yet">
        {(rows) => (
          <DataTable
            caption="Branches"
            rows={rows}
            rowKey={(b) => b.id ?? b.name ?? ''}
            columns={[
              { key: 'name', header: 'Branch', cell: (b) => b.name },
              { key: 'status', header: 'Status', cell: (b) => <ActiveBadge active={b.active} /> },
              ...(edit ? [{ key: 'edit', header: 'Edit', cell: (b: Branch) => <EditButton name={b.name} onClick={() => edit({ kind: 'branch', record: b })} /> }] : []),
            ]}
          />
        )}
      </Loaded>
    </>
  );
}
