# Operations guide

Production runs as two containers (app and PostgreSQL 17) from `compose.prod.yaml`. Commands are PowerShell; bash equivalents differ only in the variable syntax.

> **Financial records are append-only.** Stock movements and ledger entries are never edited or deleted, not in the API and not by hand in the database. A mistake is corrected by a reversal or an opposite entry (cancel a delivery, record an adjustment), never by deleting. Treat backups as the only way to go back in time.

## 1. First deployment

Prerequisites: Docker with Compose v2 on the host (Docker Desktop on Windows/macOS, Docker Engine on Linux), Git, ports 8080 (or `APP_PORT`) open to the people or proxy that need the API.

```powershell
git clone https://github.com/kyledelfin2006/ausan-poultry-system.git; cd ausan-poultry-system
Copy-Item .env.example .env
```

Edit `.env` and replace every placeholder. In passwords and secrets use only letters, digits and `_ - + / =`, without quotes: Compose replaces `$NAME` inside a value, so the app would get a different password from the one you typed. Generate a safe password with `openssl rand -hex 24`, or in PowerShell 7 `[Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(24))`.

- `POSTGRES_PASSWORD` and `SPRING_DATASOURCE_PASSWORD`: the same long random value.
- `APP_SECURITY_JWT_SECRET`: at least 32 bytes with 16 or more distinct byte values. Generate: `openssl rand -base64 48`, or in PowerShell `[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(48))`.
- `APP_BOOTSTRAP_OWNER_USERNAME` / `APP_BOOTSTRAP_OWNER_PASSWORD`: the first owner account. The owner must replace this password before using other API routes.

Start:

```powershell
docker compose -f compose.prod.yaml --env-file .env up -d --build
docker compose -f compose.prod.yaml --env-file .env ps       # wait for app to be "healthy"
curl.exe http://localhost:8080/actuator/health
```

Flyway creates the schema and seeds the products, the two branches (Aklan Branch and Antique Branch) and the three packages on first start.

### Remove the bootstrap variables

The owner is created only when the user table is empty, but do not leave the password lying around. After logging in and changing the bootstrap password:

1. Delete `APP_BOOTSTRAP_OWNER_USERNAME` and `APP_BOOTSTRAP_OWNER_PASSWORD` from `.env`.
2. Recreate the app: `docker compose -f compose.prod.yaml --env-file .env up -d app`.
3. Log in as the owner and create the assistant's account (Users screen, or `POST /api/users`); the assistant replaces that password at the first sign-in. The branches are already named; rename or add one with `PATCH` or `POST /api/branches` if that ever changes.

### Exposing it

The API speaks plain HTTP. Put a reverse proxy with TLS (Caddy, nginx, Cloudflare Tunnel, a cloud load balancer) in front before it is reachable from the internet; tokens and passwords must not travel in clear text. The database port is intentionally not published.

## 2. Upgrade

Once the scheduled task in section 2a is set up, upgrades happen by themselves: merging to `main` publishes an image and the task deploys it. The manual upgrade below is the fallback, for example when the task is disabled or you need to deploy a specific local build.

```powershell
./scripts/backup.sh                        # always back up first
git pull
docker compose -f compose.prod.yaml --env-file .env up -d --build
docker compose -f compose.prod.yaml --env-file .env logs -f app    # watch Flyway apply migrations
```

## 2a. Automatic deploy from the published image

The pipeline is pull-based. CI publishes `ghcr.io/kyledelfin2006/ausan-poultry-system:main` on every push to `main` after all gates pass. A Windows scheduled task on this PC runs [scripts/deploy.ps1](../scripts/deploy.ps1). GitHub never connects to this machine, so no runner or deploy secret lives in GitHub. Every published image carries a signed build-provenance attestation; to check that an image really came from this repository's CI, run `gh attestation verify oci://ghcr.io/kyledelfin2006/ausan-poultry-system:main --repo kyledelfin2006/ausan-poultry-system` (needs the GitHub CLI, signed in).

Each run:

1. Pulls the image tag. If the running container already uses it, the run ends.
2. Skips an image that failed a previous deploy, so a broken build is not retried every few minutes. The next commit on `main` is a new image and is deployed.
3. Takes a database backup with `scripts/backup.sh` through Git Bash. If the backup fails, nothing is changed.
4. Tags the running image as `:rollback`, starts the new app, and waits for the healthcheck to report `healthy` (up to 180 s).
5. If the new app is not healthy, restores the previous image and records the failed one in `logs/failed-image.txt`. Every step is written to `logs/deploy.log`.

**Migrations are forward-only.** A rollback restores the old image. If the failed release already applied a migration, the old code may not start against the new schema; then restore the backup from step 3 (section 5). Check `logs/deploy.log` after any rollback.

### One-time setup

1. **Docker Desktop** starts when you sign in, and the containers have `restart: unless-stopped`.
2. **The image is readable.** Find the package at GitHub → your profile → Packages → `ausan-poultry-system`. If it is private, create a classic personal access token with only `read:packages`, then run `docker login ghcr.io -u kyledelfin2006` and paste the token when asked. Docker stores it in the Windows credential store; never put it in `.env` or the repository.
3. **Production runs from the image.** Your first deploy from the image replaces the locally built container. Run it once by hand so the data volume and `.env` are checked first:

   ```powershell
   pwsh -NoProfile -File scripts/deploy.ps1
   ```

4. **Register the task**, to run every 5 minutes as your user, with one run at a time:

   ```powershell
   $repo = 'C:\Users\User\IdeaProjects\poultry-management-system'
   $action = New-ScheduledTaskAction -Execute 'pwsh.exe' -Argument "-NoProfile -WindowStyle Hidden -File `"$repo\scripts\deploy.ps1`"" -WorkingDirectory $repo
   $trigger = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 5)
   $settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 30)
   Register-ScheduledTask -TaskName 'Ausan deploy' -Action $action -Trigger $trigger -Settings $settings -Description 'Pull and deploy the latest Ausan image' -RunLevel Limited
   ```

   Pause it with `Disable-ScheduledTask -TaskName 'Ausan deploy'`, resume with `Enable-ScheduledTask -TaskName 'Ausan deploy'`.

5. **Check the log** after the first scheduled run: `Get-Content .\logs\deploy.log -Tail 20`.

### Limits to know

- Deploys happen within about 5 minutes of a merge, and only while this PC is on, awake and signed in with Docker Desktop running. A run while Docker is down logs `Docker is not running` and retries on the next tick.
- Nothing here exposes the API to the internet. Section 1 "Exposing it" still applies.
- The script does not run migrations separately; Flyway runs inside the new app on start, as before.

Flyway runs pending migrations when the new app starts. Postgres data lives in the `ausan_pgdata` volume and survives rebuilds. The app stops gracefully (up to 30 s) so in-flight requests finish.

## 3. Rollback

Migrations only move forward, so a rollback depends on whether the new version applied a migration:

- **No new migration in the release:** `git checkout <previous-tag-or-commit>` and run the same `up -d --build`.
- **The release added a migration:** the old code may not run against the new schema. Restore the pre-upgrade backup into an empty database (section 5), then deploy the old version. Anything entered after the backup is lost, so decide quickly and tell the staff.

## 4. Backups

The scripts in `scripts/` are bash. On Windows run them from Git Bash or WSL (Docker Desktop must be running). Dumps are `pg_dump` custom format (`.dump`), named `ausan-YYYYMMDD-HHMMSS.dump`.

```bash
./scripts/backup.sh                                     # to ./backups, keep 14
BACKUP_DIR=/srv/ausan-backups BACKUP_KEEP=30 ./scripts/backup.sh
```

They read `POSTGRES_USER` and `POSTGRES_DB` from `.env` (or the environment) and need the postgres container running. Retention deletes the oldest dumps beyond the limit. A failed dump never replaces a good one.

### Schedule

Daily is the minimum for a business that records money; copy the dump **off the machine** too (another disk, cloud storage), otherwise a dead disk takes the backups with it.

Linux cron (`crontab -e`):
```
0 2 * * * cd /srv/ausan-poultry-system && BACKUP_DIR=/srv/ausan-backups ./scripts/backup.sh >> /var/log/ausan-backup.log 2>&1
```

Windows Task Scheduler (run as the user that runs Docker Desktop):
```powershell
schtasks /Create /TN "Ausan backup" /SC DAILY /ST 02:00 /TR "bash -lc 'cd /c/ausan-poultry-system && BACKUP_DIR=/d/ausan-backups ./scripts/backup.sh'"
```

## 5. Restore (and the restore drill)

`scripts/restore.sh <dump>` loads a dump into an **empty** database after you type `RESTORE` to confirm (`--yes` skips the prompt). It stops at the first error.

**Drill (do it once now, then every few months):** restore into a scratch database and look at it, without touching production.

```bash
docker compose -f compose.prod.yaml --env-file .env exec -T postgres psql -U poultry -d postgres -c "create database drill"
# copy .env to .env.drill (git-ignored; it holds the real secrets, so delete it afterwards), set POSTGRES_DB=drill in it, then:
COMPOSE_ENV=.env.drill ./scripts/restore.sh ./backups/ausan-20261120-020000.dump
docker compose -f compose.prod.yaml --env-file .env exec -T postgres psql -U poultry -d drill -c "select count(*) from financial_entry"
docker compose -f compose.prod.yaml --env-file .env exec -T postgres psql -U poultry -d postgres -c "drop database drill"
```

**Real disaster recovery** (the live database is damaged or the release must be undone):

```bash
docker compose -f compose.prod.yaml --env-file .env stop app
# replace the database with an empty one:
docker compose -f compose.prod.yaml --env-file .env exec -T postgres psql -U poultry -d postgres -c "drop database poultry" -c "create database poultry"
./scripts/restore.sh ./backups/<chosen>.dump
docker compose -f compose.prod.yaml --env-file .env start app
```

On a brand-new host: configure `.env`, run `docker compose ... up -d postgres`, then restore, then `up -d --build`.

## 6. Rotating `APP_SECURITY_JWT_SECRET`

Generate a new value, update `.env`, and recreate the app (`docker compose -f compose.prod.yaml --env-file .env up -d app`). **Every issued token becomes invalid, so everyone is logged out** and must sign in again (tokens last 8 hours anyway). Do it after a suspected leak, or when someone with access leaves. Passwords are unaffected. Rotate `POSTGRES_PASSWORD` separately: change it inside Postgres (`ALTER USER`) and in both `.env` variables, then recreate both containers.

## 7. Docker Desktop as the host

Workable for a small shop, with caveats:

- Docker Desktop must be running and the user logged in after every reboot. Enable **Start Docker Desktop when you sign in** and let the containers restart (`restart: unless-stopped` is already set). Disable sleep on the machine.
- Windows updates and reboots stop the stack; check `docker compose ps` afterwards.
- The data volume lives inside Docker Desktop's VM disk. Do not rely on it alone: schedule the backup task and copy dumps to another drive or cloud storage.
- Keep the host patched and do not forward port 8080 on the router; use a TLS tunnel or reverse proxy instead.

## 7a. Demo mode (never on a production database)

For demos, training and UI work, `docker compose -f compose.demo.yaml up` runs the whole application image in demo mode next to an in-memory PostgreSQL (build it once online with `docker compose -f compose.demo.yaml build`; it then runs offline). Without Docker for the app, `./scripts/run-demo.ps1` starts a throw-away database, the backend in demo mode and the frontend; after `./scripts/run-demo.ps1 -Prepare` once online it runs fully offline (README, *Run offline*). By hand, start the app with the `demo` profile against an **empty, throw-away** database:

```powershell
$env:SPRING_PROFILES_ACTIVE = "demo"
./mvnw spring-boot:run
```

On first start it creates `owner` / `demo-owner-pass` and `assistant` / `demo-assistant-pass` (no bootstrap variables needed), a large stock at both branches, three light deliveries (two done, one on the road) and a low-stock product. Nothing is cancelled or returned, so the dashboard starts without negative sales. The sign-in page lists the two accounts. The owner can restore this state at any time with **Settings > Demo data > Reset data to default**, or empty the system with **Clear all data** (keeps the demo accounts and catalog). Both drop and rebuild the whole schema and sign everyone out.

The app refuses to start with `demo` and `prod` together. Do not point demo mode at a database you want to keep, including the dev `compose.yaml` volume if it holds data: a reset deletes everything in it. To start the dev volume over instead, run `docker compose down -v`.

## 8. Troubleshooting

| Symptom | Check |
|---|---|
| `set APP_SECURITY_JWT_SECRET in .env` on `up` | A required variable is missing; compose refuses to start without it. |
| `set POSTGRES_PASSWORD in .env` when starting in development | `compose.yaml` needs a `.env` file: copy `.env.example` and set the values (README, *Installation*). |
| App restarts repeatedly | `docker compose ... logs app`. Common: secret shorter than 32 bytes, wrong DB password, failed migration. |
| `unhealthy` | The healthcheck calls `/actuator/health` inside the container; look for startup errors in the logs (start period is 60 s). |
| 401 for everyone after a restart | The JWT secret changed. Log in again. |
| 401 right after a user changed their password, or after logout | Expected: both end that user's sessions on every device. Log in again. |
| Browser console says "blocked by CORS policy" | The frontend's exact origin is not in `APP_CORS_ALLOWED_ORIGINS` (scheme, host and port must match; no trailing slash). Fix `.env`, recreate the app container. See [security.md](security.md#4-controls). |
| Need to trace one failed action | Take the `X-Request-Id` from the response (or the frontend) and search the logs for it; logs are JSON in production. See [security.md](security.md#5-observability). |
