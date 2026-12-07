/**
 * One delivery (ui-design.md §7.4): what was sold (lines frozen at sale time), a timeline from start to done,
 * cancelled or returned, and only the actions its state and the user's capabilities allow:
 * on the road: mark done (anyone), cancel (owner); done: return (owner); cancelled or returned with money held:
 * refund (owner). Owners also see the cost-and-profit receipt. The customer slip never shows cost.
 */
import { useState, type ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { CircleCheck, Printer, Undo2, X } from 'lucide-react';
import { DeliverySprite } from '@/components/brand/Sprites';
import { ApiError, describeError } from '@/api/errors';
import type { Delivery, PaymentMethod } from '@/api/types';
import { useSession } from '@/auth/session';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/Alert';
import { Button, buttonStyles } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { SelectField, TextAreaField, TextField } from '@/components/ui/Field';
import { Money } from '@/components/ui/Money';
import { ErrorState, Skeleton } from '@/components/ui/States';
import { deliveryStatus, StatusBadge } from '@/components/ui/StatusBadge';
import { branchName, useBranches } from '@/features/catalog/queries';
import { formatDateTime, manilaLocalToInstant, manilaNowLocal } from '@/lib/dates';
import { formatMoney, formatUnitCost, toMoneyInput } from '@/lib/money';
import { formatQuantity } from '@/lib/numbers';
import { paymentLabel, paymentMethods } from '@/lib/paymentMethods';
import { useCancel, useDelivery, useMarkDone, useReceipt, useRefund, useReturn } from './queries';

type Action = 'done' | 'cancel' | 'return' | 'refund' | null;

export function DeliveryDetailPage() {
  const id = Number(useParams().id);
  const location = useLocation();
  const { can } = useSession();
  const delivery = useDelivery(id);
  const branches = useBranches();
  const receipt = useReceipt(id, can('VIEW_COST_AND_PROFIT'));
  const [action, setAction] = useState<Action>(null);
  const [notice, setNotice] = useState<string | null>((location.state as { created?: boolean } | null)?.created ? 'Delivery created. Stock was taken from the branch and the payment recorded.' : null);

  if (delivery.isPending)
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Delivery" />
        <Skeleton label="Loading the delivery" />
      </div>
    );
  if (delivery.isError)
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Delivery" />
        <ErrorState error={delivery.error} onRetry={() => void delivery.refetch()} />
      </div>
    );

  const d = delivery.data;
  const status = deliveryStatus[d.status ?? 'ACTIVE'];
  const retained = d.retainedPayment != null ? Number(d.retainedPayment) : 0;
  const done = (message: string) => {
    setAction(null);
    setNotice(message);
  };
  const card = 'rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-[var(--shadow-card)] tablet:p-6';

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={`Delivery ${d.code}`} description={<StatusBadge tone={status.tone}>{status.label}</StatusBadge>} />
      {notice ? <Alert tone="info">{notice}</Alert> : null}

      <div className="flex flex-wrap gap-3">
        {d.status === 'ACTIVE' ? (
          <Button icon={<CircleCheck className="size-5" />} onClick={() => setAction('done')} aria-haspopup="dialog">
            Mark done
          </Button>
        ) : null}
        {d.status === 'ACTIVE' && can('CANCEL_DELIVERY') ? (
          <Button variant="danger" icon={<X className="size-5" />} onClick={() => setAction('cancel')} aria-haspopup="dialog">
            Cancel delivery
          </Button>
        ) : null}
        {d.status === 'DONE' && can('RETURN_DELIVERY') ? (
          <Button variant="danger" icon={<Undo2 className="size-5" />} onClick={() => setAction('return')} aria-haspopup="dialog">
            Record return
          </Button>
        ) : null}
        {(d.status === 'CANCELLED' || d.status === 'RETURNED') && retained > 0 && can('RECORD_REFUND') ? (
          <Button variant="secondary" onClick={() => setAction('refund')} aria-haspopup="dialog">
            Refund money
          </Button>
        ) : null}
        <Link to={`/deliveries/${d.id}/slip`} className={buttonStyles({ variant: 'ghost' })}>
          <Printer aria-hidden className="size-5" />
          Customer slip
        </Link>
      </div>

      {(d.status === 'CANCELLED' || d.status === 'RETURNED') && retained > 0 ? (
        <Alert tone="warning" title={`${formatMoney(retained)} is still held.`}>
          The payment stays recorded until it is refunded to the customer.
        </Alert>
      ) : null}

      <div className="grid gap-6 desktop:grid-cols-[1fr_340px]">
        <section aria-labelledby="sold" className={card}>
          <h2 id="sold" className="text-xl">
            What was sold
          </h2>
          <table className="mt-3 w-full text-sm tabular">
            <caption className="sr-only">Packages, prices and total</caption>
            <thead>
              <tr className="border-b border-border text-muted">
                <th scope="col" className="py-2 text-left font-semibold">
                  Package
                </th>
                <th scope="col" className="py-2 pl-3 text-right font-semibold">
                  Qty
                </th>
                <th scope="col" className="py-2 pl-3 text-right font-semibold">
                  Price each
                </th>
                <th scope="col" className="py-2 pl-3 text-right font-semibold">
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
              <tr>
                <th scope="row" colSpan={3} className="pt-3 text-left">
                  Total, paid by {paymentLabel(d.paymentMethod)}
                </th>
                <td className="pt-3 text-right">
                  <Money amount={d.total ?? 0} className="font-heading text-xl font-bold text-brand" />
                </td>
              </tr>
            </tfoot>
          </table>

          <dl className="mt-6 grid gap-x-6 gap-y-2 tablet:grid-cols-[max-content_1fr]">
            <dt className="text-sm font-semibold text-muted">Customer</dt>
            <dd>{d.customerName}</dd>
            <dt className="text-sm font-semibold text-muted">Destination</dt>
            <dd>{d.destination}</dd>
            <dt className="text-sm font-semibold text-muted">Driver</dt>
            <dd>{d.driverName}</dd>
            <dt className="text-sm font-semibold text-muted">From</dt>
            <dd>{branchName(branches.data, d.fromBranchId)}</dd>
          </dl>
        </section>

        <section aria-labelledby="timeline" className={card}>
          <h2 id="timeline" className="text-xl">
            Timeline
          </h2>
          <Timeline delivery={d} />
        </section>
      </div>

      {can('VIEW_COST_AND_PROFIT') ? (
        <section aria-labelledby="receipt" className={card}>
          <h2 id="receipt" className="text-xl">
            Cost and profit <span className="text-sm font-normal text-muted">(owner only)</span>
          </h2>
          {receipt.isPending ? (
            <Skeleton lines={2} />
          ) : receipt.isError ? (
            <ErrorState error={receipt.error} onRetry={() => void receipt.refetch()} />
          ) : (
            <div className="mt-3 flex flex-col gap-4">
              {receipt.data.countedInProfit === false ? (
                <p className="text-sm text-muted">Not counted in profit: the sale and its cost were reversed.</p>
              ) : null}
              <dl className="grid grid-cols-2 gap-3 tablet:grid-cols-4">
                <Figure label="Sale" value={<Money amount={receipt.data.total ?? 0} />} />
                <Figure label="Cost of goods" value={<Money amount={receipt.data.costOfGoods ?? 0} />} />
                <Figure label="Gross profit" value={<Money amount={receipt.data.grossProfit ?? 0} />} />
                <Figure label="Margin" value={receipt.data.marginPercent != null ? `${Number(receipt.data.marginPercent).toFixed(2)}%` : '—'} />
              </dl>
              <table className="w-full text-sm tabular">
                <caption className="sr-only">Cost per product</caption>
                <thead>
                  <tr className="border-b border-border text-muted">
                    <th scope="col" className="py-2 text-left font-semibold">
                      Product
                    </th>
                    <th scope="col" className="py-2 pl-3 text-right font-semibold">
                      Qty
                    </th>
                    <th scope="col" className="py-2 pl-3 text-right font-semibold">
                      Unit cost
                    </th>
                    <th scope="col" className="py-2 pl-3 text-right font-semibold">
                      Cost
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(receipt.data.products ?? []).map((p) => (
                    <tr key={p.productId} className="border-b border-border last:border-b-0">
                      <th scope="row" className="py-2 text-left font-normal">
                        {p.productName}
                      </th>
                      <td className="py-2 pl-3 text-right">
                        {formatQuantity(p.quantity ?? 0)} {p.unit}
                      </td>
                      <td className="py-2 pl-3 text-right">{formatUnitCost(p.unitCost ?? 0)}</td>
                      <td className="py-2 pl-3 text-right">
                        <Money amount={p.totalCost ?? 0} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      <MarkDoneDialog delivery={d} open={action === 'done'} onClose={() => setAction(null)} onDone={() => done('Marked done.')} />
      <ReasonDialog
        kind="cancel"
        delivery={d}
        open={action === 'cancel'}
        onClose={() => setAction(null)}
        onDone={() => done('Delivery cancelled. Stock went back to the branch; the payment is held until refunded.')}
      />
      <ReasonDialog
        kind="return"
        delivery={d}
        open={action === 'return'}
        onClose={() => setAction(null)}
        onDone={() => done('Return recorded. Stock went back to the branch; the payment is held until refunded.')}
      />
      <RefundDialog delivery={d} held={retained} open={action === 'refund'} onClose={() => setAction(null)} onDone={(m) => done(m)} />
    </div>
  );
}

function Figure({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-[var(--radius-control)] bg-bg p-3">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="font-heading text-lg font-bold tabular">{value}</dd>
    </div>
  );
}

/** Started, then done, cancelled or returned, each with its time and reason; words and icons, not colour alone. */
function Timeline({ delivery: d }: { delivery: Delivery }) {
  const steps: { icon: ReactNode; title: string; when?: string; note?: string }[] = [
    { icon: <DeliverySprite className="size-5" />, title: 'Left the branch', when: d.startedAt },
  ];
  if (d.status === 'DONE' || d.status === 'RETURNED') steps.push({ icon: <CircleCheck className="size-4" />, title: 'Arrived (done)', when: d.completedAt });
  if (d.status === 'CANCELLED') steps.push({ icon: <X className="size-4" />, title: 'Cancelled', note: d.cancelReason });
  if (d.status === 'RETURNED') steps.push({ icon: <Undo2 className="size-4" />, title: 'Returned', note: d.returnReason });
  if (d.status === 'ACTIVE') steps.push({ icon: <DeliverySprite className="size-5" />, title: 'On the road now' });
  return (
    <ol className="mt-3 flex flex-col gap-4 border-l-2 border-border pl-4">
      {steps.map((s) => (
        <li key={s.title} className="relative">
          <span aria-hidden className="absolute top-0.5 -left-[27px] inline-flex size-5 items-center justify-center rounded-full bg-surface text-muted ring-2 ring-border">
            {s.icon}
          </span>
          <p className="font-semibold">{s.title}</p>
          {s.when ? <p className="text-sm text-muted">{formatDateTime(s.when)}</p> : null}
          {s.note ? <p className="text-sm">Reason: {s.note}</p> : null}
        </li>
      ))}
    </ol>
  );
}

function ActionError({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <Alert tone="error" requestId={error instanceof ApiError && error.status >= 500 ? error.requestId : undefined}>
      {describeError(error)}
    </Alert>
  );
}

function MarkDoneDialog({ delivery, open, onClose, onDone }: { delivery: Delivery; open: boolean; onClose: () => void; onDone: () => void }) {
  const markDone = useMarkDone(delivery.id!);
  const now = manilaNowLocal();
  const [when, setWhen] = useState(now);
  const valid = Boolean(when) && when <= now;
  return (
    <ConfirmDialog
      open={open}
      tone="primary"
      title={`Mark ${delivery.code} done?`}
      confirmLabel="Mark done"
      busy={markDone.isPending}
      confirmDisabled={!valid}
      onCancel={() => {
        markDone.reset();
        onClose();
      }}
      onConfirm={() => markDone.mutate(manilaLocalToInstant(when), { onSuccess: onDone })}
    >
      <p>Record that the goods arrived. Stock and money do not change.</p>
      <ActionError error={markDone.error} />
      <TextField label="Arrived at" type="datetime-local" max={now} value={when} onChange={(e) => setWhen(e.target.value)} />
    </ConfirmDialog>
  );
}

function ReasonDialog({ kind, delivery, open, onClose, onDone }: { kind: 'cancel' | 'return'; delivery: Delivery; open: boolean; onClose: () => void; onDone: () => void }) {
  const cancel = useCancel(delivery.id!);
  const ret = useReturn(delivery.id!);
  const mutation = kind === 'cancel' ? cancel : ret;
  const [reason, setReason] = useState('');
  return (
    <ConfirmDialog
      open={open}
      title={kind === 'cancel' ? `Cancel ${delivery.code}?` : `Record that ${delivery.code} came back?`}
      confirmLabel={kind === 'cancel' ? 'Cancel delivery' : 'Record return'}
      cancelLabel={kind === 'cancel' ? 'Keep delivery' : 'Go back'}
      busy={mutation.isPending}
      confirmDisabled={!reason.trim() || reason.length > 255}
      onCancel={() => {
        mutation.reset();
        onClose();
      }}
      onConfirm={() => mutation.mutate(reason.trim(), { onSuccess: onDone })}
    >
      <p>
        <strong>Stock goes back. The payment stays held until you refund it.</strong> The sale is reversed in the ledger; nothing is deleted.
      </p>
      <ActionError error={mutation.error} />
      <TextAreaField label="Reason" maxLength={255} value={reason} onChange={(e) => setReason(e.target.value)} />
    </ConfirmDialog>
  );
}

function RefundDialog({ delivery, held, open, onClose, onDone }: { delivery: Delivery; held: number; open: boolean; onClose: () => void; onDone: (message: string) => void }) {
  const refund = useRefund(delivery.id!);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>(delivery.paymentMethod ?? 'CASH');
  const [note, setNote] = useState('');
  const typed = toMoneyInput(amount);
  // Comparing two server-style 2-decimal amounts is a check, not money arithmetic; the server re-checks it.
  const tooMuch = typed !== null && Number(typed) > held;
  const valid = typed !== null && Number(typed) > 0 && !tooMuch;
  return (
    <ConfirmDialog
      open={open}
      title={`Refund money for ${delivery.code}`}
      confirmLabel="Record refund"
      cancelLabel="Go back"
      busy={refund.isPending}
      confirmDisabled={!valid}
      onCancel={() => {
        refund.reset();
        onClose();
      }}
      onConfirm={() =>
        refund.mutate(
          { amount: Number(typed), method, ...(note.trim() ? { description: note.trim() } : {}) },
          { onSuccess: () => onDone(`Refund of ${formatMoney(typed ?? 0)} recorded.`) },
        )
      }
    >
      <p>
        {formatMoney(held)} is still held. Refund part or all of it; money leaves the business only through a refund.
      </p>
      <ActionError error={refund.error} />
      <TextField
        label="Amount (₱)"
        inputMode="decimal"
        autoComplete="off"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        error={amount && typed === null ? 'Enter an amount with at most 2 decimals' : tooMuch ? `At most ${formatMoney(held)}` : undefined}
      />
      <SelectField label="Refunded by" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} options={paymentMethods} />
      <TextField label="Note (optional)" maxLength={255} value={note} onChange={(e) => setNote(e.target.value)} />
    </ConfirmDialog>
  );
}
