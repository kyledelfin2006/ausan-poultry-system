# UI design and implementation plan (DRAFT)

Status: **draft for review**. No frontend code exists yet. Visual sample: [ui-preview.html](ui-preview.html) (open in a browser; all figures are made up).
The API contract ([docs/api](../api/README.md)) wins over this page on behaviour and fields.

## 1. Design goals

1. **Record fast, correctly.** The two daily jobs are *record a purchase* and *create a delivery*; both are one click from anywhere.
2. **Show what needs attention.** Low stock, deliveries still out, money retained.
3. **Never mislead about money or history.** Server figures only; no "edit" or "delete" on ledgers; corrections are visible as new rows.
4. **Role-shaped.** Assistants never see an empty or locked cost column; it is simply absent.
5. **Works on a phone** at a branch or beside the truck, and on a desktop for reports.

## 2. What we borrow from farm management systems

| Common pattern | Here |
|---|---|
| One-screen dashboard of live figures and alerts | Dashboard (7.2) |
| Inventory with reorder alerts | Stock overview with per-branch low flags |
| Sales and expenses tied to inventory | Purchase and delivery forms show their effect before saving |
| Same features and navigation on mobile and desktop, few taps | One responsive app |
| Flocks, mortality, egg production, vaccination, feed conversion | **Left out**: this is a trading business, nothing is raised |

Also out of scope: GPS and routing, driver app, payroll, branch transfers, offline mode. Offline is common in farm apps, but queued writes against live stock need backend design; the draft only keeps typed form input if the connection drops.

## 3. Brand and logo

Logo: [`assets/ausan-poultry-system-logo.png`](../../assets/ausan-poultry-system-logo.png): a hen, a coop with a lamp, eggs and a delivery truck in deep red, bright red, yolk yellow and white.

| Place | Use |
|---|---|
| Sign in | Full badge, large, on a warm off-white panel |
| Desktop sidebar (top) | Small icon ([`assets/ausan-poultry-system-small-icon.png`](../../assets/ausan-poultry-system-small-icon.png): hen and coop on the red disc) + "Ausan" wordmark |
| Mobile top bar, favicon, install icon | Small icon only |
| Printed receipt, report header | Full badge, small |
| Empty states, loading | Single-colour truck (deliveries), egg (stock), coop (general) |

**Sprites.** Deliveries, alerts and cash use the owner's illustrated tiles (`assets/Delivery-Icon.png`, `Alarm-Icon.png`, `Cash-Icon.png`) inside pages: status badges, warnings, the dashboard and the delivery timeline. Navigation and the (+) menu keep the line icons, so every menu item looks alike. `npm run brand:icons` renders them at 128 px.

**Assets.** Browsers never get the large originals. `npm run brand:icons` (in `frontend/`) renders from the small icon: the UI mark at 64 and 128 px (WebP), a one-colour mask for empty states (`mark-mono.png`, coloured by CSS), the favicon (32) and app icons (180 with a white background for iOS, 192, 512). The full badge is shipped as WebP at 256 and 512 px. Keep clear space around both; do not recolour, stretch or crop them.

## 4. Colour scheme

Sampled from the logo and rounded to a usable scale.

| Token | Light | Dark | Use |
| chart-collections | #805E00 dark yolk | #805E00 | collections bars on the light dashboard chart, paired with the Sales label and data table |
|---|---|---|---|
| `brand` | `#9B010B` comb red | `#FF8A8F` | primary buttons, active nav, links, headings |
| `brand-hover` | `#7A0008` | `#FFA6AA` | hover, pressed |
| `brand-bright` | `#E60012` | `#E60012` | decoration and large accents only |
| `accent` | `#FBBC05` yolk | `#FBBC05` | highlights only (no longer the active-nav bar); **dark text on it, never white, never as text on white** |
| `bg` | `#FAF7F5` | `#171112` | page |
| `surface` | `#FFFFFF` | `#221A1B` | cards, tables |
| `text` | `#2B1B1B` | `#F5ECEA` | body |
| `text-muted` | `#6B5757` | `#BBA8A8` | labels |
| `border` | `#E8DEDB` | `#3A2D2E` | dividers and card edges only (1.3:1, decorative) |
| `border-strong` | `#8A7675` | `#7A6A6B` | input, select and checkbox edges (4.3:1 and 3.3:1, meets WCAG 1.4.11's 3:1) |
| `focus` | `#9B010B` | `#FF8A8F` | 2 px focus ring with 2 px offset (8.2:1 on `bg`); white on `brand` surfaces such as the sidebar, where red would vanish |
| `nav-current-bg` / `nav-current-ink` | `#FAF7F5` / `#9B010B` | page bg / `brand` | the current page in navigation: page colour and brand ink, attached to the container edge (8.2:1) |

On `brand`, text is white in light mode and `#171112` in dark mode. Measured pairs (WCAG 2.2): `text-muted` on `bg` 6.3:1, `brand` on `bg` 8.2:1, white on `brand` 8.7:1, dark `text-muted` on dark `surface` 7.5:1, `accent` bar on `brand` 5.1:1. `accent` on white is only 1.7:1, so it is never text, a focus ring or the only indicator on a light surface. `border` fails 3:1 and is never the only edge of a control.

**Red is the brand, so it cannot also be the only danger signal.** Every status pairs colour with an icon and a word, and destructive actions are outlined buttons with a confirmation that names the effect.

| Status | Text on background | Icon |
|---|---|---|
| Active (on the road) | `#1D5A99` on `#E8F1FB` | truck |
| Done / in stock | `#1B6E3C` on `#E7F4EC` | check |
| Low stock / retained money | `#7A4F00` on `#FFF3D1` | warning |
| Cancelled | `#52484A` on `#EFEBEA` | cross |
| Returned | `#6D3A9C` on `#F1E9F8` | return arrow |
| Error, destructive | `#9B010B` on `#FDECEC` | alert circle |

Light mode ships first; tokens make dark mode a later switch.

## 5. Type, shape, voice

- **Body, forms, labels and tables:** Inter, with tabular numbers.
- **Headings and large figures:** IBM Plex Sans.
- **Fallbacks:** Roboto, then Open Sans, then the system font. They are named in the font stack, not downloaded.
- The app self-hosts Inter (400, 600, 700) and IBM Plex Sans (600, 700); confirm both render `₱`. The rounded lettering stays in the logo only.
- Sizes 14 (table), 16 (body), 20, 24, 32. Inputs at least 16 px so phones do not zoom.
- 8 px spacing grid; radius 8 px (controls), 12 px (cards); soft shadows. Touch targets at least 44 px.
- Icons: Lucide, plus the three brand illustrations.
- Plain words: "Record purchase", "Create delivery", "Money still held", not "retained entry".
- Accessibility target: WCAG 2.2 AA, full keyboard use, visible focus ring.
- Components, their states, layout breakpoints and motion: [ui-components.md](ui-components.md).

## 6. Structure

| Nav item | Screens | Owner | Assistant |
|---|---|---|---|
| Dashboard | today, month, alerts | all figures | sales and collections |
| Deliveries | list, new, detail | + cancel, return, refund, cost receipt | create, mark done |
| Stock | overview, record movement, history, reorder levels | + opening, adjustment, costs | purchase, donation, usage |
| Finance | ledger, record expense | all types | record expenses; read sales and collections only |
| Reports | summary, series, profit, inventory value, CSV | all | summary and series (sales and collections) |
| Catalog | products, packages, branches | edit | read |
| Admin | users, audit trail | yes | hidden |
| Settings | profile, change password, sign out; in demo mode, reset data to default | + reset (demo mode) | yes |

- **Desktop (1024 px and up):** left sidebar, top bar with page title and the primary action.
- **Phone:** bottom bar *Home, Deliveries, (+), Stock, More*; (+) offers delivery, purchase, expense. Tables become cards.
- **Branch filter** sits on pages whose endpoint supports it (deliveries, stock). Finance and reports have no branch parameter, so no filter is shown there.

Routes: `/login`, `/change-password`, `/`, `/deliveries`, `/deliveries/new`, `/deliveries/:id`, `/stock`, `/stock/record`, `/stock/history`, `/finance`, `/finance/expense`, `/reports`, `/catalog`, `/users`, `/audit`, `/settings` (`/account` redirects there).

## 7. Key screens

### 7.1 Sign in
Badge beside (phone: above) username and password. In demo mode, below the form and an *Or try the demo* divider, one plain row per role is a single button, *Sign in as Owner* / *Sign in as Assistant*: it fills the form and signs in (one click, no fill-then-submit step). Each row also shows what the role can do and its public username and password as quiet monospace text. Red appears only on hover, focus and the arrow; no icons, badges or pills. `401`: one generic message. `429`: disable and count down `Retry-After`. `mustChangePassword`: go to the password form and block everything else.

The shared authentication card is capped at 920 px, with a slight width bias toward the form on tablet and desktop. It stays content-height driven so ordinary desktop viewports fit without clipping controls on shorter screens.

### 7.2 Dashboard
Each card answers one question; charts carry the shape and exact values appear on hover, on focus and in a table.
```
[Sales and collections: sentence + 7/30 day line chart]   [Needs attention: 3 rows]
[Collected today ring] [Deliveries by status donut] [Stock to reorder bars]
[Month to date: profit + comparison bars]*
[On the road now: longest out first]
* owner only
```
- **Sales and collections:** "₱X sold today, ₱Y collected." above two lines; the area where sales are above collections is shaded yellow. Left/right arrows read a day, Escape clears. *View daily figures* keeps the exact table.
- **Needs attention:** deliveries on the road, products low on stock, money still held; says "All clear" when none need action.
- **Collected today / Deliveries by status / Stock to reorder:** a ring, a donut with a counted legend, and bars with a tick at the reorder level (red at or below it).
- **On the road now:** each row shows code, branch, customer, destination, driver, payment method and amount, plus time out as a bar; amber and "out a while" after 3 hours. Whole row links to the delivery.
- Charts are hand-written SVG (no chart library). The browser scales server numbers to pixels and angles only: no printed difference, total or percentage is computed in the UI.
Sources: `reports/dashboard`, `reports/series`, `deliveries/summary`, `deliveries?status=ACTIVE`, `stock/summary?lowOnly=true`. Plan and mockup: [dashboard-redesign-plan.md](dashboard-redesign-plan.md).

### 7.3 New delivery (most important)
Steps on one page: **branch → packages and quantities → customer, destination, driver, start time → payment method → review**.
- Packages are a list: **Add** chooses one, a stepper counts it (**Remove** at 1), and its contents are a load list (count over product) that follows the quantity. Only a chosen package is boxed and offers **Change price**.
- A chosen package with an empty or invalid quantity blocks saving; it is never silently dropped. No total is shown while one is invalid, being re-priced, or before a branch is chosen.
- Below desktop width a running total with **Continue to trip** stays in view above the phone's bottom bar.
- The review is priced by the server (`POST /api/deliveries/quote`): lines, total, and every product needed against the branch's balance with shortfalls flagged before submit (advisory; creating still decides). The browser does no money arithmetic ([guide](../api/integration-guide.md#4-money-dates-numbers)).
- One `Idempotency-Key` per submission, reused on retry. `409 CONFLICT`: nothing was saved, refresh balances and keep the form.

### 7.4 Deliveries list and detail
Status tabs with counts; filters for branch, customer and dates; newest first, paged, no column sorting. Detail shows a timeline (Active → Done / Cancelled / Returned), frozen lines, and only the actions valid for that state and capability. Cancel and return ask for confirmation and say *"Stock goes back. The payment stays held until you refund it."* Refund shows the amount still held.

### 7.5 Stock
Overview: product rows with a quantity per branch, total, low badge. Record movement: pick the type first, then only its fields; usage is typed as a positive number and sent negative. Adjustments require a reason. History is read-only. Average cost is owner only.

### 7.6 Finance, reports, catalog, admin
Ledger: date and type filters, in/out shown by words and arrows from the entry type, reversals linked to originals, CSV button. Reports: period picker (max 366 days), figures kept separate and each explained in one line (sales, collected, cash movement, profit). Catalog: deactivate, never delete; package contents locked after creation. Users: temporary password flow. Audit: filterable, read-only. Settings: profile, password, sign out; in demo mode (`GET /api/demo`) a *Demo data* section as a plain settings list of two rows, each a one-sentence description with a compact button on the right: *Start over with sample data* / *Reset data to default* (type RESET) and, second and outlined in danger red, *Start from zero* / *Clear all data* (type CLEAR; keeps the demo accounts and catalog, every quantity and amount becomes 0). Each confirmation lists what is kept and removed, then everyone is signed out and the sign-in page says what happened. Assistants see that only the owner can reset; outside demo mode the section is absent. The section opens with a short disclaimer that every figure is sample data; there is no badge in the top bar.

### 7.7 Every screen
Loading skeletons; illustrated empty state with the next action; `VALIDATION_FAILED` mapped to fields; `detail` shown for `409`/`422`; request id on unexpected errors; buttons disabled while saving.

## 8. Implementation plan

**Proposed stack** (README already says React + TypeScript): Vite, React Router, TanStack Query, React Hook Form + Zod, Tailwind CSS with the tokens above, shadcn/ui (accessible, restylable), Recharts, `openapi-typescript` + `openapi-fetch`. Location: `frontend/` in this repository.

```
frontend/src/
  api/         generated schema, client, problem-detail handling
  auth/        session, capabilities, route guards
  components/  buttons, StatusBadge, Money, DataTable, StatTile, form fields
  features/    dashboard, deliveries, stock, finance, reports, catalog, admin
  theme/       tokens.css, fonts, brand assets
```

Rules: token in `sessionStorage` or memory; UI driven by `capabilities` from `/api/auth/me`, not role names; one `Money` formatter (`en-PH`, PHP); dates built as Manila calendar dates; development uses the Vite proxy; production serves UI and `/api` from one origin.

| Phase | Delivers | Done when |
|---|---|---|
| 0 | Brand assets, tokens, clickable mockups | owner approves the look |
| 1 | Scaffold, API client, sign in, password change, app shell, CI | both roles sign in and see correct navigation |
| 2 | Catalog (read), stock overview, record movement | a purchase updates balances |
| 3 | Deliveries: new, list, detail, owner actions | create, retry, done, cancel, refund work against a real backend |
| 4 | Dashboard, finance, expenses | figures match API per role |
| 5 | Reports, charts, CSV | exports download |
| 6 | Catalog editing, users, audit | owner needs no API tool |
| 7 | Accessibility, phone testing, deployment | checks pass on real devices |

**Testing:** Vitest + Testing Library; MSW for error and role cases; Playwright for sign in, purchase and delivery against the real backend; axe for accessibility.

## 9. API gaps found while designing

| Gap | Effect | Draft workaround |
|---|---|---|
| No delivery quote or total preview | total unknown before saving | show lines only, or add an endpoint |
| `createdBy` is a user id; assistants cannot list users | cannot show who recorded something | owner maps names; assistant sees none |
| No customer records | retype names each time | free text |
| Expenses have no category | no expense breakdown chart | description only |
| Movement history has no date or type filter | harder to search | filter by product and branch |
| Receipt endpoint is owner only and includes cost | no assistant or customer printout from it | print a cost-free slip from delivery detail |

## 10. Open questions for the owner

Answered 2026-12-04: (1) add a quote endpoint, (3) English only, (4) a 360 px Android phone plus desktop, (5) yes, a cost-free slip, (6) inside the Spring image. Question 2 (vector logo) is still open. See [the plan's decisions](ui-implementation-plan.md#2-decisions).

1. Is seeing the total only **after** saving acceptable? If not: add a quote endpoint (recommended), or allow display-only multiplication in the browser.
2. Is there an original vector logo file?
3. English only, or Filipino labels too?
4. Which devices will assistants use?
5. Is a printed customer delivery slip needed?
6. How should the UI be served in production (static container or inside the Spring app)?
