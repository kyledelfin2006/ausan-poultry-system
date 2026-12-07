/** Expense form for both capabilities, with Manila date limits and no browser-side money calculations. */
import { useMemo, useState } from 'react';
import * as z from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { useSession } from '@/auth/session';
import { ApiError, describeError } from '@/api/errors';
import type { PaymentMethod, RecordExpense } from '@/api/types';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/Alert';
import { Button, buttonStyles } from '@/components/ui/Button';
import { SelectField, TextAreaField, TextField } from '@/components/ui/Field';
import { addDays, formatDay, manilaToday } from '@/lib/dates';
import { formatMoney, toMoneyInput } from '@/lib/money';
import { paymentMethods } from '@/lib/paymentMethods';
import { useRecordExpense } from './queries';

interface Values {
  amount: string;
  method: string;
  occurredOn: string;
  description: string;
}

function expenseSchema(today: string, earliest: string | undefined) {
  return z.object({
    amount: z.string(),
    method: z.string(),
    occurredOn: z.string(),
    description: z.string(),
  }).superRefine((values, context) => {
    const fail = (field: keyof Values, message: string) => context.addIssue({ code: 'custom', path: [field], message });
    const amount = toMoneyInput(values.amount);
    if (amount === null || Number(amount) <= 0) fail('amount', 'Enter an amount above ₱0 with at most 2 decimals');
    if (!paymentMethods.some((option) => option.value === values.method)) fail('method', 'Choose how it was paid');
    if (!values.occurredOn) fail('occurredOn', 'Enter the date');
    else if (values.occurredOn > today) fail('occurredOn', 'The date cannot be in the future');
    else if (earliest && values.occurredOn < earliest) fail('occurredOn', 'Assistants can record expenses up to 7 days back (from ' + formatDay(earliest) + ')');
    if (!values.description.trim()) fail('description', 'Describe the expense');
    if (values.description.length > 255) fail('description', 'Use at most 255 characters');
  });
}

const serverFields: Record<string, keyof Values> = {
  amount: 'amount',
  method: 'method',
  occurredOn: 'occurredOn',
  description: 'description',
};

/** Records an expense and returns to the ledger after a successful save. */
export function RecordExpensePage() {
  const today = manilaToday();
  const { can } = useSession();
  const earliest = can('BACKDATE_FREELY') ? undefined : addDays(today, -7);
  const schema = useMemo(() => expenseSchema(today, earliest), [earliest, today]);
  const record = useRecordExpense();
  const [saved, setSaved] = useState<RecordExpense | null>(null);
  const { register, handleSubmit, reset, setError, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { amount: '', method: '', occurredOn: today, description: '' },
  });

  const submit = handleSubmit(async (values) => {
    const amount = toMoneyInput(values.amount);
    if (amount === null) return;
    const body: RecordExpense = {
      amount: Number(amount),
      method: values.method as PaymentMethod,
      occurredOn: values.occurredOn,
      description: values.description.trim(),
    };
    try {
      await record.mutateAsync(body);
      setSaved(body);
    } catch (error) {
      if (error instanceof ApiError) {
        for (const [field, message] of Object.entries(error.fieldErrors)) {
          const target = serverFields[field];
          if (target) setError(target, { message });
        }
      }
    }
  });

  const header = <PageHeader title="Record expense" description="Record money paid out. The expense is added to the append-only ledger." />;
  if (saved) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <Alert tone="info" title="Expense recorded.">
          {formatMoney(saved.amount)} · {paymentMethods.find((option) => option.value === saved.method)?.label} · {formatDay(saved.occurredOn)}
          <br />
          {saved.description}
        </Alert>
        <div className="flex flex-wrap gap-3">
          <Button
            onClick={() => {
              reset({ amount: '', method: '', occurredOn: today, description: '' });
              record.reset();
              setSaved(null);
            }}
          >
            Record another
          </Button>
          <Link to="/finance" className={buttonStyles({ variant: 'secondary' })}>Back to finance</Link>
        </div>
      </div>
    );
  }

  const nonFieldError = record.error && !(record.error instanceof ApiError && Object.keys(record.error.fieldErrors).length) ? record.error : null;
  return (
    <div className="flex flex-col gap-6">
      {header}
      <form onSubmit={submit} noValidate className="flex max-w-3xl flex-col gap-5 rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-[var(--shadow-card)] tablet:p-6">
        {nonFieldError ? (
          <Alert tone="error" requestId={nonFieldError instanceof ApiError && nonFieldError.status >= 500 ? nonFieldError.requestId : undefined}>
            {describeError(nonFieldError)}
          </Alert>
        ) : null}
        <div className="grid gap-4 tablet:grid-cols-2">
          <TextField label="Amount (₱)" inputMode="decimal" autoComplete="off" maxLength={16} {...register('amount')} error={formState.errors.amount?.message} />
          <SelectField label="Paid by" placeholder="Choose a method" options={paymentMethods} {...register('method')} error={formState.errors.method?.message} />
          <TextField
            label="Date"
            type="date"
            max={today}
            min={earliest}
            help={earliest ? 'Assistants may backdate up to 7 days.' : undefined}
            {...register('occurredOn')}
            error={formState.errors.occurredOn?.message}
          />
        </div>
        <TextAreaField label="Description" maxLength={255} {...register('description')} error={formState.errors.description?.message} />
        <div className="flex flex-wrap gap-3">
          <Button type="submit" busy={record.isPending}>Save expense</Button>
          <Link to="/finance" className={buttonStyles({ variant: 'ghost' })}>Cancel</Link>
        </div>
      </form>
    </div>
  );
}
