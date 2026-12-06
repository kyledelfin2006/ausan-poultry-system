# Dashboard redesign plan

Status: **approved and implemented** on `feat/ui-phase4-dashboard-finance` (uncommitted). Decisions: hand-written SVG, no percent change, 3 h "out a while" threshold, no quick "Mark done". One correction to the mockup: it printed "still to collect" amounts, which is browser money arithmetic, so the built page shows only the shaded gap and server amounts. The visual target is
[mockups/dashboard-mockup.html](mockups/dashboard-mockup.html); open it in a browser, switch Owner/Assistant and 7/30 days.

Scope: `frontend/src/features/dashboard/` (currently uncommitted on `feat/ui-phase4-dashboard-finance`). No backend or
OpenAPI change: every chart is drawn from data the existing endpoints already return.

## 1. Critique of the current dashboard

Seen against Nielsen's heuristics and the Laws of UX. Severity: 3 major, 2 minor, 1 cosmetic.

| # | Finding | Principle | Sev | Fix |
|---|---|---|---|---|
| 1 | Up to 12 money figures on first screen (6 Today, 6 Month to date), all the same size and weight, all links. Nothing says which one matters. | Visual hierarchy, Von Restorff, H8 | 3 | One sentence for today, one profit figure for the month, charts for the rest. |
| 2 | Today and Month to date repeat the same six labels, so the eye must compare two grids cell by cell. | Working memory, Miller | 3 | Show the relationship (sales vs collected, gap shaded) instead of two tables. |
| 3 | One chart only, paired bars with no value labels, no hover and no axis scale. Users must open a table to read any number. | H1, H6 recognition over recall | 3 | Line chart with y-axis scale, shaded gap, hover and keyboard readout. Keep the table as the accessible fallback. |
| 4 | "Needs attention" is four equal text cells; a count of 0 reads the same as a problem. | Von Restorff, Selective attention | 2 | Rows with icon, plain words and one number; a row with nothing to do collapses to a calm "All clear" line. |
| 5 | Low stock is a list of names and counts; how low is invisible. Reorder level is in the data but unused. | H6, Tesler's Law | 2 | Bars with a reorder tick. Red when at or below it. |
| 6 | Links styled as underlined money (`₱18,450` is a link). Users cannot tell numbers from actions. | Similarity, H4 | 1 | Numbers are text; one clear "Open ledger" or "View all" link per card. |

What works and stays: role-shaped figures (assistant never sees cost or profit), skeleton/error/empty states, the
data-table fallback, tokens, tabular numbers, 44 px targets, reduced-motion handling.

## 2. Principles for the new layout

1. **One answer per card.** Each card answers a single question, so a card needs one headline, not a grid.
2. **Words first, then a picture, then exact numbers on demand.** The headline is a sentence; charts carry shape;
   exact values appear on hover/focus and in the table.
3. **Spend colour once.** Brand red = sales and anything at or below reorder. Dark yolk = money collected. Yolk tint =
   the gap between them (the memorable element: the money you have not collected yet). Greens, blues, greys only for
   status, always beside a word.
4. **Posture: transient.** The owner glances for under a minute, so the answer must read in five seconds.

Less numbers, honestly counted: today the owner sees 12 figure cells plus 4 attention cells, all in the same weight
(about 16 competing figures). The mockup promotes five (sold, collected, deliveries on the road, low-stock products,
profit) to large type and shows the rest as small labels, chart marks or hover readouts. The total printed count does not
fall as far as the number of things competing for attention, which is the point: shape replaces reading.

## 3. Layout

```
[Sales and collections: headline sentence + 7/30 day chart]   [Needs attention: 3 rows]
[Collected today ring] [Deliveries by status donut] [Stock to reorder bars]
[Month to date (owner): profit + comparison bars]
[On the road now: every active delivery, longest out first]
```

Desktop: 2:1 hero row, then three equal cards. Tablet: two columns. Phone: one column in the same order. Assistant
view drops Month to date and anything involving cost, profit or inventory value; the rest is unchanged.

## 4. Components and data

| Component | New file | Data (already fetched) | Notes |
|---|---|---|---|
| `SalesCollectionsChart` (rewrite) | `charts/LineGapChart.tsx` | `reports/series` points: `netSales`, `netCollected` | Path maths only scales to pixels. Range toggle 7/30 days re-queries series with a different `from`. Pointer and arrow-key readout. |
| `CollectedRing` | `charts/Ring.tsx` | `dashboard.today.netCollected` of `netSales` | Arc length is geometry; amounts printed are server values. |
| `StatusDonut` | `charts/Donut.tsx` | `deliveries/summary` (`active`, `done`, `cancelled`, `returned`, `total`) | Already fetched by `useDeliverySummary`. Gap between slices; legend with counts. |
| `StockBars` | `charts/ReorderBars.tsx` | `stock/summary?lowOnly=true`: `totalQuantity`, `reorderLevel`, `unit` | Shows the 3 to 5 lowest. |
| `ComparisonBars` | `charts/ComparisonBars.tsx` | `dashboard.monthToDate` | Owner only. Bars scaled to the largest value; values printed at the right. |
| `OnTheRoadList` (rewrite of `OnRoadList`) | `OnTheRoadList.tsx` | `deliveries?status=ACTIVE`: `code`, `customerName`, `destination`, `driverName`, `fromBranchId`, `startedAt`, `paymentMethod`, `total` | Sorted oldest `startedAt` first; time out from the injected clock; bar scaled to 4 h; amber after 3 h with the words "out a while". Branch shown as a small tag. Whole row links to the delivery. Page size raised from 5 so the list matches the "on the road" count (show up to 8, then "View all"). |
| `AttentionList` | `AttentionList.tsx` | counts, `lowStockProducts`, `retainedOnCancelledDeliveries` | Replaces `MetricLink` and the inventory cell. |

Shared pieces: a `chartTokens.ts` with the colour variables, one `<ChartCard>` wrapper (title, link, loading, error,
empty), and the existing `DataTable` fallback beneath the line chart.

**No new dependency.** The stack doc proposes Recharts, but the current chart is hand-written SVG and these five shapes
are small. Tradeoff: about 250 lines we own and test, against roughly 90 KB gzipped of library, a second styling
system and tooltip behaviour we would still have to make accessible. Recommended: stay with SVG. If you would rather
use Recharts, only `charts/*` changes.

## 5. Rules kept

- Server money is formatted, never computed. The browser scales values to pixels and angles only.
- Role through `capabilities`, never role names (`VIEW_COST_AND_PROFIT` hides Month to date).
- Manila dates via `src/lib/dates.ts`; no `Date.now()` outside `src/lib/clock.ts`. The mockup uses a fixed sample date.
- Every chart has a text equivalent: `role="img"` with a sentence, a visible table for the line chart, and a word beside
  every colour. Contrast: collected line `#805E00` on white is 6.0:1; red `#9B010B` is 8.7:1.
- Keyboard: the line chart is focusable and left/right arrows move the readout. Targets stay 44 px.
- Motion: one line-draw on first load only, off under `prefers-reduced-motion`.

## 6. Tests

- Unit: each chart given fixed data renders the expected `aria-label`, the right number of marks, and an empty state.
- Dashboard: assistant sees no Month to date, profit or inventory; owner sees them (extends the existing dashboard
  tests; axe check stays).
- Keyboard: arrow keys move the readout; Escape or blur clears it.
- Range toggle requests the 7-day window.

## 7. Delivery steps

1. Chart primitives and `ChartCard` with tests (no page change).
2. Hero row: line chart plus headline sentence, Needs attention list.
3. Ring, donut and stock bars row.
4. Month to date and On the road.
5. Update `ui-design.md` section 7.2 and the token table, then `npm --prefix frontend` test, lint, typecheck, build.

Each step is independently reviewable and keeps the page working.

## 8. Decisions for you

1. **Percent change.** "Up 12% on yesterday" is tempting but is browser money arithmetic, which the guide forbids. The
   mockup shows only server amounts. If you want deltas, the server should supply them (new field on `reports/dashboard`).
2. **Recharts or hand-written SVG** (recommended: SVG, above).
3. **Month to date bars** compare sales, collected, stock purchases and other expenses. They are not a profit
   breakdown, because stock purchases are cash out, not cost of goods. Printed profit stays the server figure.
4. **Assistant**: should the assistant see the stock-to-reorder and status donut? The mockup says yes (no cost involved).
5. **On the road:** is 3 hours the right point to flag a delivery as out a while, and should a one-tap "Mark done" sit on each row? The mockup has neither a button nor a real threshold, only a link to the delivery. Marking done changes data, so I would keep that on the detail page unless you want it here.
6. **Dark mode** is out of scope; tokens are light only today.
