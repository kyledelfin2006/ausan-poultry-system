/**
 * The customer's delivery slip (UI plan decision 6): what was delivered, the price paid and lines to sign. Printed from
 * the browser; it never shows cost or profit, so it is safe to hand over. Outside the app frame so the page prints
 * cleanly; the toolbar is hidden on paper.
 */
import { useEffect } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft, Printer } from 'lucide-react';
import { Badge } from '@/components/brand/Mark';
import { Button, buttonStyles } from '@/components/ui/Button';
import { Money } from '@/components/ui/Money';
import { ErrorState, Skeleton } from '@/components/ui/States';
import { branchName, useBranches } from '@/features/catalog/queries';
import { formatDateTime } from '@/lib/dates';
import { formatQuantity } from '@/lib/numbers';
import { paymentLabel } from '@/lib/paymentMethods';
import { useDelivery } from './queries';

export function DeliverySlipPage() {
  const id = Number(useParams().id);
  const delivery = useDelivery(id);
  const branches = useBranches();

  useEffect(() => {
    if (delivery.data) document.title = `Slip ${delivery.data.code} - Ausan`;
  }, [delivery.data]);

  if (delivery.isPending) return <Skeleton className="mx-auto max-w-[720px] p-8" label="Loading the slip" />;
  if (delivery.isError)
    return (
      <main id="main" className="mx-auto max-w-[720px] p-8">
        <ErrorState error={delivery.error} onRetry={() => void delivery.refetch()} />
      </main>
    );
  const d = delivery.data;
  const voided = d.status === 'CANCELLED' || d.status === 'RETURNED';

  return (
    <main id="main" className="mx-auto max-w-[720px] bg-surface p-6 text-text print:max-w-none print:p-0">
      <div className="mb-6 flex flex-wrap justify-between gap-3 print:hidden">
        <Link to={`/deliveries/${d.id}`} className={buttonStyles({ variant: 'ghost' })}>
          <ArrowLeft aria-hidden className="size-5" />
          Back to the delivery
        </Link>
        <Button icon={<Printer className="size-5" />} onClick={() => window.print()}>
          Print slip
        </Button>
      </div>

      <header className="flex items-center gap-4 border-b-2 border-text pb-4">
        <Badge className="w-20" />
        <div>
          <h1 className="text-2xl">Delivery slip</h1>
          <p className="font-mono">{d.code}</p>
        </div>
      </header>

      {voided ? (
        <p className="mt-4 rounded-[var(--radius-control)] border-2 border-error-fg p-3 text-center font-bold text-error-fg">
          {d.status === 'CANCELLED' ? 'CANCELLED: this delivery did not take place.' : 'RETURNED: the goods came back.'}
        </p>
      ) : null}

      <dl className="mt-4 grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1">
        <dt className="font-semibold">Customer</dt>
        <dd>{d.customerName}</dd>
        <dt className="font-semibold">Deliver to</dt>
        <dd>{d.destination}</dd>
        <dt className="font-semibold">Driver</dt>
        <dd>{d.driverName}</dd>
        <dt className="font-semibold">From</dt>
        <dd>Ausan, {branchName(branches.data, d.fromBranchId)}</dd>
        <dt className="font-semibold">Left on</dt>
        <dd>{d.startedAt ? formatDateTime(d.startedAt) : ''}</dd>
      </dl>

      <table className="mt-6 w-full border-collapse tabular">
        <caption className="sr-only">Packages delivered</caption>
        <thead>
          <tr className="border-b-2 border-text">
            <th scope="col" className="py-2 text-left">
              Package
            </th>
            <th scope="col" className="py-2 pl-3 text-right">
              Qty
            </th>
            <th scope="col" className="py-2 pl-3 text-right">
              Price each
            </th>
            <th scope="col" className="py-2 pl-3 text-right">
              Amount
            </th>
          </tr>
        </thead>
        <tbody>
          {(d.lines ?? []).map((l) => (
            <tr key={l.packageId} className="border-b border-border">
              <th scope="row" className="py-2 text-left font-normal">
                {l.packageName}
              </th>
              <td className="py-2 pl-3 text-right">{formatQuantity(l.quantity ?? 0)}</td>
              <td className="py-2 pl-3 text-right">
                <Money amount={l.unitPrice ?? 0} />
              </td>
              <td className="py-2 pl-3 text-right">
                <Money amount={l.lineTotal ?? 0} />
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-text">
            <th scope="row" colSpan={3} className="py-2 text-left">
              Total paid ({paymentLabel(d.paymentMethod)})
            </th>
            <td className="py-2 pl-3 text-right font-bold">
              <Money amount={d.total ?? 0} />
            </td>
          </tr>
        </tfoot>
      </table>

      <div className="mt-12 grid grid-cols-2 gap-8 text-sm">
        <div>
          <div className="h-10 border-b border-text" />
          <p className="mt-1">Received in good condition by (name and signature)</p>
        </div>
        <div>
          <div className="h-10 border-b border-text" />
          <p className="mt-1">Delivered by {d.driverName}</p>
        </div>
      </div>
    </main>
  );
}
