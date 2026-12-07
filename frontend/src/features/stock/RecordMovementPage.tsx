/**
 * Record a stock movement (ui-design.md §7.5): pick the type first, then only its fields. Quantities are typed as
 * positive numbers and the sign comes from the type (usage is sent negative). A preview shows the branch balance now
 * and after saving; it is advisory, the server decides (409 when stock would go below zero).
 */
import { useMemo, useState, type ReactNode } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Link, useSearchParams } from 'react-router';
import { ArrowDownToLine, ArrowUpFromLine, Gift, PackageOpen, Scale, ShoppingCart } from 'lucide-react';
import { ApiError, describeError } from '@/api/errors';
import type { Capability, Movement, MovementType, PaymentMethod } from '@/api/types';
import { useSession } from '@/auth/session';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/Alert';
import { Button, buttonStyles } from '@/components/ui/Button';
import { ChoiceCards } from '@/components/ui/ChoiceCards';
import { SelectField, TextAreaField, TextField } from '@/components/ui/Field';
import { ErrorState, Skeleton } from '@/components/ui/States';
import { branchName, useBranches, useProducts } from '@/features/catalog/queries';
import { addDays, formatDay, manilaToday } from '@/lib/dates';
import { formatUnitCost, toUnitCostInput } from '@/lib/money';
import { formatDelta, formatQuantity } from '@/lib/numbers';
import { paymentMethods } from '@/lib/paymentMethods';
import { movementTypes, recordableTypes } from './movementTypes';
import { useBalances, useRecordMovement } from './queries';

/** How far back an assistant may date a movement (docs/api/rules.md, dates). */
const ASSISTANT_BACKDATE_DAYS = 7;

const icons: Partial<Record<MovementType, ReactNode>> = {
  PURCHASE: <ShoppingCart className="size-4" />,
  DONATION: <Gift className="size-4" />,
  USAGE: <ArrowUpFromLine className="size-4" />,
  OPENING: <PackageOpen className="size-4" />,
  ADJUSTMENT: <Scale className="size-4" />,
};

/** Form values are strings as typed; they are converted once, on submit. */
interface Values {
  /** A MovementType, or '' before one is chosen. */
  type: string;
  productId: string;
  branchId: string;
  quantity: string;
  direction: 'add' | 'remove';
  occurredOn: string;
  unitCost: string;
  paymentMethod: string;
  reason: string;
}

/** Builds the schema for this user: the earliest allowed date depends on BACKDATE_FREELY. */
function schemaFor(today: string, earliest: string | undefined) {
  return z
    .object({
      type: z.string(),
      productId: z.string(),
      branchId: z.string(),
      quantity: z.string(),
      direction: z.enum(['add', 'remove']),
      occurredOn: z.string(),
      unitCost: z.string(),
      paymentMethod: z.string(),
      reason: z.string(),
    })
    .superRefine((v, ctx) => {
      const fail = (path: keyof Values, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
      if (!v.type) fail('type', 'Choose what happened');
      if (!v.productId) fail('productId', 'Choose a product');
      if (!v.branchId) fail('branchId', 'Choose a branch');
      if (!/^\d+$/.test(v.quantity.trim()) || Number(v.quantity) <= 0) fail('quantity', 'Enter a whole number above 0');
      if (!v.occurredOn) fail('occurredOn', 'Enter the date');
      else if (v.occurredOn > today) fail('occurredOn', 'The date cannot be in the future');
      else if (earliest && v.occurredOn < earliest) fail('occurredOn', `Assistants can record up to ${ASSISTANT_BACKDATE_DAYS} days back (from ${formatDay(earliest)})`);
      const info = v.type ? movementTypes[v.type as MovementType] : undefined;
      if (info?.needsCost) {
        if (toUnitCostInput(v.unitCost) === null) fail('unitCost', 'Enter the price per unit: more than 0, at most 4 decimals');
        if (!v.paymentMethod) fail('paymentMethod', 'Choose how it was paid');
      }
      if (info?.needsReason && !v.reason.trim()) fail('reason', v.type === 'USAGE' ? 'Say what it was used for' : 'Say why the count changed');
      if (v.reason.length > 255) fail('reason', 'Use at most 255 characters');
    });
}

/** Server field names to form field names, for VALIDATION_FAILED details. */
const serverFields: Record<string, keyof Values> = {
  quantityDelta: 'quantity',
  unitCost: 'unitCost',
  reason: 'reason',
  occurredOn: 'occurredOn',
  productId: 'productId',
  branchId: 'branchId',
  paymentMethod: 'paymentMethod',
  type: 'type',
};

export function RecordMovementPage() {
  const [params] = useSearchParams();
  const { can } = useSession();
  const products = useProducts();
  const branches = useBranches();
  const record = useRecordMovement();
  const [saved, setSaved] = useState<{ movement: Movement; productName: string; unit: string; branch: string } | null>(null);

  const today = manilaToday();
  const earliest = can('BACKDATE_FREELY') ? undefined : addDays(today, -ASSISTANT_BACKDATE_DAYS);
  const allowedTypes = recordableTypes(can as (c: Capability) => boolean);
  const requested = params.get('type') as MovementType | null;
  const initialType = requested && allowedTypes.includes(requested) ? requested : '';

  const schema = useMemo(() => schemaFor(today, earliest), [today, earliest]);
  const { control, register, handleSubmit, getValues, reset, setError, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { type: initialType, productId: '', branchId: '', quantity: '', direction: 'add', occurredOn: today, unitCost: '', paymentMethod: '', reason: '' },
  });

  // useWatch re-renders this form on change and is safe for the React compiler (unlike watch()).
  const [type, productId, branchId, quantity, direction] = useWatch({ control, name: ['type', 'productId', 'branchId', 'quantity', 'direction'] });
  const info = type ? movementTypes[type as MovementType] : undefined;
  const balances = useBalances(branchId ? Number(branchId) : undefined);

  const activeProducts = (products.data ?? []).filter((p) => p.active !== false);
  const activeBranches = (branches.data ?? []).filter((b) => b.active !== false);
  const product = activeProducts.find((p) => String(p.id) === productId);
  const unit = product?.unit ?? 'units';

  // The sign comes from the type (or the chosen direction for adjustments), never from the typed number.
  const sign = info?.direction === 'remove' || (info?.direction === 'either' && direction === 'remove') ? -1 : 1;
  const typed = /^\d+$/.test(quantity.trim()) ? Number(quantity) : undefined;
  // Zero only when a loaded balance list has no row for the product; while loading or after a failure it is unknown.
  const now = productId && branchId && balances.isSuccess ? (balances.data.find((b) => String(b.productId) === productId)?.quantity ?? 0) : undefined;
  const after = now !== undefined && typed !== undefined ? now + sign * typed : undefined;

  const onSubmit = handleSubmit(async (v) => {
    const movementType = v.type as MovementType;
    const cost = movementTypes[movementType].needsCost ? toUnitCostInput(v.unitCost) : null;
    try {
      const movement = await record.mutateAsync({
        type: movementType,
        productId: Number(v.productId),
        branchId: Number(v.branchId),
        quantityDelta: sign * Number(v.quantity),
        occurredOn: v.occurredOn,
        // Sent as typed (up to 4 decimals); no arithmetic is done on it in the browser.
        ...(cost !== null ? { unitCost: Number(cost), paymentMethod: v.paymentMethod as PaymentMethod } : {}),
        ...(v.reason.trim() ? { reason: v.reason.trim() } : {}),
      });
      setSaved({ movement, productName: product?.name ?? '', unit, branch: branchName(branches.data, Number(v.branchId)) });
    } catch (error) {
      // Field problems go next to their fields; anything else shows above the form (record.error).
      if (error instanceof ApiError) {
        for (const [field, message] of Object.entries(error.fieldErrors)) {
          const target = serverFields[field];
          if (target) setError(target, { message });
        }
      }
    }
  });

  const recordAnother = () => {
    // Keep the type, branch and date: people usually record several items from the same delivery or count.
    const current = getValues();
    reset({ ...current, productId: '', quantity: '', direction: 'add', unitCost: '', reason: '' });
    record.reset();
    setSaved(null);
  };

  if (products.isPending || branches.isPending)
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Record stock movement" />
        <Skeleton label="Loading products and branches" />
      </div>
    );
  if (products.isError || branches.isError)
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Record stock movement" />
        <ErrorState error={products.error ?? branches.error} onRetry={() => void (products.refetch(), branches.refetch())} />
      </div>
    );

  if (saved) {
    const m = saved.movement;
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Record stock movement" />
        <Alert tone="info" title="Saved.">
          {movementTypes[m.type ?? 'PURCHASE'].label}: {formatDelta(m.quantityDelta ?? 0)} {saved.unit} of {saved.productName} at {saved.branch}, dated{' '}
          {formatDay(m.occurredOn ?? today)}
          {m.unitCost != null && can('VIEW_COST_AND_PROFIT') ? ` at ${formatUnitCost(m.unitCost)} each` : ''}.
        </Alert>
        <div className="flex flex-wrap gap-3">
          <Button onClick={recordAnother}>Record another</Button>
          <Link to="/stock" className={buttonStyles({ variant: 'secondary' })}>
            Back to stock
          </Link>
          <Link to={`/stock/history?productId=${m.productId}&branchId=${m.branchId}`} className={buttonStyles({ variant: 'ghost' })}>
            See its history
          </Link>
        </div>
      </div>
    );
  }

  const nonFieldError = record.error && !(record.error instanceof ApiError && Object.keys(record.error.fieldErrors).length > 0) ? record.error : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Record stock movement" description="Stock history is never edited: a mistake is corrected with a new movement." />
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6 rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-[var(--shadow-card)] tablet:p-6">
        {nonFieldError ? (
          <Alert tone="error" requestId={nonFieldError instanceof ApiError && nonFieldError.status >= 500 ? nonFieldError.requestId : undefined}>
            {describeError(nonFieldError)}
          </Alert>
        ) : null}

        <Controller
          control={control}
          name="type"
          render={({ field, fieldState }) => (
            <ChoiceCards
              legend="What happened?"
              name="type"
              value={(field.value as MovementType) || undefined}
              onChange={field.onChange}
              error={fieldState.error?.message}
              choices={allowedTypes.map((t) => ({ value: t, label: movementTypes[t].label, description: movementTypes[t].description, icon: icons[t] }))}
            />
          )}
        />

        {info ? (
          <>
            <div className="grid gap-4 tablet:grid-cols-2">
              <SelectField
                label="Product"
                placeholder="Choose a product"
                options={activeProducts.map((p) => ({ value: String(p.id), label: `${p.name} (${p.unit})` }))}
                error={formState.errors.productId?.message}
                {...register('productId')}
              />
              <SelectField
                label="Branch"
                placeholder="Choose a branch"
                options={activeBranches.map((b) => ({ value: String(b.id), label: b.name ?? `Branch ${b.id}` }))}
                error={formState.errors.branchId?.message}
                {...register('branchId')}
              />
            </div>

            {info.direction === 'either' ? (
              <fieldset className="flex flex-col gap-1">
                <legend className="mb-1 text-sm font-semibold">Direction</legend>
                <div className="flex flex-wrap gap-4">
                  <label className="inline-flex min-h-11 items-center gap-2">
                    <input type="radio" value="add" className="size-4 accent-[var(--color-brand)]" {...register('direction')} />
                    <ArrowDownToLine aria-hidden className="size-4 text-muted" /> Add to stock (found more)
                  </label>
                  <label className="inline-flex min-h-11 items-center gap-2">
                    <input type="radio" value="remove" className="size-4 accent-[var(--color-brand)]" {...register('direction')} />
                    <ArrowUpFromLine aria-hidden className="size-4 text-muted" /> Remove from stock (found less)
                  </label>
                </div>
              </fieldset>
            ) : null}

            <div className="grid gap-4 tablet:grid-cols-2">
              <TextField
                label={`Quantity (${unit})`}
                inputMode="numeric"
                autoComplete="off"
                help={info.direction === 'remove' ? 'Type how many were used; it is taken off the balance.' : undefined}
                error={formState.errors.quantity?.message}
                {...register('quantity')}
              />
              <TextField
                label="Date"
                type="date"
                max={today}
                min={earliest}
                help={earliest ? `From ${formatDay(earliest)} to today.` : 'Today or any earlier day.'}
                error={formState.errors.occurredOn?.message}
                {...register('occurredOn')}
              />
            </div>

            {productId && branchId ? (
              now !== undefined ? (
                <BalancePreview branch={branchName(branches.data, Number(branchId))} unit={unit} now={now} after={after} />
              ) : balances.isError ? (
                <Alert tone="warning">
                  The current balance at {branchName(branches.data, Number(branchId))} could not be loaded. You can still save; the server checks the
                  stock.
                </Alert>
              ) : (
                <p className="rounded-[var(--radius-control)] bg-bg px-4 py-3 text-muted" aria-live="polite">
                  Checking the balance at {branchName(branches.data, Number(branchId))}…
                </p>
              )
            ) : null}

            {info.needsCost ? (
              <div className="grid gap-4 tablet:grid-cols-2">
                <TextField
                  label="Price per unit (₱)"
                  inputMode="decimal"
                  autoComplete="off"
                  help="Up to 4 decimals. It updates the average cost."
                  error={formState.errors.unitCost?.message}
                  {...register('unitCost')}
                />
                <SelectField
                  label="Paid by"
                  placeholder="Choose how it was paid"
                  options={paymentMethods.map((m) => ({ value: m.value, label: m.label }))}
                  error={formState.errors.paymentMethod?.message}
                  {...register('paymentMethod')}
                />
              </div>
            ) : null}

            <TextAreaField
              label={info.needsReason ? 'Reason' : 'Note (optional)'}
              maxLength={255}
              error={formState.errors.reason?.message}
              {...register('reason')}
            />

            <div className="flex flex-wrap gap-3">
              <Button type="submit" busy={formState.isSubmitting}>
                Save {info.label.toLowerCase()}
              </Button>
              <Link to="/stock" className={buttonStyles({ variant: 'ghost' })}>
                Cancel
              </Link>
            </div>
          </>
        ) : null}
      </form>
    </div>
  );
}

/** "Now 300 → after 320" for the chosen product and branch; warns when the result would be below zero. */
function BalancePreview({ branch, unit, now, after }: { branch: string; unit: string; now: number; after: number | undefined }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="rounded-[var(--radius-control)] bg-bg px-4 py-3 tabular" aria-live="polite">
        At {branch}: <strong>{formatQuantity(now)}</strong> {unit} now
        {after !== undefined ? (
          <>
            {' '}
            → <strong>{formatQuantity(after)}</strong> after saving
          </>
        ) : null}
        .
      </p>
      {after !== undefined && after < 0 ? (
        <Alert tone="warning">
          Only {formatQuantity(now)} {unit} in stock at {branch}. Saving will be refused unless the count is wrong; record an adjustment first if it is.
        </Alert>
      ) : null}
    </div>
  );
}
