# Design decisions

The decisions that are expensive to reverse: what was chosen, why, and what it costs. Read the relevant entry before changing what it covers. To change one, replace its entry and say why in the commit.

## 1. Modular monolith

**Decision.** One Spring Boot application, one PostgreSQL database, one deployable, divided into modules whose boundaries ArchUnit enforces on every build.

- A module is used only through its `api` package. Dependencies point one way, with no cycles ([overview](overview.md)).
- A module owns its tables. Others never join to or write them; a ledger row points at its cause with a loose `source_type` + `source_id`, not a foreign key.
- Cross-module work runs in the caller's single transaction.

**Why / cost.** A delivery commits or rolls back as a whole with plain `@Transactional`: no sagas, no outbox, no eventual consistency. A module can be split out later because its boundary is already an interface and its data is already separate. The price is discipline, so the rules are executable. All modules scale together and share one connection pool (10 in production).

## 2. Append-only ledgers

**Decision.** `stock_movement` and `financial_entry` rows are inserted, never updated or deleted. A correction is a new row: a **reversal** (`reverses_id`, unique, so a row is undone once) or an owner-only **adjustment** with a reason. Every row records who, when and the Manila business date. `stock_balance` is a read model written by the same statement in the same transaction.

**Why / cost.** A complete audit trail, and any past report can be reproduced. A cancelled delivery leaves four visible facts (sale, cost, two reversals) that reports net to zero. Ledgers only grow, which is irrelevant at a few thousand rows a year. Fixing a mistaken reversal takes more steps than editing, by design. [Details](ledger-and-concurrency.md).

## 3. Stateless JWT with a database re-check

**Decision.** Login returns an HS256 JWT (8 hours, only HS256 accepted, secret of 32+ bytes). The app is a stateless resource server: no session, no cookie, CSRF off because no ambient credentials exist. **Every request** loads the user by id: missing or inactive is `401`, and the role comes from the database, not the token. Logout and password change raise `app_user.token_version`, so every older token fails. Login is throttled to 5 failures per 15 minutes per username and address.

**Why / cost.** A pure JWT could not be revoked, so a demoted or departed assistant would keep access for hours. The re-check makes deactivation, role changes, logout and password changes immediate, with no blacklist, for one primary-key read per request. There is no refresh token, the throttle is in memory (one instance), and rotating the secret signs everyone out, which is also the emergency revocation. Rejected: server sessions (shared storage, poor mobile fit), trusting claims, a blacklist table, opaque tokens. [Controls](../security.md).

## 4. Weighted average in SQL

**Decision.** `StockBalanceRepository.applyDelta` is one native `UPDATE`: it adds the delta only if `quantity + delta >= 0`, and for a positive delta with a cost sets `avg = round((qty x avg + delta x cost) / (qty + delta), 4)`. The statement takes the row lock, so concurrent changes queue and each sees the previous result. A zero-quantity row is created first so there is always a row to lock.

**Why / cost.** No lost updates and no oversell without optimistic retries or application locks. The formula in SQL is harder to unit test, so it is tested against PostgreSQL with a hand-calculated scenario and a seeded random model checked against a `BigDecimal` oracle. The statement is PostgreSQL-specific, which is acceptable for a fixed database. Rounding at every step can drift a fraction of a centavo; cost of goods is rounded per movement, which hides it. Callers lock products in ascending id.

## 5. Idempotent delivery creation

**Decision.** `POST /api/deliveries` takes an optional `Idempotency-Key`, scoped per user. A transaction-scoped advisory lock on `user:key` serialises same-key requests; `delivery_idempotency (key, user_id)` is the primary key and backstop. An identical retry returns the original delivery; a different body is `422`; the key row commits with the delivery, so a failed creation does not consume it.

**Why / cost.** A client that lost the response can retry until it gets an answer, and unrelated deliveries never wait on each other because the lock is on the key. "Identical" is judged on business content, and an omitted price override matches any price. Keys are kept indefinitely (one small row each). Cancel and refund are already safe to repeat (second cancel is `409`, refunds are capped).

## 6. Real PostgreSQL in tests

**Decision.** Pure unit tests (JUnit, Mockito, no Spring) for rounding, state transitions, validation order and orchestration. Integration and concurrency tests against **Testcontainers PostgreSQL 17**, the production engine, for constraints, locking, atomic SQL, the HTTP contract, security and rollback.

- Never substitute H2.
- A concurrency claim needs a test that races real transactions and fails when the mechanism is removed.
- Time comes from an injected `Clock`; no test sleeps.
- Architecture rules are tests too.

**Why / cost.** The tests that matter run on the engine that runs in production. The build needs Docker; the full suite takes about a minute while pure units finish in a second. See [testing](../testing.md).

## 7. `api` and `internal` packages

**Decision.** Every module except `shared` has exactly two top-level packages. `api/` holds what other modules may use: `<Module>Api`, `model/` (views, commands, enums), `exception/`, `security/`. `internal/` holds `web/`, `service/` (including the `*Api` implementation), `model/`, `persistence/`, plus `security`, `config`, `export` where needed. `delivery` and `report` have no `api`. Layers inside `internal` point one way: `web` -> `service` -> `persistence`.

**Why / cost.** Flat packages with package-private access gave compiler protection but crammed 22 files into `identity` and hid each module's contract inside nested records. Sub-packages need `public` classes, so ArchUnit now guards the boundary instead of the compiler. Keep the architecture tests in the required checks, since disabling them removes the protection. Rejected: layer packages for the whole app, Spring Modulith (a dependency for rules ArchUnit already checks), and a multi-module Maven build (more complexity than needed yet).

## 8. Pull-based deployment to the Docker Desktop host

**Decision.** CI publishes the production image to GHCR only on a push to `main` after every gate passes (`publish-image` in `ci.yml`). The production host pulls it: a Windows scheduled task runs `scripts/deploy.ps1` every 5 minutes. It backs up the database, starts the new image, and rolls back if the healthcheck fails. GitHub never connects to the host, and no deploy credential is stored in GitHub.

**Why / cost.** The host is a Docker Desktop machine that GitHub-hosted runners cannot reach. A self-hosted runner would execute workflow code on that machine, which is risky on a public repository. The pull model needs only outbound connections. The cost is latency (up to about 5 minutes after a merge), and the host must be on and signed in. Migrations are forward-only, so a rollback across a migration needs a database restore; the script cannot undo that. Rejected: a self-hosted runner, and pushing over SSH to a machine behind a router.

## 9. Demo mode: seeded data and a reset, only under the `demo` profile

**Decision.** With `SPRING_PROFILES_ACTIVE=demo` an empty database is seeded with two documented accounts (`owner` / `demo-owner-pass`, `assistant` / `demo-assistant-pass`) and sample records, and the owner may reset everything to that state from Settings (`POST /api/demo/reset`), or clear it to an empty system (`POST /api/demo/clear`: every delivery, stock movement, payment, expense and audit entry gone, every quantity and amount 0; the demo accounts and the migrated catalog kept, as on a fresh install, so someone can still sign in and record). Identity creates the accounts and runs each module's `DemoSeedStep` (stock, delivery, finance) in one transaction, so every record goes through the normal services and rules. Reset drops and rebuilds the schema with Flyway `clean` + `migrate`; `clean` is enabled only in `application-demo.yaml`, and the app refuses to start with both `demo` and `prod`. Outside demo mode `GET /api/demo` says `enabled: false` and reset answers 404. Concurrent resets are refused by a session-level PostgreSQL advisory lock.

**Why / cost.** Demos, training and UI work need realistic data and a quick way back to it. Wiping the schema keeps the append-only rules intact: no trigger is weakened and no ledger row is deleted by application code; the whole schema, triggers included, is rebuilt. The cost: the demo passwords are public, so a demo server must never hold real data, and a reset ends every session. Rejected: a reset in production (it would need the audit triggers weakened and could destroy the business record), deleting rows table by table (fights the triggers), and seeding through SQL (bypasses average cost and the ledgers).

## 10. The application image serves the UI

**Decision.** One image holds the whole application. The Dockerfile builds the React app in a Node stage and copies `frontend/dist` into the jar's `static/` folder; Spring Boot serves it at `/` and the API at `/api`, from one origin, so no CORS and no separate web server. `UiPaths` (shared) splits paths: `/api`, `/actuator`, `/v3` and `/error` are server paths with their existing rules, everything else is UI. GET and HEAD on UI paths are public (the sign-in page is one of them; all data stays behind `/api`). A client-side route without a file (`/deliveries/12`) gets `index.html`; a missing file (`/missing.js`) stays 404. UI pages get a same-origin Content-Security-Policy (`script-src 'self'`, `connect-src 'self'`, `frame-ancestors 'none'`, inline style attributes only); API responses keep `default-src 'none'`. Content-hashed bundles under `/assets` are cached for a year.

**Why / cost.** It fits the one-image pull deploy (decision 8) and removes a moving part. The image build now needs Node as well as the JDK, and a UI change ships as a new application image. Rejected: a separate nginx container (a second image to publish and deploy, plus CORS or a proxy), and serving the UI from a CDN (needs internet, against the offline goal).

## 11. Edit the baseline until production, then only add migrations

**Decision.** While no database holds real data (development and demo), a small change is made in the existing migration of its module; a big change (a new table or module, moving or transforming data, restructuring) is a new file. From the first production database on, applied migrations are never edited and every change is a new file. `V7` (branch names) and `V8` (a package price) were folded into `V2` and `V5` on that basis.

**Why / cost.** One-line versions made the history long without protecting anything, since demo and development databases are rebuilt freely. The cost: editing a file changes its Flyway checksum, so any database built earlier must be recreated, and someone has to know whether production exists yet. Rejected: a new file for every change (the clutter this removes) and `flyway repair` on old databases (it records the new checksum without applying the change).

## 12. The application compresses its own responses; screens load on demand

**Decision.** The server gzips HTML, CSS, JavaScript, JSON and SVG over 2 KB (`server.compression`). CSV exports are not compressed, because they are streamed. In the UI, sign-in, the app frame and the dashboard load first; every other screen is a separate file fetched when opened, and the libraries sit in their own file that stays cached across releases.

**Why / cost.** Assistants use a small phone, and the image serves the UI with no web server in front of it (decision 10), so nothing else would compress. Compressing responses that mix secrets with attacker-chosen text can leak them (BREACH); that needs a browser tricked into sending authenticated requests, and this API authenticates with a bearer header that another site cannot make the browser send. Revisit that if authentication ever moves to cookies. The cost: some CPU per response, and a screen opened for the first time after a deployment may ask for a file that no longer exists, which shows the reload screen. Rejected: relying on a reverse proxy (the install does not require one to compress).

## 13. Delivery price overrides are allowed for everyone and audited

**Decision.** Any role may sell a package at a price other than its list price (customers negotiate on the spot). Each delivery with at least one such line writes one `PRICE_OVERRIDDEN` row on entity `DELIVERY` to the audit trail, in the delivery's transaction: the delivery code and, per overridden line, the list price, the price charged, the quantity and the difference. A price sent equal to the list price is not an override. The `delivery` module now depends on `audit` for this.

**Why / cost.** A security review found that an assistant could record a sale at any positive price (down to 0.01) and keep the difference, with nothing pointing the owner at it. Auditing keeps the business rule and makes every override visible with who made it. Rejected: owner-only overrides (blocks legitimate discounts when the owner is away) and a minimum price (needs a percentage nobody has set, and still hides overrides above it). The cost: overrides are detected after the fact, not prevented; the owner has to look at the trail (filter by *Delivery price overrides*). No migration was needed: `audit_log` stores action and entity as text without a check constraint.
