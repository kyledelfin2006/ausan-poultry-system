# AGENTS.md

Briefing for AI coding agents (and new contributors). It states the rules that must not be broken and links to the
detailed docs instead of repeating them. If this file and a linked doc disagree, the doc wins: fix this file.

## What this is

**Ausan Poultry System**: a backend for **Ausan Agri Trading**, a trading and ready-to-lay (RTL) delivery business with two
branches (Aklan Branch and Antique Branch). It buys cages, chickens, nipples, water jugs, feeders and feed from suppliers
and resells them in fixed packages through deliveries. Currency is PHP, dates are Manila business dates. Two roles:
**OWNER** (everything, including
cost and profit) and **ASSISTANT** (records purchases and deliveries; cannot see cost or profit, cancel, return, refund
or edit the catalog or users). The React frontend lives in `frontend/` (foundation built; screens follow the phases in
[docs/design/ui-implementation-plan.md](docs/design/ui-implementation-plan.md)). Details: [docs/product.md](docs/product.md).

## Stack

Java 25, Spring Boot 4.2.1, Maven (always `./mvnw`), PostgreSQL 17, Flyway, Spring Data JPA with Hibernate
`ddl-auto: validate`, Spring Security (stateless JWT), springdoc OpenAPI, Spring REST Docs, Actuator + Prometheus.
Tests: JUnit 5, Mockito, AssertJ, Testcontainers, ArchUnit, JaCoCo. The shell is PowerShell on Windows; Bash also works.

## Commands

```powershell
./mvnw verify                                   # everything incl. coverage gate (Docker must be running)
./mvnw test -DexcludedGroups=integration        # unit + architecture only, no Docker
./mvnw test -Dgroups=integration                # PostgreSQL tests (Docker required)
./mvnw -Dtest=DeliveryServiceUnitTests test     # one class
./mvnw javadoc:javadoc                          # Javadoc lint (-Xdoclint:all,-missing)
docker compose up -d                            # local PostgreSQL (compose.yaml; needs .env)
npm --prefix frontend test                      # UI tests (also: run lint, typecheck, build, api:check)
```

UI rules: tokens and screens in [docs/design/ui-design.md](docs/design/ui-design.md), components and states in
[docs/design/ui-components.md](docs/design/ui-components.md). Drive the UI by `capabilities`, never role names; format
server money, never compute it; Manila dates via `src/lib/dates.ts`; time only through `src/lib/clock.ts`.

Run `./mvnw verify` before every push. Setup and configuration: [README](README.md).

## Architecture (enforced by ArchUnit, so the build fails if broken)

A **modular monolith** in `kyle.poultry`: `identity`, `catalog`, `stock`, `finance`, `delivery` (orchestrates stock and
finance), `report` (read-only), `audit`, `shared`. One database, one deployable ([decisions](docs/architecture/decisions.md)).

- Modules talk **only through their public `*Api` interfaces** (`CatalogApi`, `StockApi`, `FinanceApi`, ...). Never
  import another module's `internal` package, and never join to or write another module's tables; link rows with a
  loose `source_type` + `source_id`, not a foreign key.
- Layout per module: `<module>.api` (interfaces, view records) and `<module>.internal.{web,service,persistence}`.
  Dependencies point one way: web -> service -> persistence. Entities and repositories are package-private and never
  cross the module boundary or appear in controllers; views are immutable records.
- Controllers are `*Controller` + `@RestController`, never `@Transactional`, never touch repositories. Services own
  the transaction. A request is **one transaction**: every `*Api` call joins it, so a delivery, its stock movements
  and its ledger rows commit or roll back together. Reads are `readOnly`.
- Who is acting (`Actor`: user id and role) is passed explicitly into service calls.

The Docker image is the whole application: a Node stage builds `frontend/`, and Spring Boot serves it at `/` next to
`/api` ([decision 10](docs/architecture/decisions.md)); `shared.web.UiPaths` decides which paths are UI.

Demo mode (`demo` profile) seeds documented accounts and sample data through each module's `DemoSeedStep` and lets the
owner reset by rebuilding the schema; it refuses to run with `prod` ([decision 9](docs/architecture/decisions.md)).

Read the relevant entry in [decisions.md](docs/architecture/decisions.md) before changing what it covers; to change a
decision, replace its entry and say why. Deeper detail: [overview](docs/architecture/overview.md),
[ledgers and concurrency](docs/architecture/ledger-and-concurrency.md), [key flows](docs/architecture/sequences.md).

## Domain invariants (do not weaken)

- **Append-only history.** `stock_movement` and `financial_entry` rows are never updated or deleted. A correction is a
  new row: a reversal (`reverses_id`, unique) or an owner-only adjustment with a reason. `audit_log` is also
  append-only, enforced by database triggers (update, delete and truncate refused).
- **Weighted average cost** per product per branch, updated in one atomic native SQL statement (`applyDelta`). Unit
  costs have 4 decimals. Opening stock and donations cost 0. Stock never goes negative.
- **Concurrency without Java locks.** Every guarantee is a row lock, advisory lock, atomic statement or constraint,
  proven by a test that races real transactions. Lock products in ascending id order.
- **Idempotent deliveries.** `POST /api/deliveries` accepts `Idempotency-Key` (scoped per user); a retry returns the
  original, a different body is 422.
- **All-or-nothing sales.** Stock for every package line, the sale, cost of goods and payment are one transaction;
  short stock saves nothing. Payment must equal the total.
- **Lifecycle.** ACTIVE -> DONE or CANCELLED; DONE -> RETURNED. A done delivery cannot be cancelled. Cancel and return
  restore stock and reverse the sale but keep the payment visible as *retained* until refunded. No transfers between
  branches. Package contents never change once created (deliveries snapshot them).
- **Money.** `BigDecimal`, scale 2, half-up. The entry *type*, never a sign, gives direction.
- **Time.** Use the injected `Clock` (`Asia/Manila`). Production code never calls no-argument `now()`
  (`CodingRulesTests` fails the build).
- **Errors.** RFC 9457 problem details with stable codes: 400 validation, 401, 403, 404, 409 conflict (including
  constraint clashes), 422 rule violation. Every request gets an `X-Request-Id`.
- **Audit.** Every master-data change (users, products, branches, packages) and every delivery price override writes one
  `audit_log` row in the same transaction. Audit rows never hold secrets.

## Security

Stateless HS256 JWT, **re-checked against the database on every request** (inactive or missing user is 401; the role
comes from the database, not the token). Logout and password change bump `app_user.token_version`. Login is
throttled. CORS is deny-by-default. The JWT secret has no default (32+ bytes, 16+ distinct byte values) and the app
refuses to start without it. Never commit secrets; `.env` and `.env.*` are gitignored, `.env.example` is the template. Never log or
audit passwords or tokens. Authorization is tested by a security matrix. See [docs/security.md](docs/security.md).

## Database and migrations

Flyway migrations in `src/main/resources/db/migration` are the only way the schema changes; Hibernate only validates.
The baseline is V1-V6, one per module. Where a change goes depends on its size and on whether any database holds data to keep:

- **Small change while in development or demo** (a seed value, a column, a constraint or index): edit the module's existing
  migration. Databases built before the edit must be recreated; say so in the PR.
- **Big change** (a new table or module, moving or transforming data, restructuring): add a new migration.
- **Once in production** (a deployed database holds real data): never edit an applied migration; always add a new one.
- A new migration goes **above the highest number** (`outOfOrder` is off).
- A new `not null` column on a table with data needs a default or a backfill in the same migration.
- Keep every constraint and index in [data-model.md](docs/architecture/data-model.md); dropping one needs a decision entry.
- Entity changes and migrations land in the same PR, or the migration test fails.

## Testing and quality gates

Gates (CI and `verify`): tests, JaCoCo floor (**85% line, 75% branch; never lower them, write the missing test**),
ArchUnit, Javadoc lint, maven-enforcer (Java 25+, Maven 3.9+), Flyway + Hibernate validate on an empty PostgreSQL,
OpenAPI snapshot, Trivy dependency scan (no HIGH/CRITICAL).

- Choose the smallest test that proves the promise: pure unit test for arithmetic and state rules; Mockito for
  collaboration; **real PostgreSQL 17 via Testcontainers for any constraint, lock, atomic SQL or rollback**. Never
  substitute H2.
- A concurrency claim needs a test that races real transactions and fails when the mechanism is removed. No test
  sleeps; time comes from the injected `Clock`.
- The OpenAPI contract is generated and compared with `docs/api/openapi.json`. After an intended API change run
  `./mvnw test "-Dtest=OpenApiSnapshotTests" "-Dopenapi.update=true"` and update `docs/api/`.
- New behaviour needs a test that would fail without the change. Full conventions: [docs/testing.md](docs/testing.md).

## Code standards

- Every class, interface, record and enum has Javadoc; every method and constructor does too (tests included), with
  `@param`, `@return`, `@throws` for non-trivial ones. Javadoc must lint cleanly.
- Method bodies carry short `//` comments explaining **why**, updated in the same change as the code.
- Prefer records for views and requests, constructor injection, and package-private implementations.

## Workflow

- Branch from `main`, open a PR, CI must pass; never commit to `main` directly. Use the
  [PR template](.github/pull_request_template.md).
- Record decisions people will question in `docs/architecture/decisions.md`; reflect API changes in `docs/api/`.
- Deployment is manual and forward-only (back up first): [docs/operations.md](docs/operations.md).

## Where to look

| Need | Read |
|---|---|
| Setup, config, Docker, CI | [README](README.md) |
| Business rules, roles, glossary | [docs/product.md](docs/product.md) |
| UI work still to do (handoff) | [docs/design/ui-remaining-work.md](docs/design/ui-remaining-work.md) |
| Module structure, cross-cutting rules | [docs/architecture/overview.md](docs/architecture/overview.md) |
| Tables, constraints, migration rules | [docs/architecture/data-model.md](docs/architecture/data-model.md) |
| Locking, ledgers, cost maths | [docs/architecture/ledger-and-concurrency.md](docs/architecture/ledger-and-concurrency.md) |
| API conventions, rules, errors | [docs/api/](docs/api/README.md) |
| Threat model and controls | [docs/security.md](docs/security.md) |
| Test conventions and gates | [docs/testing.md](docs/testing.md) |
| Deploy, backup, restore | [docs/operations.md](docs/operations.md) |
