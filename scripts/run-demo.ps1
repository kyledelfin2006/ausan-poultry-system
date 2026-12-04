#Requires -Version 7.0
<#
.SYNOPSIS
    Runs Ausan locally in demo mode with no internet connection: a throw-away PostgreSQL container, the backend
    with the demo profile, and the Vite frontend.

.DESCRIPTION
    Run once with -Prepare while online; after that the script needs no network at all:
      -Prepare  Pulls postgres:17, downloads every Maven dependency and plugin (a full package build, tests
                skipped) and installs the frontend packages from the lockfile. Online, once.
      (default) Starts the database container (never pulls), the backend with Maven offline (-o) in its own window,
                and the frontend dev server in another window, waits until the API answers, then opens the browser.
      -Stop     Stops the two windows' processes and the database container. The container is created with --rm,
                so stopping it deletes the demo data; the next run seeds it again.

    The database is a separate container (ausan-demo-db) on its own port, so the dev compose.yaml volume and any
    other PostgreSQL are never touched. Demo mode seeds the public demo accounts (README, Demo Accounts).

.PARAMETER Prepare
    Download everything needed to run offline later. Needs internet.

.PARAMETER Stop
    Stop a demo started by this script.

.PARAMETER ApiPort
    Port for the backend. Vite proxies /api to it.

.PARAMETER WebPort
    Port for the frontend dev server; open http://localhost:<WebPort>.

.PARAMETER DbPort
    Host port for the throw-away PostgreSQL container (bound to 127.0.0.1 only).

.PARAMETER NoBrowser
    Do not open the browser when the stack is ready.

.EXAMPLE
    ./scripts/run-demo.ps1 -Prepare     # once, online
    ./scripts/run-demo.ps1              # any time, offline
    ./scripts/run-demo.ps1 -Stop
#>
[CmdletBinding()]
param(
    [switch]$Prepare,
    [switch]$Stop,
    [int]$ApiPort = 8080,
    [int]$WebPort = 5173,
    [int]$DbPort = 55432,
    [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$Repo = Split-Path -Parent $PSScriptRoot
$Container = 'ausan-demo-db'
$Image = 'postgres:17'
# Outside the repository, so a Maven clean or git never sees it.
$PidFile = Join-Path ([IO.Path]::GetTempPath()) 'ausan-run-demo.pids'

function Write-Step([string]$Message) { Write-Host "==> $Message" -ForegroundColor Cyan }

# Stops a process and everything it started (pwsh -> mvnw -> java, pwsh -> npm -> node).
function Stop-ProcessTree([int]$Id) {
    Get-CimInstance Win32_Process -Filter "ParentProcessId = $Id" -ErrorAction SilentlyContinue |
        ForEach-Object { Stop-ProcessTree $_.ProcessId }
    Stop-Process -Id $Id -Force -ErrorAction SilentlyContinue
}

function Test-PortInUse([int]$Port) {
    return [bool](Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
}

if ($Stop) {
    if (Test-Path $PidFile) {
        Get-Content $PidFile | ForEach-Object { Stop-ProcessTree ([int]$_) }
        Remove-Item $PidFile
        Write-Step 'Stopped the backend and frontend windows.'
    }
    docker stop $Container 2>$null | Out-Null
    Write-Step "Stopped $Container (its data is deleted; the next run seeds again)."
    return
}

if ($Prepare) {
    Write-Step "Pulling $Image"
    docker pull $Image
    Write-Step 'Downloading Maven dependencies and plugins (package build, tests skipped)'
    Push-Location $Repo
    try { ./mvnw -B -ntp -DskipTests package } finally { Pop-Location }
    Write-Step 'Installing frontend packages from the lockfile'
    Push-Location (Join-Path $Repo 'frontend')
    try { npm ci } finally { Pop-Location }
    Write-Step 'Ready. From now on ./scripts/run-demo.ps1 runs without internet.'
    return
}

# --- Offline run: check that everything is already on this machine before starting anything. ---
docker image inspect $Image *> $null
if ($LASTEXITCODE -ne 0) { throw "$Image is not on this machine. Run ./scripts/run-demo.ps1 -Prepare once while online." }
if (-not (Test-Path (Join-Path $Repo 'frontend/node_modules'))) {
    throw 'frontend/node_modules is missing. Run ./scripts/run-demo.ps1 -Prepare once while online.'
}
foreach ($port in $ApiPort, $WebPort) {
    if (Test-PortInUse $port) { throw "Port $port is already in use. Pick another with -ApiPort or -WebPort." }
}

$running = docker ps --filter "name=^$Container$" --format '{{.Names}}'
if ($running) {
    Write-Step "Reusing the running $Container"
} else {
    if (Test-PortInUse $DbPort) { throw "Port $DbPort is already in use. Pick another with -DbPort." }
    Write-Step "Starting $Container on 127.0.0.1:$DbPort (never pulls)"
    docker run --rm -d --pull never --name $Container `
        -e POSTGRES_DB=poultry -e POSTGRES_USER=poultry -e POSTGRES_PASSWORD=poultry `
        -p "127.0.0.1:${DbPort}:5432" $Image | Out-Null
}

# A fresh signing key per run, never written to disk; restarting signs everyone out, which is fine for a demo.
$env:APP_SECURITY_JWT_SECRET = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(48))
$env:SPRING_PROFILES_ACTIVE = 'demo'
$env:API_URL = "http://localhost:$ApiPort"
$backendArgs = "--server.port=$ApiPort --spring.docker.compose.enabled=false " +
    "--spring.datasource.url=jdbc:postgresql://127.0.0.1:$DbPort/poultry " +
    '--spring.datasource.username=poultry --spring.datasource.password=poultry'

# Start-Process joins -ArgumentList with bare spaces, which splits quoted arguments; an encoded command keeps the
# window's command line intact.
function Start-Window([string]$Title, [string]$Directory, [string]$Command) {
    $script = "`$host.UI.RawUI.WindowTitle = '$Title'; $Command"
    $encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($script))
    return Start-Process pwsh -WorkingDirectory $Directory -PassThru -ArgumentList '-NoExit', '-EncodedCommand', $encoded
}

Write-Step "Starting the backend (Maven offline) on :$ApiPort in a new window"
$backend = Start-Window 'Ausan backend (demo, offline)' $Repo "./mvnw -o spring-boot:run '-Dspring-boot.run.arguments=$backendArgs'"

Write-Step "Starting the frontend on :$WebPort in a new window"
$frontend = Start-Window 'Ausan frontend' (Join-Path $Repo 'frontend') "npm run dev -- --port $WebPort --strictPort"

@($backend.Id, $frontend.Id) | Set-Content $PidFile

# The backend seeds the demo data before it reports ready; wait for the public demo status.
Write-Step 'Waiting for the API (first start takes about 30 seconds)'
$deadline = (Get-Date).AddMinutes(3)
do {
    Start-Sleep -Seconds 2
    try { $status = Invoke-RestMethod "http://localhost:$ApiPort/api/demo" -TimeoutSec 2 } catch { $status = $null }
} until ($status -or (Get-Date) -gt $deadline)
if (-not $status) { throw 'The backend did not answer within 3 minutes; check the "Ausan backend" window.' }

$url = "http://localhost:$WebPort"
Write-Host ''
Write-Host "Ausan demo is running at $url" -ForegroundColor Green
$status.accounts | ForEach-Object { Write-Host ("  {0,-10} {1} / {2}" -f $_.role, $_.username, $_.password) }
Write-Host 'Stop it with ./scripts/run-demo.ps1 -Stop'
if (-not $NoBrowser) { Start-Process $url }
