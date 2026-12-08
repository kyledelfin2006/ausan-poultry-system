# UI: remaining work (to-do plan and handoff)

Written 2026-12-06 so that another AI agent, or a new Claude chat with no memory of earlier sessions, can pick up the UI
work. Read this page first, then the files it links. The decisions behind the plan are in
[ui-implementation-plan.md](ui-implementation-plan.md); the look and the screens are in [ui-design.md](ui-design.md)
and [ui-components.md](ui-components.md). If this page and the code disagree, the code and `docs/api/` win: fix this page.

**Suggested opening message for a new chat or agent:**

> Read AGENTS.md and docs/design/ui-remaining-work.md, check `git log` and the open pull requests, then start the
> next unfinished phase. Ask before pushing or opening a pull request; commit only when asked.

## 1. Where things stand

| Phase | What | State |
|---|---|---|
| 0 | Brand assets, tokens, component and state spec | Done and merged. The owner's small icon (`assets/ausan-poultry-system-small-icon.png`) drives every small brand image (`npm run brand:icons` in `frontend/`) |
| 1 | Scaffold, API client, sign-in, password change, app frame, CI job | Done and merged (PR #28) |
| 2 | Read-only catalog, stock overview, record movement, movement history | Done and merged (PR #29); review fixes pushed to `main` in `19cb3a19` |
| 3 | Deliveries: quote endpoint, create, list, detail actions, customer slip | Built on branch `feat/ui-deliveries`, **PR #30 open** (check whether it has merged). Also on that branch: branches named Aklan Branch and Antique Branch (migration V7), *Clear all data* in demo mode, the ledger-tab navigation state, the redesigned demo panels, the pressed-state rule |
| 4 | Dashboard and finance | **Implemented on `feat/ui-phase4-dashboard-finance`; frontend checks pass; real-backend verification is pending because Docker is unavailable** (section 3) |
| 5 | Reports and CSV downloads | **Implemented** on `codex/ui-phase5-reports`: period presets and dates, headline amounts, and Sales and cash, Profit and Stock value views with five authenticated CSV exports. Periods over 62 days group by month. Frontend tests, typecheck, lint and build pass; checked against the demo backend on desktop and phone widths |
| 6 | Administration: catalog editing, reorder levels, users, audit trail | **Implemented** on `feat/ui-phase6-admin` (2026-12-08), with screens loaded on demand and server compression ([decision 12](../architecture/decisions.md)) |
| 7 | Release: accessibility pass, real phones, docs | **To do** (section 6) |

Every route now has its screen. A password the owner types, for a new user or a reset, is temporary: the user must
replace it at the next sign-in.

## 2. How to work in this repository

### Commands

```powershell
./mvnw verify                                       # backend: everything incl. coverage gate (Docker must run)
npm --prefix frontend test                          # frontend tests (Vitest, Testing Library, MSW, axe)
npm --prefix frontend run lint; npm --prefix frontend run typecheck; npm --prefix frontend run build
npm --prefix frontend run api:types                 # after docs/api/openapi.json changes
docker compose -f compose.demo.yaml up -d --build   # the real app with demo data at http://localhost:8080
```

If port 8080 is taken, set `DEMO_PORT=8082` (PowerShell: `$env:DEMO_PORT = "8082"`). The demo database lives in memory
and is re-seeded on every start; the owner can also reset or clear it in Settings. Demo logins: `owner` /
`demo-owner-pass`, `assistant` / `demo-assistant-pass` (README, Demo Accounts).

### Rules that are easy to break

- **Capabilities, not roles.** Show or hide actions with `useSession().can('...')` (capabilities from
  `GET /api/auth/me`). A missing capability means the action or column is **absent**, not disabled.
- **No money arithmetic in the browser.** Show server figures with `Money` / `formatMoney`; unit and average costs with
  `formatUnitCost` (4 decimals). If a screen needs a total the API does not give, add an endpoint (as Phase 3 did with
  `POST /api/deliveries/quote`).
- **Dates** are Manila calendar dates: `manilaToday`, `addDays`, `formatDay`, `manilaNowLocal`, `manilaLocalToInstant`
  in `frontend/src/lib/dates.ts`. Never `toISOString()` for a calendar date. Read time only through `lib/clock.ts`
  (lint enforces it). Assistants may backdate 7 days (`BACKDATE_FREELY` lifts it).
- **Errors:** every call goes through `call()` in `frontend/src/api/client.ts`, which throws `ApiError` (`status`, `code`,
  `detail`, `requestId`, `retryAfterSeconds`, `fieldErrors`). Map `VALIDATION_FAILED` onto fields, show `detail` for
  409/422/429, the request id for 5xx (`describeError`).
- **Every screen** has loading (`Skeleton`), empty (`EmptyState`, first-use and no-match), error (`ErrorState`) states,
  filters in the address (`useSearchParams`), `PageHeader` for the one `h1` and the tab title.
- **Design:** tokens in `frontend/src/theme/tokens.css`. Current page = `nav-current-bg` + `nav-current-ink`, attached
  to its container's edge (the sidebar's ledger tab). Pressed = shrink to 97% with an inner shadow. Red is the brand,
  so danger is never shown by red alone (icon and word too). Avoid template patterns the owner rejected: decorative
  left stripes, icon badges on every title, pills everywhere, sparkle icons, repeated checklists, equal weight for a
  rare destructive action. Prefer plain lists and rows with one clear action.
- **Backend changes** follow AGENTS.md: module boundaries, one transaction per request, a test that fails without the
  change (real PostgreSQL for SQL, locks and rollbacks), security matrix row for every new endpoint, OpenAPI snapshot
  update (`./mvnw test "-Dtest=OpenApiSnapshotTests" "-Dopenapi.update=true"`), docs in `docs/api/`.

### Frontend test pattern

- `renderApp(path, { signedIn: true })` (`frontend/src/test/render.tsx`) renders the real routes and API client.
- The API is mocked by MSW in `frontend/src/test/server.ts`, with in-memory stores that behave like the server:
  `stockFixtures.ts` (catalog and stock ledger) and `deliveryFixtures.ts` (deliveries, idempotency keys). Add a
  `financeFixtures.ts` / `reportFixtures.ts` the same way and reset it in `setup.ts`.
- `signInAs(assistantMe)` plus the fixture's assistant switch tests the assistant view.
- `axeViolations(container)` on every new screen. Prove important tests fail without the change (break the code,
  run, restore).
- Tooling quirks: TypeScript is pinned to ~5.9 and ESLint to 9 (peer limits); MSW 3 uses `onUnhandledFrame`; Tailwind
  `enabled:` does not match links, use `not-disabled:`.

### Workflow the owner expects

One branch and pull request per phase, from `main`. Commit only when asked, with a descriptive message ending in the
attribution line the session gives; ask before pushing or opening a PR; use the PR template and say honestly what was
and was not verified. Verify the real app (Docker demo) before calling a phase done, and include screenshots in your
review. The owner merges.

## 3. Phase 4: dashboard and finance

**Done when:** every figure on the dashboard and in the ledger equals the API response for each role, and an
assistant can record an expense.

### 3.1 Dashboard (`/`)

API: `GET /api/reports/dashboard` returns `today` and `monthToDate` (`Figures`: `netSales`, `netCollected`,
`cashMovement`, `stockPurchases`, `otherExpenses`, `profit`, `from`, `to`), `lowStockProducts`,
`retainedOnCancelledDeliveries`, `inventoryValue`, `asOf`. Assistants get sales and collections only; cost, cash
movement, profit and inventory value are **omitted** (do not show empty tiles). Also use
`GET /api/deliveries/summary` (counts), `GET /api/deliveries?status=ACTIVE&size=5` (on the road),
`GET /api/stock/summary?lowOnly=true`, and `GET /api/reports/series?from&to&granularity=DAY` for the chart.

- [x] Figures for today and month to date. Owner adds cash movement, profit and inventory value.
- [x] Money still held (`retainedOnCancelledDeliveries`) with a link to the cancelled and returned deliveries.
- [x] Deliveries on the road (list of up to 5, link to `/deliveries?status=ACTIVE`) and low stock (link to
      `/stock?low=1`).
- [x] Sales versus collections chart for the last 30 days. No chart library is installed yet: choose one (the plan
      named Recharts) or draw a small SVG; read the `dataviz` skill first if it is available. Accessible: a table
      alternative and no meaning by colour alone.
- [x] Each tile or list links to its filtered list (ui-design.md §7.2).
- [x] Do not invent a "big number, small label, gradient" hero; keep it a working overview.

### 3.2 Finance ledger (`/finance`)

API: `GET /api/finance/entries?from&to&type&page&size` (paged, newest first). `EntryView`: `type` (`SALE`,
`COST_OF_GOODS`, `PAYMENT_IN`, `REFUND`, `STOCK_PURCHASE`, `EXPENSE`, `SALE_REVERSAL`, `COGS_REVERSAL`), `amount`
(always positive), `cashDirection`, `method`, `description`, `occurredOn`, `sourceType` / `sourceId`, `reversesId`,
`createdAt`, `createdBy`.

- [x] Date range (default this month, at most 366 days) and type filter, kept in the address.
- [x] In or out shown by words and an arrow from the type (rules.md, Finance), never by a sign or colour alone.
- [x] Reversals linked to what they reverse; delivery entries link to `/deliveries/{sourceId}`.
- [x] Assistants see only sales and collections (the API filters; do not offer the other types in their filter).
- [x] CSV button for `GET /api/finance/entries.csv` (see 4.3 for how to download).

### 3.3 Record expense (`/finance/expense`, the (+) menu's *Record expense*)

API: `POST /api/finance/expenses` with `amount` (2 decimals, `toMoneyInput`), `method`, `occurredOn`,
`description`. Any role; assistants may backdate 7 days.

- [x] Form with amount, paid by, date, description; success panel with *Record another*; refresh the ledger and the
      dashboard queries.
- [x] Expenses have no category in the API (ui-design.md §9): use the description; do not invent categories.

## 4. Phase 5: reports (`/reports`)

**Done when:** every export downloads with the server's file name, and every figure matches the API.

**Current progress (2026-12-07):** period presets and dates, headline amounts, and Sales and cash, Profit and Stock value views with five authenticated CSV exports. Periods over 62 days group by month. Frontend tests, typecheck, lint and build pass; checked against the demo backend on desktop and phone widths. The download buttons were checked by tests, and the five endpoints against the demo backend.

API (periods are inclusive Manila dates, `from <= to`, at most 366 days, else `422`):
`GET /api/reports/summary` (sales gross, cancelled, net; collections received, refunds, net collected, retained;
cash movement total and by method; stock purchases; other expenses), `GET /api/reports/series?granularity=DAY|MONTH`,
owner-only `GET /api/reports/profit`, `GET /api/reports/profit-series`, `GET /api/reports/inventory-value`
(per branch, per product: quantity, average cost, value; grand total). Each has a `.csv` twin.

- [x] Period picker: presets (this month, last month, this year) plus custom dates, guarded at 366 days with a clear
      message before calling the server.
- [x] Summary figures kept separate, each explained in one line (ui-design.md §7.6): sales, collected, cash movement,
      profit. Assistants see sales and collections only.
- [x] Series chart (day or month) with a table alternative; owner profit series.
- [x] Owner inventory value by branch (Aklan Branch, Antique Branch) with the grand total.
- [x] CSV downloads for every report (4.3).

### 4.3 CSV downloads (shared)

- Fetch with the bearer header (a plain link cannot send it), read the body as a blob, and save it with the file name
  from `Content-Disposition`. Add one helper next to `frontend/src/api/client.ts` and use it everywhere.
- Only three exports run at once: a fourth gets `429` with `Retry-After`; disable the button and count down
  (`useCountdown`), never retry automatically.
- The ledger export is streamed: a connection error means an incomplete file; say so.

## 5. Phase 6: administration

**Done when:** the owner needs no API tool for daily work.

- [x] **Catalog editing** (`/catalog`, owner with `MANAGE_CATALOG`): create and edit products (`POST`,
      `PATCH /api/products/{id}`: name, unit, default price, active), branches (`POST`, `PATCH /api/branches/{id}`:
      name, active) and packages (`POST /api/packages` with SKU, name, price and items; `PATCH` only name, price,
      active). **Package contents never change after creation:** show them read-only with that reason. Deactivate,
      never delete. A taken name or SKU is `409 DATA_CONFLICT`: say the name is probably taken.
- [x] **Reorder levels** (owner with `SET_REORDER_LEVELS`): `PUT /api/stock/reorder-levels/{productId}` with `level`,
      `DELETE` to clear; edit from the stock overview's "Reorder at" column.
- [x] **Users** (`/users`, `MANAGE_USERS`): list (`GET /api/users`), create with a temporary password
      (`POST /api/users`), edit display name, role, active (`PATCH`), reset password (`POST /api/users/{id}/password`).
      The last active owner cannot be deactivated or demoted, and nobody can deactivate themselves (`422`: show
      `detail`). Deactivation signs that user out at once.
- [x] **Audit trail** (`/audit`, `VIEW_AUDIT_LOG`): `GET /api/audit?entityType&entityId&actorId&from&to&page&size`;
      read-only, paged, filterable; each row shows who (`actorUsername`), what (`summary`), when, and the request id.

## 6. Phase 7: release

- [ ] Accessibility pass to WCAG 2.2 AA on every screen: keyboard only, a screen reader (NVDA on Windows), 200% zoom,
      320 px width, contrast of any new colours (docs/design/ui-design.md §4 lists the checked pairs).
- [ ] Real phones: a small Android phone (360 px) for assistants, plus the owner's desktop.
- [ ] Production: the image already serves the UI (decision 10). Deploy per docs/operations.md, back up first, and
      check the deployed app signs in and records a purchase.
- [ ] Update README (status table, screenshots or GIF via the capture approach in 7), AGENTS.md, and decision entries
      for anything people will question.

## 7. Loose ends and backlog

| Item | Notes |
|---|---|
| README GIF | Recaptured on 2026-12-09 from the Docker demo with a Node script driving the installed Chrome over DevTools (frames captured, captioned and assembled into `assets/readme/ausan-demo.gif` with Pillow). The scripts lived in a session scratchpad, not the repository: rebuild them if the screens change again |
| Bundle size | Done on 2026-12-08: screens are separate files and the libraries have their own (largest 350 kB, 109 kB gzipped); no Vite warning |
| Who recorded something | `createdBy` is a user id and assistants cannot list users, so the UI shows no names (ui-design.md §9). Needs an API change if wanted |
| Customer records | Deliveries use free-text customer names; no customer list exists |
| Movement history filters | `GET /api/stock/movements` has no date or type filter |
| Dark mode | Tokens exist for it; not shipped |
| Open question | A vector logo file for print (the small icon is a raster PNG) |

When a phase is done, move its row in section 1 to done, tick its boxes here, and update
[ui-implementation-plan.md](ui-implementation-plan.md) section 1.
