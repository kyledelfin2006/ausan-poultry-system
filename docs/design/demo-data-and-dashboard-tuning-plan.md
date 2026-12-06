# Demo data and dashboard tuning: implementation plan

Status: **approved and implemented.** Decisions taken: edit V5 in place (no new migration, documented in `data-model.md`), drop the cancelled and returned examples, keep profit as one quiet line.

## 1. What was asked

1. Re-price the packages: Small 55,000, Medium 120,000, Commercial 480,000 PHP.
2. Starter (demo) data should be **stock-heavy and transaction-light**: 2 to 4 deliveries, a small revenue, so the owner
   can add and alter things without fighting existing numbers.
3. Fix the dashboard sentence "Net sales are -₱160,000.00 today after cancellations, with -₱100,000.00 collected."
4. Keep the dashboard light on profit and numbers so it is easy to play with.

## 2. What I found

### 2.1 Package prices

`V5__packages_and_delivery.sql` seeds Small 70,000, Medium 160,000, Commercial 700,000. Contents (per package):

| Package | Chicken | Cage | Nipple | Feeders | Feed | Cost at demo unit costs | New price | Gross margin |
|---|---|---|---|---|---|---|---|---|
| Small | 24 | 2 | 8 | 4 | 6 | 18,520 | 55,000 | 36,480 |
| Medium | 96 | 4 | 24 | 8 | 16 | 52,280 | 120,000 | 67,720 |
| Commercial | 480 | 10 | 120 | 40 | 80 | 246,400 | 480,000 | 233,600 |

All three stay profitable at the demo unit costs (180, 1,500, 25, 350, 1,600), so no cost change is needed.

### 2.2 Why net sales is negative

Not a calculation bug. `DeliveryDemoSeed` backdates the sales (3 to 6 days ago) but `DeliveryService.cancel`, `return`
and `refund` stamp their reversing rows with `LocalDate.now(clock)`, which is correct for real life (append-only
ledger, the correction happens today). Seeding all of it in one startup therefore puts the reversal of the 70,000
cancelled and 160,000 returned sales, and the 100,000 refund, **on today** with no matching sale on today.
Today's net sales and collected both go negative.

The same thing can happen in real use (cancel an old delivery on a day with no sales), so the page must word it well
even after the data is fixed. See 4.4.

### 2.3 Seed stock is too small for the new packages

Per branch the seed buys 300 chicken, 20 cage, 100 nipple, 40 feeders, 60 feed. One Commercial needs 480 chicken, so
Commercial cannot be sold at all. The demo is also not "stock-heavy" relative to the sales.

## 3. Target demo data

### 3.1 Stock (both branches, bought two weeks ago)

| Product | Quantity | Unit cost | Value per branch |
|---|---|---|---|
| Chicken | 1,200 | 180.00 | 216,000 |
| Cage | 40 | 1,500.00 | 60,000 |
| Nipple | 500 | 25.00 | 12,500 |
| Feeders | 120 | 350.00 | 42,000 |
| Feed | 200 | 1,600.00 | 320,000 |

About 650,500 per branch, 1.3 million in total. Two Commercial packages fit in each branch with room left. Water jug
stays as is (4 on hand, reorder level 10) so the low-stock alert still has one example. Seed purchases stay dated two
weeks back, so they fall outside the 7-day range and the dashboard's "today" figures are not dominated by them.

### 3.2 Deliveries (3, all coherent, no reversals)

| When | By | Branch | Package | Payment | Status | Amount |
|---|---|---|---|---|---|---|
| 2 days ago | owner | Aklan | Small x1 | cash | done | 55,000 |
| yesterday | assistant | Antique | Medium x1 | GCash | done | 120,000 |
| now (2 h out) | assistant | Aklan | Small x1 | cash | on the road | 55,000 |

Revenue to date 175,000 against 1.3 million of stock. Nothing is cancelled or returned, so no day shows negative sales.

### 3.3 Expenses

Keep one: truck fuel 2,500 (assistant, yesterday). Drop the 12,000 weekly wages so the numbers stay small.

### 3.4 What is lost

The demo no longer arrives with a cancelled or returned delivery, or a "retained payment". Those are worth seeing, but
they are the cause of the negative numbers and the user wants a calm start. They are one click away (cancel the
on-the-road delivery as owner). Mention this in the demo notes in `docs/operations.md`.

## 4. Changes

### 4.1 Package prices (decision needed, see 6.1)

- **Option A (recommended): demo only.** A new `CatalogDemoSeed` step (order 50) sets the three list prices through
  `CatalogApi`, writing the normal audit rows. Real data and the baseline migration are untouched.
- Option B: new migration `V8__retune_package_prices.sql` updating `sales_package.price`. This changes prices for any
  real database too, and `V5` must not be edited once applied.

### 4.2 Seed code

- `StockDemoSeed`: new quantities per 3.1; keep the water jug purchase and reorder level.
- `DeliveryDemoSeed`: replace the five deliveries with the three in 3.2; update the class Javadoc.
- `FinanceDemoSeed`: single fuel expense; update Javadoc.

### 4.3 Tests

- `DemoDataTests.assertSeededState`: summary becomes `active 1, done 2, cancelled 0, returned 0`; replace the
  `retainedOnCancelledDeliveries = 130000.00` assertion with `0.00`. Add an assertion that today's net sales is not
  negative (the regression for 2.2).
- Tests that mention 70,000/160,000/700,000 use their own fixtures and migration data. Re-run them: `ReportTests`,
  `DeliveryTests`, `DeliveryApiTests`, `DeliveryQuoteTests`, `AuditChangesTests`. Any that read the migration prices
  change only if Option B is chosen.
- Frontend fixtures keep their own numbers; no change.

### 4.4 Dashboard

1. **Reversal-day wording** (`DashboardPage.tsx`). When `soldToday < 0`, say what happened instead of printing a
   negative "net sales":
   "No new sales today. Cancellations and returns took back ₱160,000.00 of earlier sales, and ₱100,000.00 was
   refunded." Collected below zero reads "refunded". The amounts are the server's values with the sign dropped for
   display (formatting, not arithmetic).
2. **Lighter on profit and numbers.** Owner view only (still capability gated):
   - Month card keeps the bars but drops the printed profit figure; profit shows as one quiet line, not a headline.
   - Hero cards keep one number each (sales, collected), the rest stays shape, as in the redesign plan.
   - No new numbers are added.
3. Update `dashboard.test.tsx` for the new sentence; keep the axe check.
4. Update the section 7.2 copy in `ui-design.md` and the status of `dashboard-redesign-plan.md`.

### 4.5 Docs

`README.md` and `docs/operations.md` demo sections (what the demo contains), `docs/api/rules.md` and
`docs/architecture/ledger-and-concurrency.md` only if they quote the old prices as examples.

## 5. Verification

- `./mvnw test -DexcludedGroups=integration` (no Docker) plus `./mvnw test -Dgroups=integration` (Docker) for
  `DemoDataTests`.
- `npm --prefix frontend test`, `lint`, `typecheck`, `build`.
- Run the demo, check as owner and assistant in the browser: dashboard has no negative figures, three deliveries,
  Commercial can be quoted and sold at both branches.
- Report only what actually ran. If Docker is off, the PostgreSQL tests will be reported as not run.

## 6. Decisions I need from you

1. **Prices: demo only (A) or for every database (B)?** I recommend A. Choose B if 55k/120k/480k are your real prices.
2. **Drop the cancelled and returned examples from the demo?** I recommend yes (section 3.4). The alternative is
   keeping them and dating the reversals the same day as the sale, which needs a seed-only clock change and is more
   code for less clarity.
3. **"Light on profit"**: do you want profit hidden on the dashboard entirely for now, or kept as one quiet line?
   I recommend the quiet line.

## 7. Order of work

1. Seed data and prices (4.1, 4.2) with `DemoDataTests` (4.3). 
2. Dashboard wording and profit weight (4.4) with its tests.
3. Docs (4.5), then the full verification (5), then commit on the same branch as PR #31 unless you prefer a new one.
