/**
 * Create a delivery (ui-design.md §7.3), all on one page: branch, packages and quantities, customer and trip, payment,
 * then a review priced by the server (POST /api/deliveries/quote: the browser never adds money up). The review also
 * shows the stock the packages need against the branch, so a shortfall is seen before saving; the server still decides.
 *
 * Saving sends one Idempotency-Key per submission. A retry of the same body reuses it, so a double click or a lost
 * response can never sell twice; changing the form after a failure makes a new key, because a changed body with an
 * old key is refused (422).
 */
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Link, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { ApiError, describeError } from '@/api/errors';
import type { DeliveryQuote, PaymentMethod, SalesPackage } from '@/api/types';
import { useSession } from '@/auth/session';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/Alert';
import { Button, buttonStyles } from '@/components/ui/Button';
import { CheckboxField, SelectField, TextField } from '@/components/ui/Field';
import { Money } from '@/components/ui/Money';
import { ErrorState, Skeleton } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { branchName, useBranches, usePackages } from '@/features/catalog/queries';
import { addDays, manilaLocalToInstant, manilaNowLocal, manilaToday } from '@/lib/dates';
import { toMoneyInput } from '@/lib/money';
import { formatQuantity } from '@/lib/numbers';
import { paymentMethods } from '@/lib/paymentMethods';
import { useCreateDelivery, useQuote, type QuoteLine } from './queries';

/** How far back an assistant may date a delivery (docs/api/rules.md, dates). */
const ASSISTANT_BACKDATE_DAYS = 7;
/** How often a submission still running elsewhere (409 REQUEST_IN_PROGRESS) is retried with the same key. */
const IN_PROGRESS_RETRIES = 3;

/** A package's quantity and optional price override, as typed. */
interface LineDraft {
  quantity: string;
  overridePrice: boolean;
  price: string;
}

const tripSchema = (now: string, earliest: string | undefined) =>
  z
    .object({
      fromBranchId: z.string().min(1, 'Choose the branch the goods leave from'),
      customerName: z.string().trim().min(1, 'Enter the customer').max(120, 'Use at most 120 characters'),
      destination: z.string().trim().min(1, 'Enter where the goods go').max(255, 'Use at most 255 characters'),
      driverName: z.string().trim().min(1, 'Enter the driver').max(120, 'Use at most 120 characters'),
      startedAt: z.string().min(1, 'Enter when the trip starts'),
      paymentMethod: z.string().min(1, 'Choose how the customer paid'),
    })
    .superRefine((v, ctx) => {
      if (v.startedAt > now) ctx.addIssue({ code: 'custom', path: ['startedAt'], message: 'The start cannot be in the future' });
      else if (earliest && v.startedAt.slice(0, 10) < earliest)
        ctx.addIssue({ code: 'custom', path: ['startedAt'], message: `Assistants can record trips up to ${ASSISTANT_BACKDATE_DAYS} days back` });
    });
type Trip = z.infer<ReturnType<typeof tripSchema>>;

/** Package contents in a few words: "24 Chicken, 2 Cage, ...". */
function contents(pkg: SalesPackage): string {
  return (pkg.items ?? []).map((i) => `${formatQuantity(i.quantity ?? 0)} ${i.productName}`).join(', ');
}

/** Valid lines only, for the quote and the request: whole quantities above 0 and, if overridden, a valid price. */
function toLines(drafts: Record<number, LineDraft>): { lines: QuoteLine[]; problems: Record<number, string> } {
  const lines: QuoteLine[] = [];
  const problems: Record<number, string> = {};
  for (const [id, d] of Object.entries(drafts)) {
    const q = d.quantity.trim();
    if (!q) continue;
    if (!/^\d+$/.test(q) || Number(q) <= 0) {
      problems[Number(id)] = 'Enter a whole number above 0';
      continue;
    }
    if (d.overridePrice) {
      const price = toMoneyInput(d.price);
      if (price === null || Number(price) <= 0) {
        problems[Number(id)] = 'Enter a price above 0 with at most 2 decimals';
        continue;
      }
      lines.push({ packageId: Number(id), quantity: Number(q), unitPrice: Number(price) });
    } else lines.push({ packageId: Number(id), quantity: Number(q) });
  }
  return { lines, problems };
}

export function NewDeliveryPage() {
  const { can } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const branches = useBranches();
  const packages = usePackages();
  const create = useCreateDelivery();
  const [drafts, setDrafts] = useState<Record<number, LineDraft>>({});
  const [linesError, setLinesError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<unknown>(null);
  const attempt = useRef<{ body: string; key: string } | null>(null);

  const now = manilaNowLocal();
  const earliest = can('BACKDATE_FREELY') ? undefined : addDays(manilaToday(), -ASSISTANT_BACKDATE_DAYS);
  const { register, handleSubmit, watch, formState } = useForm<Trip>({
    resolver: zodResolver(tripSchema(now, earliest)),
    defaultValues: { fromBranchId: '', customerName: '', destination: '', driverName: '', startedAt: now, paymentMethod: '' },
  });
  const branchId = watch('fromBranchId');
  const { lines, problems } = toLines(drafts);
  const quote = useQuote(branchId ? Number(branchId) : undefined, lines);

  const setDraft = (id: number, patch: Partial<LineDraft>) =>
    setDrafts((d) => ({ ...d, [id]: { quantity: '', overridePrice: false, price: '', ...d[id], ...patch } }));

  const onSubmit = handleSubmit(async (trip) => {
    setSubmitError(null);
    if (lines.length === 0 || Object.keys(problems).length > 0) {
      setLinesError(Object.keys(problems).length > 0 ? 'Fix the package quantities and prices marked below' : 'Add at least one package');
      document.getElementById('packages')?.focus();
      return;
    }
    setLinesError(null);
    const body = {
      fromBranchId: Number(trip.fromBranchId),
      customerName: trip.customerName.trim(),
      destination: trip.destination.trim(),
      driverName: trip.driverName.trim(),
      startedAt: manilaLocalToInstant(trip.startedAt),
      paymentMethod: trip.paymentMethod as PaymentMethod,
      lines,
    };
    const serialized = JSON.stringify(body);
    // Same body as the last attempt: reuse its key so the server can recognise the retry.
    if (!attempt.current || attempt.current.body !== serialized) attempt.current = { body: serialized, key: globalThis.crypto.randomUUID() };
    const key = attempt.current.key;

    for (let tries = 0; ; tries++) {
      try {
        const delivery = await create.mutateAsync({ body, key });
        attempt.current = null;
        navigate(`/deliveries/${delivery.id}`, { state: { created: true } });
        return;
      } catch (error) {
        // The first request with this key is still running: wait as told and ask again with the same key.
        if (error instanceof ApiError && error.code === 'REQUEST_IN_PROGRESS' && tries < IN_PROGRESS_RETRIES) {
          await new Promise((r) => setTimeout(r, (error.retryAfterSeconds ?? 1) * 1000));
          continue;
        }
        setSubmitError(error);
        // Stock changed under us: re-check it so the review shows what the server saw.
        if (error instanceof ApiError && error.code === 'CONFLICT') void queryClient.invalidateQueries({ queryKey: ['deliveries', 'quote'] });
        return;
      }
    }
  });

  const header = <PageHeader title="Create delivery" description="Stock leaves the branch and the payment is recorded when you save." />;
  if (branches.isPending || packages.isPending)
    return (
      <div className="flex flex-col gap-6">
        {header}
        <Skeleton label="Loading branches and packages" />
      </div>
    );
  if (branches.isError || packages.isError)
    return (
      <div className="flex flex-col gap-6">
        {header}
        <ErrorState error={branches.error ?? packages.error} onRetry={() => void (branches.refetch(), packages.refetch())} />
      </div>
    );

  const activeBranches = branches.data.filter((b) => b.active !== false);
  const activePackages = packages.data.filter((p) => p.active !== false);
  const section = 'flex flex-col gap-4 rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-[var(--shadow-card)] tablet:p-6';

  return (
    <div className="flex flex-col gap-6">
      {header}
      <form onSubmit={onSubmit} noValidate className="grid gap-6 desktop:grid-cols-[1fr_380px] desktop:items-start">
        <div className="flex flex-col gap-6">
          <section aria-labelledby="step-branch" className={section}>
            <h2 id="step-branch" className="text-xl">
              1. Branch
            </h2>
            <SelectField
              label="Goods leave from"
              placeholder="Choose a branch"
              options={activeBranches.map((b) => ({ value: String(b.id), label: b.name ?? `Branch ${b.id}` }))}
              error={formState.errors.fromBranchId?.message}
              {...register('fromBranchId')}
            />
          </section>

          <section aria-labelledby="step-packages" className={section}>
            <h2 id="step-packages" className="text-xl">
              2. Packages
            </h2>
            {/* Focus target when no package is chosen; the message is announced as an alert. */}
            <div id="packages" tabIndex={-1} className="outline-none">
              {linesError ? <Alert tone="error">{linesError}</Alert> : null}
            </div>
            <ul className="flex flex-col gap-3">
              {activePackages.map((pkg) => {
                const d = drafts[pkg.id!] ?? { quantity: '', overridePrice: false, price: '' };
                return (
                  <li key={pkg.id} className="rounded-[var(--radius-control)] border border-border p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-[1_1_14rem]">
                        <h3 className="text-lg">{pkg.name}</h3>
                        <p className="text-sm text-muted">{contents(pkg)}</p>
                        <p className="mt-1">
                          <Money amount={pkg.price ?? 0} className="font-semibold" /> <span className="text-sm text-muted">each</span>
                        </p>
                      </div>
                      <TextField
                        className="w-32"
                        label={`How many ${pkg.name}`}
                        inputMode="numeric"
                        autoComplete="off"
                        value={d.quantity}
                        onChange={(e) => setDraft(pkg.id!, { quantity: e.target.value })}
                        error={problems[pkg.id!] && !problems[pkg.id!]!.includes('price') ? problems[pkg.id!] : undefined}
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap items-end gap-4">
                      <CheckboxField
                        label="Change the price for this delivery"
                        checked={d.overridePrice}
                        onChange={(e) => setDraft(pkg.id!, { overridePrice: e.target.checked })}
                      />
                      {d.overridePrice ? (
                        <TextField
                          className="w-48"
                          label={`Price of one ${pkg.name} (₱)`}
                          inputMode="decimal"
                          autoComplete="off"
                          value={d.price}
                          onChange={(e) => setDraft(pkg.id!, { price: e.target.value })}
                          error={problems[pkg.id!]?.includes('price') ? problems[pkg.id!] : undefined}
                        />
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <section aria-labelledby="step-trip" className={section}>
            <h2 id="step-trip" className="text-xl">
              3. Customer and trip
            </h2>
            <div className="grid gap-4 tablet:grid-cols-2">
              <TextField label="Customer" autoComplete="off" error={formState.errors.customerName?.message} {...register('customerName')} />
              <TextField label="Destination" autoComplete="off" error={formState.errors.destination?.message} {...register('destination')} />
              <TextField label="Driver" autoComplete="off" error={formState.errors.driverName?.message} {...register('driverName')} />
              <TextField
                label="Trip starts"
                type="datetime-local"
                max={now}
                min={earliest ? `${earliest}T00:00` : undefined}
                help={earliest ? `Today, or up to ${ASSISTANT_BACKDATE_DAYS} days back.` : 'Now or earlier.'}
                error={formState.errors.startedAt?.message}
                {...register('startedAt')}
              />
            </div>
          </section>

          <section aria-labelledby="step-payment" className={section}>
            <h2 id="step-payment" className="text-xl">
              4. Payment
            </h2>
            <p className="text-sm text-muted">The customer pays the full total when the delivery is created.</p>
            <SelectField
              label="Paid by"
              placeholder="Choose how the customer paid"
              options={paymentMethods.map((m) => ({ value: m.value, label: m.label }))}
              error={formState.errors.paymentMethod?.message}
              {...register('paymentMethod')}
            />
          </section>
        </div>

        <aside aria-labelledby="step-review" className={`${section} desktop:sticky desktop:top-4`}>
          <h2 id="step-review" className="text-xl">
            5. Review
          </h2>
          <Review
            branch={branchId ? branchName(branches.data, Number(branchId)) : undefined}
            hasLines={lines.length > 0}
            quote={quote.data}
            pending={quote.isFetching && !quote.data}
            error={quote.isError ? quote.error : null}
          />
          {submitError ? (
            <Alert tone="error" requestId={submitError instanceof ApiError && submitError.status >= 500 ? submitError.requestId : undefined}>
              {submitError instanceof ApiError && submitError.code === 'CONFLICT'
                ? `Nothing was saved. ${submitError.detail ?? ''} The stock above has been checked again.`
                : describeError(submitError)}
            </Alert>
          ) : null}
          <Button type="submit" block busy={formState.isSubmitting || create.isPending}>
            Create delivery
            {quote.data && !quote.isPlaceholderData ? (
              <>
                {' '}
                · <Money amount={quote.data.total ?? 0} />
              </>
            ) : null}
          </Button>
          <Link to="/deliveries" className={buttonStyles({ variant: 'ghost', block: true })}>
            Cancel
          </Link>
        </aside>
      </form>
    </div>
  );
}

/** The server-priced lines, the total, and the stock the packages need against the branch. */
function Review({ branch, hasLines, quote, pending, error }: { branch?: string; hasLines: boolean; quote?: DeliveryQuote; pending: boolean; error: unknown }) {
  if (!branch || !hasLines) return <p className="text-muted">Choose a branch and at least one package to see the total and the stock it needs.</p>;
  if (error) return <Alert tone="error">{describeError(error)}</Alert>;
  if (pending || !quote) return <Skeleton lines={4} label="Pricing the delivery" />;
  const short = (quote.products ?? []).filter((p) => (p.shortfall ?? 0) > 0);
  return (
    <div className="flex flex-col gap-4" aria-live="polite">
      <table className="w-full text-sm tabular">
        <caption className="sr-only">Packages and prices</caption>
        <thead>
          <tr className="border-b border-border text-muted">
            <th scope="col" className="py-1 text-left font-semibold">
              Package
            </th>
            <th scope="col" className="py-1 pl-3 text-right font-semibold">
              Qty
            </th>
            <th scope="col" className="py-1 pl-3 text-right font-semibold">
              Amount
            </th>
          </tr>
        </thead>
        <tbody>
          {(quote.lines ?? []).map((l) => (
            <tr key={l.packageId} className="border-b border-border">
              <th scope="row" className="py-1.5 text-left font-normal">
                {l.packageName}
                <span className="block text-xs text-muted">
                  <Money amount={l.unitPrice ?? 0} /> each
                </span>
              </th>
              <td className="py-1.5 pl-3 text-right">{formatQuantity(l.quantity ?? 0)}</td>
              <td className="py-1.5 pl-3 text-right">
                <Money amount={l.lineTotal ?? 0} />
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colSpan={2} className="pt-2 text-left">
              Total to collect
            </th>
            <td className="pt-2 text-right">
              <Money amount={quote.total ?? 0} className="font-heading text-xl font-bold text-brand" />
            </td>
          </tr>
        </tfoot>
      </table>

      {short.length > 0 ? (
        <Alert tone="warning" title={`Not enough stock at ${branch}.`}>
          Saving will be refused until more is recorded: {short.map((p) => `${formatQuantity(p.shortfall ?? 0)} ${p.unit} of ${p.productName}`).join(', ')} missing.
        </Alert>
      ) : null}

      <details className="text-sm">
        <summary className="min-h-11 cursor-pointer py-2 font-semibold">Stock needed from {branch}</summary>
        <table className="w-full tabular">
          <caption className="sr-only">Stock needed from {branch}</caption>
          <thead>
            <tr className="text-muted">
              <th scope="col" className="py-1 text-left font-semibold">
                Product
              </th>
              <th scope="col" className="py-1 pl-3 text-right font-semibold">
                Needed
              </th>
              <th scope="col" className="py-1 pl-3 text-right font-semibold">
                Held
              </th>
            </tr>
          </thead>
          <tbody>
            {(quote.products ?? []).map((p) => (
              <tr key={p.productId} className="border-t border-border">
                <th scope="row" className="py-1.5 text-left font-normal">
                  {p.productName}
                  {(p.shortfall ?? 0) > 0 ? (
                    <span className="ml-2">
                      <StatusBadge tone="low">Short</StatusBadge>
                    </span>
                  ) : null}
                </th>
                <td className="py-1.5 pl-3 text-right">
                  {formatQuantity(p.required ?? 0)} {p.unit}
                </td>
                <td className="py-1.5 pl-3 text-right">{formatQuantity(p.available ?? 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
