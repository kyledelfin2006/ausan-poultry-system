/**
 * Step 2 of a new delivery (ui-design.md §7.3): the packages on sale, each added with one button and counted with a
 * stepper, its contents laid out as a load list so packages can be compared. Below desktop width, where the review is
 * far down the page, a running total stays in view. Every amount shown for a chosen package is the server's quote.
 */
import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link } from 'react-router';
import type { DeliveryQuote, SalesPackage } from '@/api/types';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { FieldError, TextField } from '@/components/ui/Field';
import { Money } from '@/components/ui/Money';
import { cn } from '@/lib/cn';
import { formatMoney, toMoneyInput } from '@/lib/money';
import { formatQuantity } from '@/lib/numbers';
import type { LineDraft, LineProblems } from './lines';

type QuotedLine = NonNullable<DeliveryQuote['lines']>[number];

/** Where the server's price for the chosen packages stands; amounts are shown only when it is `ready`. */
export type Pricing =
  | { state: 'no-branch' | 'invalid' | 'updating' | 'failed' }
  | { state: 'ready'; quote: DeliveryQuote; branch: string };

interface PackagePickerProps {
  packages: SalesPackage[];
  drafts: Record<number, LineDraft>;
  problems: Record<number, LineProblems>;
  pricing: Pricing;
  /** Whether the user may add packages to the catalog, for the empty list. */
  canManageCatalog: boolean;
  /** A new object adds or changes the package's draft; null removes it. */
  onChange: (packageId: number, draft: LineDraft | null) => void;
  onContinue: () => void;
}

const linkButton =
  'inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-control)] font-semibold text-brand underline underline-offset-4 hover:text-brand-hover';

export function PackagePicker({ packages, drafts, problems, pricing, canManageCatalog, onChange, onContinue }: PackagePickerProps) {
  const [announcement, setAnnouncement] = useState('');

  if (packages.length === 0)
    return (
      <p className="text-muted">
        No packages to sell yet.{' '}
        {canManageCatalog ? (
          <Link to="/catalog?tab=packages" className={linkButton}>
            Add a package
          </Link>
        ) : null}
      </p>
    );

  const quoted = pricing.state === 'ready' ? (pricing.quote.lines ?? []) : [];
  const short = pricing.state === 'ready' ? (pricing.quote.products ?? []).filter((p) => (p.shortfall ?? 0) > 0) : [];

  return (
    <>
      <p className="-mt-2 text-sm text-muted">Add one or more. What is inside a package cannot be changed.</p>
      {/* The scroll margin keeps a focused control from ending up behind the running total. */}
      <ul className="flex flex-col max-desktop:[&_button]:scroll-mb-44 max-desktop:[&_input]:scroll-mb-44">
        {packages.map((pkg) => (
          <PackageRow
            key={pkg.id}
            pkg={pkg}
            draft={drafts[pkg.id!]}
            problems={problems[pkg.id!]}
            quoted={quoted.find((l) => l.packageId === pkg.id)}
            onChange={(draft) => {
              setAnnouncement(draft ? '' : `${pkg.name} removed.`);
              onChange(pkg.id!, draft);
            }}
          />
        ))}
      </ul>
      <p role="status" className="sr-only">
        {announcement}
      </p>

      {pricing.state === 'ready' && short.length > 0 ? (
        <div className="desktop:hidden">
          <Alert tone="warning" title={`${pricing.branch} does not have enough.`}>
            Still needed: {short.map((p) => `${formatQuantity(p.shortfall ?? 0)} ${p.unit} of ${p.productName}`).join(', ')}.
          </Alert>
        </div>
      ) : null}

      <RunningTotal drafts={drafts} pricing={pricing} onContinue={onContinue} />
    </>
  );
}

interface PackageRowProps {
  pkg: SalesPackage;
  draft: LineDraft | undefined;
  problems: LineProblems | undefined;
  quoted: QuotedLine | undefined;
  onChange: (draft: LineDraft | null) => void;
}

function PackageRow({ pkg, draft, problems, quoted, onChange }: PackageRowProps) {
  const errorId = useId();
  const addButton = useRef<HTMLButtonElement>(null);
  const quantityInput = useRef<HTMLInputElement>(null);
  const priceInput = useRef<HTMLInputElement>(null);
  const priceLink = useRef<HTMLButtonElement>(null);
  const name = pkg.name ?? `Package ${pkg.id}`;
  const quantity = draft && !problems?.quantity ? Number(draft.quantity) : 0;
  const typedPrice = draft?.overridePrice && !problems?.price ? toMoneyInput(draft.price) : null;
  const changedPrice = typedPrice !== null && Number(typedPrice) !== Number(pkg.price) ? typedPrice : null;

  // Each action removes the control that was pressed, so render first and move focus to what replaced it.
  const apply = (next: LineDraft | null) => flushSync(() => onChange(next));
  const add = () => {
    apply({ quantity: '1', overridePrice: false, price: '' });
    quantityInput.current?.focus();
  };
  const less = () => {
    if (quantity > 1) return onChange({ ...draft!, quantity: String(quantity - 1) });
    apply(null);
    addButton.current?.focus();
  };

  return (
    // Rows are separated by rules; only a chosen package gets a box, so the choice is what stands out.
    <li
      className={cn(
        'border-2 px-2 py-4 tablet:px-3',
        draft ? 'my-2 rounded-[var(--radius-card)] border-brand' : 'border-transparent border-t-border first:border-t-transparent',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg">{name}</h3>
          <p className="font-semibold">
            {changedPrice ? (
              <>
                <span className="sr-only">Usual price </span>
                <s className="mr-2 font-normal text-muted">{formatMoney(pkg.price ?? 0)}</s>
                <span className="sr-only">, this delivery </span>
                <Money amount={changedPrice} />
              </>
            ) : (
              <Money amount={pkg.price ?? 0} />
            )}{' '}
            <span className="text-sm font-normal text-muted">per package</span>
          </p>
        </div>
        {draft ? (
          <div role="group" aria-label={`Number of ${name}`} className="flex">
            <Button
              variant="secondary"
              className="min-w-12 rounded-r-none px-3"
              aria-label={quantity > 1 ? `One less ${name}` : `Remove ${name}`}
              onClick={less}
            >
              {quantity > 1 ? '−' : 'Remove'}
            </Button>
            <input
              ref={quantityInput}
              className="min-h-11 w-16 border-y border-border-strong bg-surface text-center font-heading text-lg font-bold aria-[invalid=true]:border-error-fg"
              inputMode="numeric"
              autoComplete="off"
              aria-label={`Number of ${name}`}
              aria-invalid={problems?.quantity ? true : undefined}
              aria-describedby={problems?.quantity ? errorId : undefined}
              value={draft.quantity}
              onChange={(e) => onChange({ ...draft, quantity: e.target.value })}
            />
            <Button
              variant="secondary"
              className="min-w-12 rounded-l-none px-3"
              aria-label={`One more ${name}`}
              onClick={() => onChange({ ...draft, quantity: String(quantity + 1) })}
            >
              +
            </Button>
          </div>
        ) : (
          <Button ref={addButton} aria-label={`Add ${name}`} onClick={add}>
            Add
          </Button>
        )}
      </div>
      {problems?.quantity ? (
        <div className="mt-2">
          <FieldError id={errorId} message={problems.quantity} />
        </div>
      ) : null}

      <p className="mt-3 mb-1 text-sm text-muted">{quantity > 1 ? `In ${formatQuantity(quantity)} packages` : 'In each package'}</p>
      {/* The 1 px gap over a border-coloured background draws the lines between the cells. */}
      <dl className="flex flex-wrap gap-px overflow-hidden rounded-[var(--radius-control)] border border-border bg-border tabular">
        {(pkg.items ?? []).map((item) => (
          <div key={item.productId} className="flex flex-[1_1_4.5rem] flex-col-reverse justify-end bg-surface p-2">
            <dt className="text-xs text-muted">{item.productName}</dt>
            {/* Counting goods is fine in the browser; only money must come from the server. */}
            <dd className="font-heading text-xl font-bold">{formatQuantity((item.quantity ?? 0) * Math.max(1, quantity))}</dd>
          </div>
        ))}
      </dl>

      {draft ? (
        <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
          {draft.overridePrice ? (
            <div className="flex flex-wrap items-end gap-3">
              <TextField
                ref={priceInput}
                className="w-48"
                label="Price per package (₱)"
                inputMode="decimal"
                autoComplete="off"
                value={draft.price}
                error={problems?.price}
                onChange={(e) => onChange({ ...draft, price: e.target.value })}
              />
              <button
                type="button"
                className={linkButton}
                onClick={() => {
                  apply({ ...draft, overridePrice: false, price: '' });
                  priceLink.current?.focus();
                }}
              >
                Use {formatMoney(pkg.price ?? 0)}
              </button>
            </div>
          ) : (
            <button
              ref={priceLink}
              type="button"
              className={linkButton}
              aria-label={`Change price of ${name}`}
              onClick={() => {
                apply({ ...draft, overridePrice: true, price: String(pkg.price ?? '') });
                priceInput.current?.focus();
                priceInput.current?.select();
              }}
            >
              Change price
            </button>
          )}
          {quoted ? (
            <p className="ml-auto text-right tabular">
              <span className="block text-sm text-muted">
                {formatQuantity(quoted.quantity ?? 0)} × {formatMoney(quoted.unitPrice ?? 0)}
              </span>
              <Money amount={quoted.lineTotal ?? 0} className="font-heading text-xl font-bold" />
            </p>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

const pricingNotes = {
  'no-branch': 'Choose a branch to see the total.',
  invalid: 'Fix the marked package to see the total.',
  updating: 'Updating total…',
  failed: 'The total could not be calculated.',
};

/** The count and total of the chosen packages, kept in view while choosing; desktop has the review panel instead. */
function RunningTotal({ drafts, pricing, onContinue }: Pick<PackagePickerProps, 'drafts' | 'pricing' | 'onContinue'>) {
  const chosen = Object.values(drafts);
  const count = chosen.reduce((sum, d) => sum + (/^\d+$/.test(d.quantity.trim()) ? Number(d.quantity) : 0), 0);
  return (
    // Phones: sit on top of the fixed bottom bar, with room below for its raised (+) button.
    <div className="sticky bottom-[calc(3.5rem+1px+env(safe-area-inset-bottom))] z-10 -mx-4 -mb-4 flex min-h-20 items-center justify-between gap-3 rounded-b-[var(--radius-card)] border-t-2 border-brand bg-surface px-4 pt-3 pb-6 tablet:bottom-0 tablet:-mx-6 tablet:-mb-6 tablet:px-6 tablet:pb-3 desktop:hidden">
      {chosen.length === 0 ? (
        <p className="text-muted">No packages added yet.</p>
      ) : (
        <>
          <p className="min-w-0">
            <span className="block text-sm text-muted">
              {formatQuantity(count)} {count === 1 ? 'package' : 'packages'}
            </span>
            {pricing.state === 'ready' ? (
              <Money amount={pricing.quote.total ?? 0} className="font-heading text-xl font-bold" />
            ) : (
              <span className="text-sm font-semibold">{pricingNotes[pricing.state]}</span>
            )}
          </p>
          <Button variant="secondary" onClick={onContinue}>
            Continue to trip
          </Button>
        </>
      )}
    </div>
  );
}
