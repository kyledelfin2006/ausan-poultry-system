<h1 align="center">Ausan Poultry System - Stock, Delivery and Finance Management</h1>

<p align="center">
  <img src="assets/ausan-poultry-system-logo.png" alt="Ausan Poultry System logo" width="480">
</p>

<!-- Badges: CI, CD, Java, Spring Boot, React, TypeScript, PostgreSQL, Docker -->
<p align="center">
  <a href="https://github.com/kyledelfin2006/ausan-poultry-system/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/kyledelfin2006/ausan-poultry-system/ci.yml?branch=main&label=CI&logo=github"></a>
  <img alt="CD: image publish, pull-based deploy" src="https://img.shields.io/badge/CD-pull--based-lightgrey?logo=github">
  <img alt="Java 25" src="https://img.shields.io/badge/Java-25-ED8B00?logo=openjdk&logoColor=white">
  <img alt="Spring Boot 4.2.1" src="https://img.shields.io/badge/Spring%20Boot-4.2.0-6DB33F?logo=springboot&logoColor=white">
  <img alt="React 19: foundation built" src="https://img.shields.io/badge/React-19%20foundation-61DAFB?logo=react&logoColor=black">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white">
  <img alt="PostgreSQL 17" src="https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white">
  <img alt="Docker" src="https://img.shields.io/badge/Docker-Containerized-2496ED?logo=docker&logoColor=white">
</p>

<p align="center">
  <img src="assets/readme/ausan-demo.gif" alt="Ausan in demo mode: one-click demo sign-in, stock at the Aklan and Antique branches, recording a purchase, creating a server-priced delivery, the deliveries list, a delivery's timeline, the demo data settings, and the phone layout" width="860">
</p>

> **Try Ausan:** `docker compose -f compose.demo.yaml up` ([details](#run-with-docker-offline)), open <http://localhost:8080> and sign in with the public [demo accounts](#demo-accounts). It seeds a large stock at both branches, three light deliveries and a low-stock alert, and the owner can reset everything from **Settings**. No public instance is deployed yet; run it locally with the [Quick Start](#quick-start).

> **Naming.** The official name of the system is **Ausan Poultry System**; the repository is `ausan-poultry-system`. The Maven artifact (`poultry`) and Java package (`kyle.poultry`) are technical identifiers and keep their names.

## Project Overview

The **Ausan Poultry System** supports **Ausan Agri Trading**, a trading and ready-to-lay (RTL) delivery business operating across **Aklan Branch** and **Antique Branch**. It buys cages, chickens, nipples, feeders, feed bags and water jugs from suppliers, then sells goods and fulfills RTL deliveries in pre-set **packages**. See [Ausan Agri Trading on Facebook](https://www.facebook.com/ausanfarm).

Before the system, stock, deliveries and money lived in paper logs, notepads and phone calls. The shared record improves day-to-day visibility by helping staff verify stock, trace deliveries, and see how sales and expenses affect cash. A paid delivery creates the stock movement, sale, cost of goods and payment in a single transaction; saved history remains auditable.

| Layer | Technology |
|---|---|
| Language / runtime | Java 25 |
| Framework | Spring Boot 4.2.1 (Web MVC, Data JPA, Security, Validation, Actuator) |
| Database | PostgreSQL 17, Flyway migrations |
| Auth | Stateless JWT (HS256), username and password |
| API contract | OpenAPI (springdoc), committed as `docs/api/openapi.json` |
| Tests | JUnit 5, Testcontainers (real PostgreSQL), ArchUnit, JaCoCo, Spring REST Docs |
| Packaging | Docker (multi-stage, layered jar), Docker Compose |
| CI | GitHub Actions, Dependabot |
| Frontend | React 19, Vite, TypeScript, Tailwind CSS, TanStack Query, in `frontend/`, served by the Spring Boot app from the same image: **all screens built**; the release pass (screen reader, real phones) remains |

## Table of Contents

- [Project Overview](#project-overview)
- [Features](#features)
- [Architecture](#architecture)
- [Engineering problems solved](#engineering-problems-solved)
- [Quick Start](#quick-start)
  - [Run with Docker (offline)](#run-with-docker-offline)
  - [Run with demo data](#run-with-demo-data)
  - [Run offline](#run-offline)
  - [Frontend (development)](#frontend-development)
- [Demo Accounts](#demo-accounts)
  - [What the demo data contains](#what-the-demo-data-contains)
  - [Reset data to default, or clear all data](#reset-data-to-default-or-clear-all-data)
- [Configuration & Secrets Management](#configuration--secrets-management)
  - [Environment Variables](#environment-variables)
  - [CI/CD Secrets](#cicd-secrets)
  - [Security Policy](#security-policy)
- [API Usage & Documentation](#api-usage--documentation)
- [Docker Infrastructure](#docker-infrastructure)
  - [Container topology](#container-topology)
  - [File inventory](#file-inventory)
  - [The application image (Dockerfile)](#the-application-image-dockerfile)
  - [Local stack (compose.yaml)](#local-stack-composeyaml)
  - [Demo stack (compose.demo.yaml)](#demo-stack-composedemoyaml)
  - [Production stack (compose.prod.yaml)](#production-stack-composeprodyaml)
  - [Operations scripts](#operations-scripts)
  - [Networking, ports, volumes, and health](#networking-ports-volumes-and-health)
  - [Image pinning and updates](#image-pinning-and-updates)
  - [Docker safety rules](#docker-safety-rules)
- [CI/CD Pipeline Architecture](#cicd-pipeline-architecture)
- [Deployment](#deployment)
- [Testing](#testing)
- [Documentation](#documentation)
- [Contributing](#contributing)
- [Project Status](#project-status)
- [License](#license)

---

## Features

- **Catalog:** products, branches and sales packages (Small 55,000; Medium 120,000; Commercial 410,000 PHP), each package a fixed set of products. Package contents are still being finalised by the owner.
- **Stock ledger:** append-only stock movements (purchase, opening stock, donation, usage, adjustment, delivery) with per-branch balances, an all-branch summary and reorder-level flags.
- **Weighted average costing:** every branch and product keeps an average cost updated on purchases; opening stock and donations cost 0.
- **Finance ledger:** append-only entries for expenses, sales, cost of goods and payments.
- **Deliveries:** create (paid in full), mark done, cancel, refund; frozen package names and prices; idempotent creation with `Idempotency-Key`; filters, status counts and an owner's receipt.
- **Reports:** period summary, profit, inventory value, dashboard figures, day/month series and CSV exports.
- **Identity and security:** two roles (OWNER, ASSISTANT), user administration, password rules, login throttling, logout with immediate session revocation, CORS and security headers.
- **Audit and observability:** audit trail of master-data changes, request ids, structured logs and Prometheus metrics.

Roles, the user flow and the business rules (append-only ledgers, cancel and refund policy) are in [docs/product.md](docs/product.md).

## Architecture

A **modular monolith** in `kyle.poultry` with PostgreSQL as the only dependency ([design decision 1](docs/architecture/decisions.md#1-modular-monolith)).

| Module | Responsibility |
|---|---|
| `identity` | users, roles, login, JWT, owner bootstrap |
| `catalog` | products, branches, sales packages |
| `stock` | append-only stock movements, balances, weighted average cost |
| `finance` | append-only financial ledger |
| `delivery` | deliveries and their lifecycle; orchestrates stock and finance |
| `report` | read-only period reports, dashboard and series |
| `audit` | append-only audit trail of master-data changes |
| `shared` | error handling and stable error codes, paging format, OpenAPI contract, exceptions, clock |

**Rule: modules talk to each other only through their public `*Api` interfaces** (`CatalogApi`, `StockApi`, `FinanceApi`). Implementations, entities and repositories are package-private. ArchUnit tests fail the build if this is broken.

Full detail: [architecture overview](docs/architecture/overview.md), [data model](docs/architecture/data-model.md), [ledgers and concurrency](docs/architecture/ledger-and-concurrency.md), [key flows](docs/architecture/sequences.md), and the seven [design decisions](docs/architecture/decisions.md) (modular monolith, append-only ledgers, stateless JWT with database re-check, weighted average in SQL, idempotent deliveries, real PostgreSQL in tests, `api`/`internal` packages).

## Engineering problems solved

- **Overlapping requests.** Two staff, a retrying phone, or a cancel racing a "done" must not corrupt stock or money. The code uses no Java locks: every guarantee is a row lock, advisory lock, atomic statement or constraint, each proven by a concurrency test against real PostgreSQL ([ledgers and concurrency](docs/architecture/ledger-and-concurrency.md)).
- **Safe retries.** A dropped connection leaves the client unsure whether a delivery was created. `Idempotency-Key` makes the retry return the original delivery; two simultaneous requests with one key create exactly one delivery.
- **Correct cost of goods.** The weighted average is updated atomically in SQL, so concurrent purchases cannot read a stale average.
- **All-or-nothing sales.** Stock for every package line, the sale, cost and payment are written in one transaction; insufficient stock saves nothing.
- **Immediate session revocation.** Tokens are stateless, but the user is re-checked on every request, so deactivating a user or logging out ends their sessions at once.
- **A contract the frontend can trust.** The OpenAPI spec is generated from the code and compared with the committed copy by a snapshot test, and error codes are stable and tested.

## Quick Start

### Prerequisites

- JDK 25
- Docker Desktop running (PostgreSQL for development and for the tests)
- Nothing else: the Maven wrapper (`mvnw`) is included

### Installation

The dev `compose.yaml` starts PostgreSQL automatically when the app starts (Spring Boot docker-compose support). Its password, the signing key and the first owner come from a git-ignored `.env` file.

PowerShell:

```powershell
git clone https://github.com/kyledelfin2006/ausan-poultry-system.git
cd ausan-poultry-system

# Once: create .env, then replace every placeholder in it (the file says how to generate each value)
Copy-Item .env.example .env

# In each new terminal: load .env into the session (Compose reads the file itself; the app reads the environment)
Get-Content .env | Where-Object { $_ -match '^[A-Z_]+=.' } | ForEach-Object { $name, $value = $_ -split '=', 2; Set-Item "Env:$name" $value }

./mvnw spring-boot:run
```

bash: `cp .env.example .env`, edit it, then `set -a; . ./.env; set +a` and `./mvnw spring-boot:run`.

**Passwords in `.env`:** use only letters, digits and `_ - + / =`, without quotes. Compose and bash replace `$NAME` inside a value, bash also breaks on spaces and `&`, and PowerShell keeps quotes, so the app would get a different password from the one you typed. Generate a safe one with `openssl rand -hex 24`, or in PowerShell 7 `[Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(24))`.

The API is then on <http://localhost:8080>. Log in and call it as shown in the [integration guide](docs/api/integration-guide.md).

### Run with Docker (offline)

The whole application in Docker, with nothing else installed: one image serves the UI and the API, next to a throw-away PostgreSQL. Build once while online, then it runs with no connection:

```powershell
docker compose -f compose.demo.yaml build               # once, online (base images, Maven and npm packages)
docker compose -f compose.demo.yaml up -d --pull never  # any time, offline; open http://localhost:8080
docker compose -f compose.demo.yaml down                # stop; the demo data is discarded
```

If port 8080 is taken, set `$env:DEMO_PORT = "8082"` (bash: `DEMO_PORT=8082 docker compose ...`) and open that port instead. Sign in with the [demo accounts](#demo-accounts). After changing the code, rebuild with `up --build`. This runs the production build of the UI under the production security headers, so it is also the quickest check of what a deploy will serve.

### Run with demo data

On Windows, one command starts everything (database, backend, frontend) and opens the browser; it works offline after a one-time preparation, see [Run offline](#run-offline):

```powershell
./scripts/run-demo.ps1
```

By hand, on any OS: start a throw-away database (it is deleted when stopped), then the app in demo mode. It seeds the [demo accounts](#demo-accounts) on first start; the dev `compose.yaml` volume is left alone.

```powershell
docker run --rm -d --name ausan-demo-db -e POSTGRES_DB=poultry -e POSTGRES_USER=poultry -e POSTGRES_PASSWORD=poultry -p 127.0.0.1:55432:5432 postgres:17

$env:APP_SECURITY_JWT_SECRET = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(48))
$env:SPRING_PROFILES_ACTIVE = "demo"
./mvnw spring-boot:run "-Dspring-boot.run.arguments=--spring.docker.compose.enabled=false --spring.datasource.url=jdbc:postgresql://127.0.0.1:55432/poultry --spring.datasource.username=poultry --spring.datasource.password=poultry"
```

Then start the frontend (next section) and sign in at <http://localhost:5173>. Stop with `Ctrl+C` and `docker stop ausan-demo-db`.

### Run offline

Nothing in the running app needs the internet: fonts and icons are bundled, the browser talks only to the local frontend server, and the backend talks only to the local PostgreSQL container. Only the **first** setup downloads things, so do it once while online:

```powershell
./scripts/run-demo.ps1 -Prepare
```

That pulls the `postgres:17` image, downloads every Maven dependency and plugin (a package build with tests skipped) and installs the frontend packages from `package-lock.json`. After that, with no connection:

```powershell
./scripts/run-demo.ps1                 # database + backend + frontend, then opens http://localhost:5173
./scripts/run-demo.ps1 -ApiPort 8081   # if port 8080 is taken (also -WebPort, -DbPort, -NoBrowser)
./scripts/run-demo.ps1 -Stop           # stops all three; the demo data is deleted and re-seeded next time
```

The script never downloads anything on a normal run: Docker uses `--pull never`, Maven runs with `-o` (offline) and Vite serves from `node_modules`. It stops with a clear message if something was not prepared. The backend and frontend run in their own windows so you can watch their logs. It needs PowerShell 7 and Docker Desktop.

The same thing by hand (macOS, Linux or Git Bash), after `docker pull postgres:17`, `./mvnw -DskipTests package` and `npm ci` once online:

```bash
docker run --rm -d --pull never --name ausan-demo-db -e POSTGRES_DB=poultry -e POSTGRES_USER=poultry   -e POSTGRES_PASSWORD=poultry -p 127.0.0.1:55432:5432 postgres:17
export APP_SECURITY_JWT_SECRET="$(openssl rand -base64 48)" SPRING_PROFILES_ACTIVE=demo
./mvnw -o spring-boot:run "-Dspring-boot.run.arguments=--spring.docker.compose.enabled=false   --spring.datasource.url=jdbc:postgresql://127.0.0.1:55432/poultry --spring.datasource.username=poultry --spring.datasource.password=poultry"
# second terminal
cd frontend && npm run dev            # http://localhost:5173
```

Tests can run offline too once `postgres:17` and `testcontainers/ryuk` are pulled (any earlier `./mvnw verify` pulls both): `./mvnw -o verify`.

### Frontend (development)

Needs Node.js 22 or later. With the backend running on :8080, Vite proxies `/api` so the browser sees one origin.

How the pieces connect:

```text
browser ──> Vite dev server :5173 ──(serves the React app)
   │
   └─ fetch("/api/...") ──> same Vite server ──proxy──> Spring Boot :8080 (API_URL) ──JDBC──> PostgreSQL
```

The React app only ever calls relative `/api/...` URLs, so it never needs to know where the backend is and no CORS is involved. Vite forwards those calls to `API_URL` (default `http://localhost:8080`; set `API_URL=http://localhost:8081` to point elsewhere). Each call carries the sign-in token as `Authorization: Bearer …` (kept in the tab's `sessionStorage`); the backend checks it against the database on every request. In the Docker image it is the same single origin without Vite: the built frontend is served by the Spring Boot app itself, at `/`, next to `/api` ([decision 10](docs/architecture/decisions.md)).

```powershell
cd frontend
npm ci
npm run dev        # http://localhost:5173
npm test           # Vitest + Testing Library + axe, API mocked with MSW
npm run lint; npm run typecheck; npm run build
npm run api:types  # regenerate src/api/schema.d.ts after docs/api/openapi.json changes
```

Design rules: [docs/design/](docs/design/ui-design.md).

## Demo Accounts

These **public demo accounts** exist only when the server runs with the `demo` profile, and they use synthetic data. Their passwords are published on purpose: never reuse them, and never run demo mode against a database you want to keep. Normal and production runs have no seeded accounts; the first owner comes from the bootstrap variables (see [Configuration](#configuration--secrets-management)).

| Role | Username | Password | Can do | Seed method |
| --- | --- | --- | --- | --- |
| `OWNER` | `owner` | `demo-owner-pass` | Everything, including cost, profit, users and **Reset data to default** | [Docker](#run-with-docker-offline) or [Run with demo data](#run-with-demo-data): seeded on first start |
| `ASSISTANT` | `assistant` | `demo-assistant-pass` | Record purchases, deliveries and expenses; no cost, profit or owner actions | Same run, seeded together with the owner |

Below the sign-in form, **Sign in as Owner** and **Sign in as Assistant** sign in with one click, and show the credentials for anyone who prefers to type them (frame 1 of the GIF above).

### What the demo data contains

Every record is created through the normal services, so stock, weighted average cost and both ledgers are consistent:

- Stock-heavy purchases at Aklan Branch and Antique Branch (about ₱650,000 each: chickens, cages, nipples, feeders, feed), plus a water-jug purchase by the assistant.
- Three light deliveries: two done and one on the road (₱230,000.00 of packages in total). Nothing is cancelled or returned, so no day shows negative sales; cancel or return one as the owner to see those states.
- One expense (truck fuel) and a water-jug reorder level above its balance, so the low-stock alert shows.

### Reset data to default, or clear all data

Signed in as the demo owner, open **Settings > Demo data**. Two actions sit side by side:

| Action | Keeps | Removes | Confirm by typing |
| --- | --- | --- | --- |
| **Reset data to default** | the two demo accounts, the catalog, fresh sample data | everything recorded since | `RESET` |
| **Clear all data** | the two demo accounts, the catalog (products, branches, packages) | all deliveries, stock, payments, expenses and the audit history: every quantity and amount becomes 0 | `CLEAR` |

Both drop and rebuild the schema with Flyway and sign everyone out (`POST /api/demo/reset`, `POST /api/demo/clear`); the sign-in page then says what happened. Assistants cannot do either. Outside demo mode the section is hidden and both endpoints answer 404, and the app refuses to start with `demo` and `prod` together. Details: [operations](docs/operations.md#7a-demo-mode-never-on-a-production-database), [decision 9](docs/architecture/decisions.md).

## Configuration & Secrets Management

### Environment Variables

All production settings, and the development database password, come from a `.env` file (template: [.env.example](.env.example); `.env` and copies such as `.env.drill` are git-ignored). Compose refuses to start if a required value is missing. The "Required" column is for production; the development `compose.yaml` requires only `POSTGRES_PASSWORD`.

| Variable | Required | Purpose |
|---|---|---|
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | yes | PostgreSQL container |
| `SPRING_DATASOURCE_URL`, `_USERNAME`, `_PASSWORD` | yes | Datasource used by the app (password must equal `POSTGRES_PASSWORD`) |
| `APP_SECURITY_JWT_SECRET` | yes | HS256 signing key, 32+ bytes and 16+ distinct byte values. Changing it logs everyone out |
| `APP_BOOTSTRAP_OWNER_USERNAME`, `_PASSWORD` | first start only | Creates the first OWNER, who must change the bootstrap password before using other API routes; remove afterwards |
| `APP_CORS_ALLOWED_ORIGINS` | no | Exact frontend origins, comma-separated; empty means same-origin only |
| `POSTGRES_PORT` | no | Development only: host port of the database (default 5432) |
| `APP_PORT` | no | Host port for the API (default 8080) |
| `JAVA_OPTS` | no | JVM flags (default `-XX:MaxRAMPercentage=75`) |

### CI/CD Secrets

The test jobs need **no secrets**: they read the repository (`permissions: contents: read`), run tests against a Testcontainers PostgreSQL, and scan Maven dependencies. The `publish-image` job uses the built-in `GITHUB_TOKEN` with `packages: write` on `main` only, so no personal token is stored in GitHub. No deployment credential exists in GitHub; the deploy host uses its own registry login (see [docs/operations.md](docs/operations.md#2a-automatic-deploy-from-the-published-image)).

### Security Policy

There is no separate `SECURITY.md`. The security reference (assets, threat model, controls and the test behind each) is in [docs/security.md](docs/security.md). To report a vulnerability, contact the repository owner privately rather than opening a public issue.

## API Usage & Documentation

Exchange a username and password for a JWT (8 hours, no refresh) and send it as `Authorization: Bearer <token>`. After 5 failed attempts in 15 minutes a username is throttled (`429`), and after 20 failures from one address across any usernames that address is too.

```http
POST /api/auth/login
{ "username": "owner", "password": "your-password" }
```

Create a delivery (safe to retry with the same `Idempotency-Key`; `201` returns the delivery, `409` means insufficient stock and nothing is saved):

```http
POST /api/deliveries
Authorization: Bearer <token>
Idempotency-Key: 6f1c1d3e-5b0a-4a52-9d2b-0c3a6a1c9a10

{ "customerName": "Juan dela Cruz", "driverName": "Pedro Reyes", "fromBranchId": 1,
  "destination": "Brgy. San Isidro, Tarlac", "paymentMethod": "GCASH",
  "lines": [ { "packageId": 1, "quantity": 1 } ] }
```

| Document | Holds |
|---|---|
| [integration-guide.md](docs/api/integration-guide.md) | Building a client; **start here** |
| [README.md](docs/api/README.md) | Conventions, paging, roles, session and CORS |
| [rules.md](docs/api/rules.md) | Business rules behind the endpoints |
| [errors.md](docs/api/errors.md) | Stable error codes |
| [openapi.json](docs/api/openapi.json) | Generated contract; the running app serves it at `/v3/api-docs` (token required; off in `prod`) |

`OpenApiSnapshotTests` fails when the code and `openapi.json` differ. After an intended API change run `./mvnw test "-Dtest=OpenApiSnapshotTests" "-Dopenapi.update=true"` and commit the regenerated file.

## Docker Infrastructure

### Container topology

```mermaid
flowchart LR
    host["Host port APP_PORT (default 8080)"]
    subgraph network["Private Compose network"]
        app["app<br/>Spring Boot: UI at /, API at /api"]
        db[("postgres<br/>PostgreSQL 17<br/>no published host port")]
        app -->|JDBC| db
    end
    volume[("pgdata volume")]
    host --> app
    db -->|persists data| volume
```

Production runs two containers, `app` and `postgres`, on one private Compose network. The `app` image is the whole application: Spring Boot serves the built React UI at `/` and the API at `/api` from one origin, so there is no separate frontend container and no CORS. There is no reverse proxy in this repository; the app publishes plain HTTP, so terminate TLS in front of it ([security](docs/security.md#4-controls)).

### File inventory

| File | Purpose |
|---|---|
| `Dockerfile` | Multi-stage build of the application image |
| `compose.yaml` | Development: PostgreSQL only, password from `.env` (the app runs from your IDE or `mvnw`) |
| `compose.prod.yaml` | Production: app + PostgreSQL, settings from `.env` |
| `compose.demo.yaml` | Demo: the app image in demo mode + an in-memory PostgreSQL; no `.env`, works offline once built |
| `.env.example` | Template for `.env` (development and production settings) |
| `.dockerignore` | Keeps the build context small |
| `scripts/backup.sh`, `scripts/restore.sh` | Backup and restore (bash; on Windows use Git Bash or WSL) |

### The application image (Dockerfile)

- **UI stage** (`node:24-alpine`): `npm ci` from the lockfile and `npm run build` (type check + Vite build) produce `frontend/dist`.
- **Build stage** (`eclipse-temurin:25-jdk`): copies the UI build into `src/main/resources/static`, so the jar serves it; copies `mvnw` and `pom.xml` first so the dependency layer is cached, builds the jar with tests skipped (CI runs them), and extracts a **layered jar**.
- **Runtime stage** (`eclipse-temurin:25-jre-alpine`): runs as a non-root `app` user, copies layers from least to most frequently changed, sets `SPRING_PROFILES_ACTIVE=prod`.
- `HEALTHCHECK` calls `/actuator/health`; `exec java` makes the JVM PID 1 so it receives SIGTERM and shuts down gracefully.

### Local stack (compose.yaml)

`compose.yaml` runs only `postgres:17` (port `5432` on localhost only, or `POSTGRES_PORT` from `.env` if that is taken; volume `pgdata`). `POSTGRES_PASSWORD` comes from `.env` and is required; the database and user default to `poultry`. Spring Boot's docker-compose support starts it with the app and reads the credentials from the container.

PostgreSQL keeps the password the volume was created with. A `pgdata` volume from before `.env` was used still has the password `poultry`: either set `POSTGRES_PASSWORD=poultry` in the development `.env`, or start over with `docker compose down -v` (deletes the development data).

### Demo stack (compose.demo.yaml)

Everything in Docker, nothing else installed but Docker: the app image runs with the `demo` profile next to a PostgreSQL that keeps its data in memory (`tmpfs`), so every start is a freshly seeded demo and `down` leaves nothing behind. A random signing key is generated inside the container at each start, so the file holds no secret, and the app port is bound to `127.0.0.1` because the demo passwords are public. See [Run with Docker](#run-with-docker-offline).

### Production stack (compose.prod.yaml)

Production is the single, self-contained [compose.prod.yaml](compose.prod.yaml). It requires every secret from `.env`, restarts containers `unless-stopped`, starts the app only after PostgreSQL is healthy, and allows 40 s for graceful shutdown.

```powershell
Copy-Item .env.example .env      # then edit every placeholder
docker compose -f compose.prod.yaml --env-file .env up -d --build
```

### Operations scripts

| Script | Does |
|---|---|
| `scripts/backup.sh` | `pg_dump` (custom format) to `ausan-YYYYMMDD-HHMMSS.dump`, writes to a `.partial` file first, prunes to the newest `BACKUP_KEEP` (default 14) |
| `scripts/restore.sh` | Restores a dump into the compose database |

Scheduling examples (cron, Windows Task Scheduler) and a restore drill are in [docs/operations.md](docs/operations.md).

### Networking, ports, volumes, and health

- **Ports:** the app is published on `${APP_PORT:-8080}`; PostgreSQL is **not** published in production (only the app can reach it). Development publishes `${POSTGRES_PORT:-5432}` on `127.0.0.1` only.
- **Volumes:** `pgdata` (named `ausan_pgdata` in production) holds the database and survives rebuilds.
- **Health:** PostgreSQL uses `pg_isready`; the app uses `/actuator/health`. In production only `/actuator/health` and `info` are exposed.

### Image pinning and updates

Base images are pinned to a tag and a digest (`postgres:17@sha256:…`, `eclipse-temurin:25-*@sha256:…`), so a rebuild starts from exactly the image CI scanned; the runtime stage then runs `apk upgrade`, because Alpine ships security fixes before the base image is rebuilt with them. GitHub Actions are pinned to full commit SHAs (the tag in a trailing comment), and the Maven wrapper checks the Maven download against `distributionSha256Sum`. When upgrading Maven, update both `distributionUrl` and the checksum: Maven Central publishes only a SHA-512, so download the zip, check it against that SHA-512, then take its SHA-256; a wrapper update whose checksum does not match fails the build. Dependabot opens weekly update pull requests for Maven, GitHub Actions and Docker, and each runs the full CI.

### Docker safety rules

- Never commit `.env` or a copy of it; keep production passwords long and random.
- Do not publish the PostgreSQL port in production.
- Do not run `docker compose down -v` (or delete `ausan_pgdata`) unless you mean to destroy the data; take a backup first.
- Production Compose ignores forwarded headers. If adding a proxy, verify its trusted address chain and header behavior before enabling forwarded-header support.
- Remove the `APP_BOOTSTRAP_OWNER_*` values after the first start.

## CI/CD Pipeline Architecture

### Pipeline Flow

```mermaid
flowchart LR
    event["Pull request or push to main"]
    unit["unit-test<br/>Unit and architecture tests, Javadoc"]
    integration["integration-test<br/>PostgreSQL tests, combined coverage gate"]
    scan["security-scan<br/>Trivy on production Maven dependencies"]
    results["Coverage summary and artifacts"]
    publish["publish-image (main only)<br/>Image pushed to GHCR, tagged main and commit SHA"]
    host["Deploy host (Docker Desktop)<br/>scripts/deploy.ps1 pulls, backs up, deploys, rolls back"]
    event --> unit
    event --> scan
    unit -->|unit coverage artifact| integration
    integration --> results
    integration -->|all gates pass| publish
    scan -->|all gates pass| publish
    publish -.->|scheduled pull| host
```

Continuous **integration** and **delivery**: every gate must pass before an image is published. The deploy host pulls the image on a schedule, so no GitHub runner or deploy credential needs access to the machine. See [docs/operations.md](docs/operations.md#2-upgrade).

### Workflow Breakdown

[.github/workflows/ci.yml](.github/workflows/ci.yml):

| Job | What it does |
|---|---|
| `unit-test` | Java 25 (Temurin) with Maven cache; untagged unit and ArchUnit tests, then Javadoc lint; uploads unit JaCoCo data for the coverage gate and Surefire reports on failure |
| `integration-test` | Waits for `unit-test`, runs only `@Tag("integration")` PostgreSQL tests, merges both jobs' JaCoCo data, enforces the existing coverage floors, publishes the coverage table and report |
| `security-scan` | Runs independently; Trivy scans Maven compile/runtime dependencies, including transitives, and fails on HIGH or CRITICAL known vulnerabilities |
| `publish-image` | Only on push to `main`, after the three jobs above pass; builds the `Dockerfile` and pushes `ghcr.io/kyledelfin2006/ausan-poultry-system` with tags `main` and the full commit SHA. The only job with `packages: write` |

Triggers: every pull request and every push to `main`; a newer push to the same pull request cancels the older run, and runs on `main` are never cancelled. The gates (tests, JaCoCo floors of 85 % line and 75 % branch, ArchUnit rules, Javadoc lint, enforcer, migrations, OpenAPI snapshot, Trivy scan) are listed in [docs/testing.md](docs/testing.md#1-gates).

## Deployment

| Environment | How it runs |
|---|---|
| Development | `./mvnw spring-boot:run` with the `compose.yaml` PostgreSQL |
| Production | `compose.prod.yaml` on a host you control, settings from `.env` |

The first deployment is manual: clone, create `.env` from `.env.example`, run `docker compose -f compose.prod.yaml --env-file .env up -d --build`. Flyway applies pending migrations on start. After that, a Windows scheduled task runs `scripts/deploy.ps1` every few minutes. It pulls the image CI published, backs up the database, starts the new app, and rolls back if the healthcheck fails. Migrations are forward-only, so rolling back across one means restoring the backup. Setup of the task, the backup and restore steps, and troubleshooting: [docs/operations.md](docs/operations.md).

## Testing

```powershell
./mvnw verify                                  # everything: tests, coverage check, report (Docker must be running)
./mvnw javadoc:javadoc                         # Javadoc lint
./mvnw -Dtest=DeliveryServiceUnitTests test    # one class (pure unit tests need no Docker)
./mvnw clean test -DexcludedGroups=integration  # CI's unit/architecture selection (no Docker)
./mvnw test -Dgroups=integration                 # CI's PostgreSQL selection (Docker required)
```

The suite has pure unit tests, integration tests against real PostgreSQL 17 (Testcontainers), concurrency tests, a security matrix, ArchUnit rules and the OpenAPI snapshot. Coverage report: `target/site/jacoco/index.html`. Guide and conventions: [docs/testing.md](docs/testing.md).

## Documentation

Repo map:

```
AGENTS.md, CLAUDE.md             rules and architecture briefing for AI agents and new contributors
assets/                          logo, small icon, README GIF
docs/product.md                  what it does, roles, user flow, glossary
docs/architecture/               overview, data model, ledgers and concurrency, key flows, decisions
docs/api/                        integration guide, conventions, rules, errors, openapi.json
docs/design/                     UI design, components and states, plan, and the to-do plan for remaining phases
frontend/                        React UI (served by the Spring Boot app in the Docker image)
docs/security.md                 threat model, controls, observability
docs/operations.md               deploy, backup, restore, troubleshooting
docs/testing.md                  quality gates, test conventions
scripts/                         backup, restore, deploy, offline demo run
src/main/java/kyle/poultry/      application modules
src/test/java/kyle/poultry/      tests
```

## Contributing

1. Read [AGENTS.md](AGENTS.md) for the architecture rules and invariants. Branch from `main` and open a pull request; CI must pass.
2. Run `./mvnw verify` locally (Docker running) before pushing.
3. Follow the [pull request template](.github/pull_request_template.md): tests for new behaviour, API changes reflected in `docs/api/` and the OpenAPI snapshot, decisions recorded in `docs/architecture/decisions.md`, modules talking only through `*Api` interfaces.
4. Flyway migrations: in development or demo, fold a small change into the existing file and recreate your database; add a new file for a big change. Once a database in production holds real data, never edit an applied migration. Full rule: [data model](docs/architecture/data-model.md#4-migration-rules).

Code documentation standard:

- Every class, interface, record and enum has Javadoc; every method and constructor does too (tests included), with `@param`, `@return` and `@throws` for non-trivial ones.
- Method bodies carry short `//` comments explaining **why**, and comments are updated in the same change as the code.

## Project Status

| Area | State |
|---|---|
| Foundation, identity (JWT), catalog | built, tested |
| Stock ledger and weighted average cost | built, tested |
| Finance ledger | built, tested |
| Packages and deliveries (create, done, cancel, refund, idempotency) | built, tested |
| Reports, dashboard, series, CSV exports | built, tested |
| User administration, login throttling, logout, audit trail, metrics | built, tested |
| Quality gates, production packaging, backups, CI | built |
| Image publish to GHCR on `main` (`publish-image`) | built, first run pending |
| Pull-based deploy with backup and rollback (`scripts/deploy.ps1`) | built, not yet run end to end |
| API contract (OpenAPI, stable error codes, frontend docs) | built |
| Frontend screens: dashboard, deliveries, stock, finance, reports, catalog, users, audit trail ([UI plan](docs/design/ui-implementation-plan.md), phases 1-6) | built, tested; release pass (phase 7) to do |
| One application image serving UI and API; Docker demo stack (`compose.demo.yaml`) | built, tested |

## License

No license file is included in this repository, so all rights are reserved by the author. Contact the repository owner for permission to use or redistribute the code.
