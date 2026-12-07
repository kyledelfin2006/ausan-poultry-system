# Package picker: implementation plan

Redesign of step 2 of **Create delivery**, built in `features/deliveries/PackagePicker.tsx`. Clickable preview with sample data:
[mockups/package-picker.html](mockups/package-picker.html) (open it in a browser).

## What is confusing today

| Problem | Why it confuses | Change |
|---|---|---|
| Every package has an empty box | Nothing says that blank means "not included" | An **Add** button; a quantity appears only after adding |
| The label "How many Package Small" | Repeats the name, wraps to three lines, sits away from the package | A − / number / + stepper next to the name |
| Contents are one comma sentence | Hard to read and to compare between packages | A load list: the count large, the product under it, same order in every package |
| A price checkbox on every package | Offers a rare action before anything is chosen | A **Change price** link, only on chosen packages |
| Nothing marks what is chosen | The user has to read every box | A chosen package gets the only coloured border |
| The total is far below on a phone | The user adds blind | A running total stays at the bottom of the section |

## Behaviour

| State | What the user sees |
|---|---|
| Not chosen | Name, "₱X per package", **Add**, "In each package" load list |
| Chosen | Brand border, stepper, load list for the quantity ("In 3 packages"), **Change price**, "3 × ₱X" and the line total |
| Quantity is 1 | The minus button reads **Remove** |
| Price changed | List price struck through, new price beside it, field **Price per package (₱)**, link **Use ₱X** to go back |
| Branch not chosen | "Choose a branch to see the total." in place of line totals and the running total |
| Total being re-priced | "Updating total…" (never an old amount beside a new quantity) |
| A chosen line is invalid | The field error; the running total says "Fix the marked package to see the total." |
| No active packages | "No packages to sell yet." With `MANAGE_CATALOG`, add a link **Add a package** to Catalog |

Focus moves with the action: **Add** goes to the quantity, **Change price** selects the price, **Remove** returns to
that package's **Add** button and announces "Package Small removed."

## Wording

| Place | Text |
|---|---|
| Section heading | 2. Choose packages |
| Under the heading | Add one or more. What is inside a package cannot be changed. |
| Button | Add (accessible name "Add Package Small") |
| Stepper | group "Number of Package Small"; buttons "One more Package Small", "One less Package Small", "Remove Package Small" |
| Quantity error | Enter a whole number, 1 or more |
| Price error | Enter a price above ₱0 with at most 2 decimals |
| Nothing chosen, on save | Add at least one package |
| Invalid line, on save | Fix the packages marked below |
| Running total | "3 packages", the amount, **Continue to trip** |
| Running total, empty | No packages added yet. |

## Code changes

Frontend only. No API, database or request-body change. Draft rules live in `features/deliveries/lines.ts`.

1. **New `features/deliveries/PackagePicker.tsx`**: the section's list, one `PackageRow`, and the running total.
   Props: `packages`, `drafts`, `onChange`, `onRemove`, `problems`, `quote`, `branch`. `NewDeliveryPage` keeps the
   state, the form and the submit.
2. **Draft rules** in `NewDeliveryPage`:
   - A draft existing means the package is chosen; **Add** creates it with quantity `1`, **Remove** deletes it.
   - `toLines` today skips a blank quantity. It must report it as a problem instead, so clearing the field to retype
     neither drops the package nor saves a delivery without it.
   - Replace the `problems[id].includes('price')` test with `{ quantity?: string; price?: string }`.
3. **Money** comes only from the quote: line totals by `packageId` from `quote.lines[].lineTotal`, the running total
   from `quote.total`. Show neither while `quote.isPlaceholderData`. The preview adds money itself only because it has
   no server. Multiplying item counts for the load list is allowed.
4. **Running total** is shown below the desktop breakpoint (the review panel covers desktop). It is `sticky` inside the
   packages section. Below tablet width it must sit above the fixed bottom navigation in `AppShell`, including
   `env(safe-area-inset-bottom)`, and must not cover a focused field.
5. **Stock warning**: keep the one in the review. Say what is still needed under the list below desktop width. The server
   reports a shortage per product across all packages, so do not mark a single package as short.
6. **Reuse** `Button`, `TextField`, `FieldError` and `Money`. The stepper stays local to this file until a second
   screen needs one; its error shows under the whole row, so it uses `FieldError` rather than `TextField`.
7. **Docs**: update the first bullet of [ui-design.md](ui-design.md) §7.3.

## Tests

Update in `deliveries.test.tsx`: `fillNewDelivery` clicks **Add Package Small** and types in "Number of Package
Small"; the price test clicks **Change price** and types in "Price per package (₱)". The request-body assertions stay
unchanged, which shows the API contract did not move.

Add:

- Nothing is sent for a package that was never added.
- The stepper changes the quantity sent; **Remove** at 1 drops the line and returns focus to **Add**.
- A chosen package with an empty quantity blocks saving and shows the error.
- **Use ₱X** goes back to the list price: no `unitPrice` in the request.
- Without a branch, no total is shown.
- axe has no violations with one package chosen and its price field open.

Then run `npm --prefix frontend test`, `run lint`, `run typecheck`, `run build`, and check by hand at 360 px and
desktop width, keyboard only included.

## Order of work

One branch and pull request from `main`.

1. Draft rules and `PackagePicker` with add, stepper and remove, plus their tests.
2. Price change and line totals from the quote.
3. Running total, stock warning, empty state.
4. Phone check, accessibility check, `ui-design.md`.
