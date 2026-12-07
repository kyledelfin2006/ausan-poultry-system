# UI implementation plan and handoff (DRAFT, 2026-12-04)

Start here when continuing this work in a new chat. It says where things stand and what to build, in order.

## 1. State

| Item | State |
|---|---|
| Request so far | Design the UI and its scheme to fit the logo and common farm management systems; draft only |
| [ui-design.md](ui-design.md) | Draft written: goals, logo use, colour tokens, type, navigation by role, screens, API gaps, open questions |
| [ui-preview.html](ui-preview.html) | Sample dashboard with made-up data. Desktop rendering seen; logo was broken in the app's snapshot preview (relative path not confirmed in a real browser). Phone and dark mode untested |
| User approval | Product decisions 1, 2, 4, 5 and 6 confirmed (section 2). The look itself is not yet approved |
| Frontend code | Phase 1 built in `frontend/` on branch `feat/ui-foundation` (committed 2026-12-04, not pushed): scaffold, tokens, self-hosted fonts, API client, sign-in with 429 countdown, forced password change, account page, capability guards, sidebar / bottom bar shell, banners, CI job, 26 tests. Other routes show a "Not built yet" page naming their phase |
| Phase 0 assets | Done: the owner's small icon (`assets/ausan-poultry-system-small-icon.png`, 1254 px) replaced the drawn hen-head mark on 2026-12-05. `npm run brand:icons` renders from it the UI mark (`mark-64/128.webp`), a one-colour mask (`mark-mono.png`) and icons 32/180/192/512; badge WebP 256/512. Inter and IBM Plex Sans load their `₱` face. Component and state spec: [ui-components.md](ui-components.md) |
| Demo mode | Seeded demo accounts and sample data under the `demo` profile; sign-in lists the demo logins; Settings has the owner-only *Reset data to default*. Verified end to end against the real backend on 2026-12-04 ([decision 9](../architecture/decisions.md)) |
| Phase 2 (stock) | Built on branch `feat/ui-stock` (2026-12-05): catalog (read-only tabs), stock overview with per-branch quantities, low flags and owner-only average cost, record movement (type first; assistants get purchase, donation and usage only; usage sent negative; balance preview), and paged movement history. Shared `DataTable` (table on tablet and up, cards on phones), `Pagination`, `Tabs`, `SelectField`, `ChoiceCards`. Reorder-level editing stays in phase 6 |
| Phase 3 (deliveries) | Built on branch `feat/ui-deliveries` (2026-12-05): backend `POST /api/deliveries/quote` (priced lines, total and per-product shortfall, read-only, sharing create's pricing code); new delivery form (branch, packages with optional price change, trip, payment, server-priced review; one Idempotency-Key per submission, reused on retry; REQUEST_IN_PROGRESS retried with the same key); list with status tabs, counts and filters in the address; detail with timeline, mark done, owner cancel, return and partial refund, owner cost receipt; printable cost-free customer slip |
| Phase 4 (dashboard and finance) | Implemented on branch `feat/ui-phase4-dashboard-finance` (2026-12-06): role-shaped dashboard figures, alerts and active deliveries, SVG sales/collections chart with a data table, filtered finance ledger with authenticated CSV download, and expense entry. Frontend tests, lint and build pass; real-backend verification remains pending because the Docker daemon is unavailable |
| Phase 5 (reports) | Implemented on `codex/ui-phase5-reports` (2026-12-07): period presets and dates, headline amounts, and Sales and cash, Profit and Stock value views with five authenticated CSV exports. Periods over 62 days group by month. Frontend tests, typecheck, lint and build pass; checked against the demo backend on desktop and phone widths |
| Phase 6 (administration) | Implemented on `feat/ui-phase6-admin` (2026-12-08): catalog add and edit, reorder levels, users and password reset, audit trail; route splitting and server compression. Frontend checks and `./mvnw verify` pass; add user, add package, reorder level and the audit trail checked against the demo backend at desktop and 360 px |
| Not yet verified | A real phone; a screen reader |
| Git | `docs/design/` is committed on `docs/ui-design-draft`, branched from `origin/main`; not pushed, no PR. Branch from `main` for UI work, after this one is merged |

Read before building: [AGENTS.md](../../AGENTS.md), [ui-design.md](ui-design.md), [integration guide](../api/integration-guide.md), [rules](../api/rules.md), [errors](../api/errors.md), `docs/api/openapi.json`.

Where the preview differs from the design: it shows the full badge in the sidebar (design: hen-head mark) and loads its fonts from Google Fonts (the app self-hosts them).

## 2. Decisions

Decisions 1, 2, 4, 5 and 6 were confirmed by the owner on 2026-12-04; decision 3 was answered with a raster icon on 2026-12-05.

| # | Question | Decision | Needed before |
|---|---|---|---|
| 1 | How is a delivery total shown before saving? The API has no quote endpoint and the guide forbids browser money arithmetic | **Decided:** add a read-only quote endpoint (backend PR with tests and an OpenAPI snapshot update) | Phase 3 |
| 2 | How is the UI served in production? | **Decided and built** ([decision 10](../architecture/decisions.md)): build it into the Spring image: one origin, no CORS, fits the current one-image pull deploy. Needs public access to static files and a route fallback in the security config | Phase 1 |
| 3 | Original vector logo file? | **Answered with a raster:** the owner supplied the small icon as a 1254 px PNG, which covers every size the UI uses. A vector file is still welcome for print | Phase 0 |
| 4 | Language | **Decided:** English only | Phase 1 |
| 5 | Devices assistants use | **Decided:** a small Android phone (360 px wide), plus desktop | Phase 0 |
| 6 | Printed customer delivery slip? | **Decided:** yes, cost-free, printed from delivery detail | Phase 3 |

## 3. Fixed rules (from the backend)

- Show or hide actions by `capabilities` from `GET /api/auth/me`: `CANCEL_DELIVERY`, `RETURN_DELIVERY`, `RECORD_REFUND`, `ADJUST_STOCK`, `SET_REORDER_LEVELS`, `BACKDATE_FREELY`, `VIEW_COST_AND_PROFIT`, `MANAGE_CATALOG`, `MANAGE_USERS`, `VIEW_AUDIT_LOG`. Assistants have none.
- Assistants can record expenses but the ledger shows them only sales and collections.
- `401` and `403` have no body. `401` signs out; `403` does not.
- Token lasts 8 hours, no refresh; keep it in memory or `sessionStorage`.
- `mustChangePassword` blocks everything except the password form and sign out.
- Delivery create sends one `Idempotency-Key` per submission and reuses it on retry. Only `409 REQUEST_IN_PROGRESS` is safe to repeat automatically.
- Dates are Manila calendar dates, never from `toISOString()`. Assistants may backdate 7 days.
- Money is shown from server values, formatted `en-PH` / PHP.
- Paged lists: deliveries, stock movements, finance entries, audit. Deliveries ignore `sort`.
- Do not add flocks, egg production, GPS, driver app, branch transfers or offline writes.

## 4. Phases

Each phase is one branch and PR. Do not start the next until "done when" holds.

### Phase 0: look and assets
1. Static mockups: sign in, new delivery, stock overview, delivery detail, phone layout.
2. Hen-head mark (SVG), one-colour variant, WebP badge at 256 and 512 px, icons at 32, 180, 192, 512.
3. Check Inter and IBM Plex Sans render `₱`; check dark-mode contrast or drop dark mode for now.

**Done when:** the user approves the look and answers the questions due.

### Phase 1: foundation
1. `frontend/` with Vite, React, TypeScript, React Router, TanStack Query, Tailwind, shadcn/ui; Vite proxy for `/api`.
2. Tokens from [ui-design.md section 4](ui-design.md#4-colour-scheme); self-hosted Inter and IBM Plex Sans, with Roboto and Open Sans as fallbacks ([section 5](ui-design.md#5-type-shape-voice)).
3. `openapi-typescript` + `openapi-fetch`; one client handling token, `401`, `403`, problem details, `X-Request-Id`.
4. Sign in (with `429` countdown), forced password change, sign out, capability guards, desktop sidebar and phone bottom bar.
5. CI job: type check, lint, test, build, and fail if the generated API types are stale.

**Done when:** both roles sign in against a local backend and see the right navigation.

### Phase 2: stock
Shared `DataTable`, `StatusBadge`, `Money`, form fields, loading/empty/error states. Read-only catalog data; stock overview with low flags; record movement (fields by type, usage sent negative, payment method and unit cost for purchases); movement history.

**Done when:** a purchase updates the balance, and an assistant sees no cost figures or opening/adjustment types.

### Phase 3: deliveries
New delivery form with shortfall warning; list with status counts and filters; detail with timeline; done, cancel, return, refund; owner cost receipt; printable slip if approved.

**Done when:** against a real backend: create, safe retry, insufficient stock, done, cancel, return and partial refund all behave.

### Phase 4: dashboard and finance
Dashboard tiles, chart, alerts; ledger with filters; record expense.

**Done when:** figures equal the API responses for each role.

### Phase 5: reports
Period picker (max 366 days), summary, series, profit, inventory value, CSV downloads (handle `429`).

**Done when:** every export downloads with the server's file name.

### Phase 6: administration
Catalog editing (package contents locked), reorder levels, users and password reset, audit trail.

**Done when:** the owner needs no API tool for daily work.

### Phase 7: release
Accessibility pass (WCAG 2.2 AA), real-phone testing, production serving per decision 2, update README, AGENTS.md and a decision entry in `docs/architecture/decisions.md`.

## 5. Testing

Vitest and Testing Library for components and rules; MSW for errors and role differences; Playwright for sign in, purchase and delivery against the real backend; axe for accessibility. Any backend change (quote endpoint, static serving) follows AGENTS.md: tests, `./mvnw verify`, OpenAPI snapshot.

## 6. Next step

Phases 0 to 6 are implemented. Phase 4 still needs its own real-backend check, and Phase 7 release remains; this handoff
lists its steps:
[ui-remaining-work.md](ui-remaining-work.md).
