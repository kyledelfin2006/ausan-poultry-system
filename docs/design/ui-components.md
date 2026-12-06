# UI components, states and layout

Companion to [ui-design.md](ui-design.md), which holds the colour tokens, type and screens. This page fixes how every
shared component looks and behaves in each state, so screens built in different phases stay consistent. Code lives in
`frontend/src/components/` and follows this page; if they disagree, fix one of them in the same change.

## 1. Layout tokens

| Token | Value | Use |
|---|---|---|
| Spacing | 4, 8, 12, 16, 24, 32, 48 px | 8 px grid; 4 and 12 only inside components |
| Radius | 8 px controls, 12 px cards and dialogs, 999 px badges | |
| Elevation | `sm` 0 1px 3px #0000000d (cards), `md` 0 4px 16px #00000014 (menus), `lg` 0 12px 32px #0000001f (dialogs) | |
| Z-index | 10 sticky header, 20 bottom bar, 40 menus, 50 dialog, 60 toast | |
| Motion | 150 ms ease-out for hover and colour, 200 ms for dialogs and menus; none under `prefers-reduced-motion` | Nothing moves only to decorate |
| Content width | 1200 px max for pages, 480 px for sign-in and single forms | |

## 2. Breakpoints

| Name | Width | Layout |
|---|---|---|
| phone | under 768 px | top bar (mark + page title), bottom bar *Home, Deliveries, (+), Stock, More*; tables become cards; dialogs become full-width sheets. Designed at 360 px |
| tablet | 768 to 1023 px | narrow sidebar with icons and short labels under them (no hover-only tooltips), tables stay tables with horizontal scroll inside the card |
| desktop | 1024 px and up | full sidebar with mark and wordmark, top bar with page title and the primary action |

Nothing scrolls the whole page sideways at 320 px (WCAG 1.4.10). The bottom bar respects `env(safe-area-inset-bottom)`.

## 3. Components

Every interactive component has these states unless the row says otherwise: **default, hover, focus-visible, active
(pressed), disabled, busy**. Focus-visible is always the `focus` ring (2 px, 2 px offset), never removed. Disabled is
the `disabled` attribute (not only a class) at 40% opacity with no pointer events; if the reason is not obvious, a
line of help text says why. Touch targets are at least 44 x 44 px.

| Component | Variants | Specific rules |
|---|---|---|
| `Button` | primary (brand fill), secondary (surface, `border-strong`), ghost, danger (outlined, error colours) | Hover deepens the fill; primary also lifts with `--shadow-raised`. Pressed is a depressed appearance with a scale reduction: 97 % with `--shadow-pressed` (an inner shadow) and a deeper fill (primary `#5E0006`, secondary and ghost `border`, danger `--color-error-pressed`), 100 ms in and 150 ms out; whole-row buttons (demo sign-in) scale only to 99 %. No scaling under reduced motion; the fill and shadow remain. Disabled is 40 % opacity with no pointer events; busy never reacts. Busy: spinner plus the same label, `aria-busy`, disabled. Icon-only buttons need `aria-label`. One primary per view. |
| `TextField`, `PasswordField`, `NumberField`, `DateField`, `Select`, `Textarea` | | Visible `<label>` always (no placeholder-as-label). Help text and error linked with `aria-describedby`; invalid sets `aria-invalid` and shows an alert-circle icon with the message, never colour alone. Inputs 16 px text. Password has a show/hide toggle. Money inputs accept 2 decimals and send `toFixed(2)`. Dates are Manila calendar dates. |
| `Form` | | Submit disabled only while busy, never to signal invalid input (validate on submit, then on change). On submit failure focus moves to the first invalid field; a problem without field errors shows a `FormError` at the top. `VALIDATION_FAILED` `detail` (`field message; field message`) maps onto fields. |
| `StatusBadge` | active, done, low, cancelled, returned, error, neutral | Icon + word + colour pair from ui-design section 4. Never colour alone. |
| `Money` | default, large | `en-PH` PHP from the server string; tabular numbers; never computed in the browser. |
| `DataTable` | | `<table>` with `<caption>` (visually hidden if the heading says it), `<th scope="col">`; under 768 px each row becomes a card with label/value pairs. Rows that open something use a real link in the first cell. |
| `Pagination` | | Previous / Next buttons and "Page 2 of 5"; `nav` with `aria-label="Pagination"`. Page size 20. |
| `Tabs` | | Arrow keys move between tabs; selected tab has `aria-selected`. Status tabs show counts. |
| `Dialog` / `ConfirmDialog` | default, destructive | Focus trapped, Escape closes (except while busy), focus returns to the opener. Destructive confirm names the effect in the title and button ("Cancel delivery", not "OK"). |
| `Toast` | success, error | `role="status"` (success) or `role="alert"` (error); 5 s for success, errors stay until closed. Never the only place a form error appears. |
| `ChoiceCards` | | A required choice that decides which fields follow (stock movement type): a native radio group drawn as cards with a title and one line each; selected shows a brand border and a filled radio. |
| `CheckboxField` | | Native checkbox with its label inside a 44 px target; used for filters such as *Low stock only*, kept in the address. |
| Navigation (current page) | sidebar, bottom bar, More sheet, tabs | One rule everywhere: the current page is drawn in `nav-current-bg` and `nav-current-ink`, bold, **attached to its container's edge**, with `aria-current="page"`. Sidebar: a ledger index tab that runs to the panel's right edge with concave corners, so it joins the page it opens (focus ring switches to brand red on it). Bottom bar: a short brand bar on the top edge and brand bold label. More sheet: page-colour fill with brand bold text. Tabs: brand underline on the bottom edge. Non-current items: soft wash on hover (white 10% on red, `bg` on white), the shared press on click. Never a yellow bar or a colour-only change. |
| Settings action row | neutral, danger | A list row: heading and one specific sentence on the left (the sentence is also the button's `aria-describedby`), a compact `sm` button on the right (secondary, or danger for destructive), stacking on phones. Rows are separated by hairlines, not cards; no icon badges, stripes or checklists. Rare destructive rows go last. Detail such as what is kept and removed belongs in the confirmation dialog. |
| Demo sign-in row | | A whole-row button: role, what it can do, credentials in monospace; an arrow that turns brand red and nudges on hover; spinner while signing in, other rows disabled. One click fills the form and signs in. |
| `StatTile` | default, owner-only | Label, large figure, optional link to the filtered list. |
| `PageHeader` | | One `h1` per page; primary action on the right (desktop) or in the (+) menu (phone). |
| `Skeleton` | line, tile, table | Shape of the content it replaces; `aria-busy` on the region, one hidden "Loading" text. Shown after 300 ms so fast loads do not flash. |
| `EmptyState` | first-use, no-match | First-use: illustration, one sentence, the next action. No-match (filters active): "Nothing matches these filters" and a *Clear filters* button. |
| `ErrorState` | load failed, not found, forbidden | Load failed: what failed, a *Try again* button, and the request id for `500`. Not found: "This record no longer exists" and a link back. Forbidden (`403`): "You do not have access to this page"; never signs out. |
| `Banner` | info, warning, error | Page-level messages: offline, session ending soon, money still held. `role="status"` or `role="alert"` by severity. |

## 4. States every screen handles

| State | Behaviour |
|---|---|
| Loading | `Skeleton` after 300 ms; previous data stays visible while refetching. |
| Empty | `EmptyState` first-use or no-match; never a blank table. |
| Error | `ErrorState` in the region that failed; the rest of the page keeps working. |
| Saving | Submit button busy; inputs stay editable but the form cannot submit twice. |
| Offline | `Banner` "You are offline. Your typed input is kept; saving resumes when you reconnect." Writes are not queued. |
| `401` | Clear the token, go to sign-in with "Your session ended. Sign in again." and return to the same page afterwards. |
| `403` | `ErrorState` forbidden, or hide the action; never sign out. |
| Session ending | `Banner` 10 minutes before `tokenExpiresAt`: "Your session ends at 5:40 PM. Save your work." The token cannot be refreshed. |
| `429` | Disable the control and count down `Retry-After`; never auto-retry. |
| `mustChangePassword` | Only the password form and sign out are reachable. |
| Read-only | A locked field shows its value as text with a reason ("Package contents cannot change after creation"). |
| Capability missing | The action or column is absent, not disabled. |

## 5. Accessibility checklist (per screen)

Landmarks (`header`, `nav`, `main`), a *Skip to content* link, one `h1` and ordered headings, page `<title>` set to
"Page - Ausan", focus moved to the `h1` after navigation, route changes announced, every control reachable and
operable by keyboard in visual order, `aria-current="page"` on the active nav link, no information by colour alone,
contrast per ui-design section 4, axe reports no violations, works at 200% zoom and 320 px width.
