#Requires -Version 7.0
<#
.SYNOPSIS
    Pull-based deploy for the Docker Desktop host: pulls the latest image published by CI and
    replaces the running app, backing up the database first and rolling back if the new app is not healthy.

.DESCRIPTION
    Run every few minutes by a Windows scheduled task (see docs/operations.md, section 2a). Each run:
      1. Pulls the app image tag (APP_IMAGE, default ghcr.io/kyledelfin2006/ausan-poultry-system:main).
      2. Does nothing if the running container already uses that image, or if this image already failed.
      3. Takes a database backup with scripts/backup.sh through Git Bash. No backup, no deploy.
      4. Remembers the running image as the rollback target, starts the new image, and waits for Docker's healthcheck.
      5. If the new app is not healthy, restores the old image and records the new one as failed, so the
         task does not retry it every few minutes. A new commit on main is a different image and is deployed.

    Migrations are forward-only. A rollback restores the old image; if the failed release already ran a
    migration, the old code may not start against the new schema. The backup from step 3 is the way back.

.PARAMETER Repo
    Path to the repository checkout that holds compose.prod.yaml and .env.

.PARAMETER HealthTimeoutSeconds
    How long to wait for the new app to report healthy before rolling back.
#>
[CmdletBinding()]
param(
    [string]$Repo = (Split-Path -Parent $PSScriptRoot),
    [int]$HealthTimeoutSeconds = 180
)

$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $Repo

$composeArgs = @('compose', '-f', 'compose.prod.yaml', '--env-file', '.env')
$logDir      = Join-Path $Repo 'logs'
$logFile     = Join-Path $logDir 'deploy.log'
$failedFile  = Join-Path $logDir 'failed-image.txt'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

function Write-Log([string]$Message) {
    $line = '{0} {1}' -f (Get-Date -Format 's'), $Message
    Add-Content -LiteralPath $logFile -Value $line
    Write-Host $line
}

# Runs docker compose with the production files and fails the script on a non-zero exit code.
function Invoke-Compose {
    & docker @composeArgs @args
    if ($LASTEXITCODE -ne 0) { throw "docker compose $($args -join ' ') failed with exit code $LASTEXITCODE" }
}

# Reads APP_IMAGE from .env, or the default image name when the variable is not set.
function Get-AppImage {
    $line = Select-String -LiteralPath (Join-Path $Repo '.env') -Pattern '^APP_IMAGE=' -ErrorAction SilentlyContinue |
        Select-Object -Last 1
    if ($line) { return ($line.Line -replace '^APP_IMAGE=', '').Trim() }
    return 'ghcr.io/kyledelfin2006/ausan-poultry-system:main'
}

# Converts C:\path into the /c/path form that Git Bash expects.
function ConvertTo-BashPath([string]$WindowsPath) {
    $drive = $WindowsPath.Substring(0, 1).ToLowerInvariant()
    return '/' + $drive + $WindowsPath.Substring(2).Replace('\', '/')
}

# Only one deploy may run at a time, even if the scheduler starts a second run.
$mutex = [System.Threading.Mutex]::new($false, 'Global\AusanPoultryDeploy')
if (-not $mutex.WaitOne(0)) {
    Write-Log 'Another deploy is still running; skipping this run.'
    exit 0
}

$changed = $false
$current = ''
$rollbackTag = ''
$image = ''
try {
    docker info *> $null
    if ($LASTEXITCODE -ne 0) { throw 'Docker is not running. Start Docker Desktop and run the task again.' }

    $image = Get-AppImage
    $imageRepo = $image -replace ':[^/:]+$', ''
    $rollbackTag = "$($imageRepo):rollback"

    # The image the running container uses now, which is what a rollback restores.
    # Interpolating into a string turns "no output" into '' (a bare [string] cast would leave $null and fail on .Trim()).
    $container = "$(& docker @composeArgs ps -q app)".Trim()
    if ($container) { $current = "$(& docker inspect --format '{{.Image}}' $container)".Trim() }

    Invoke-Compose pull app
    $latest = "$(& docker image inspect --format '{{.Id}}' $image)".Trim()

    if ($container -and $current -eq $latest) { exit 0 }

    if ((Test-Path -LiteralPath $failedFile) -and ((Get-Content -LiteralPath $failedFile -Raw).Trim() -eq $latest)) {
        Write-Log "Image $latest failed a previous deploy; waiting for a newer build."
        exit 0
    }

    Write-Log "New image $latest (running: $(if ($current) { $current } else { 'none' })). Starting deploy."

    # Backup first. backup.sh is bash, so it runs in Git Bash; it exits non-zero and deploy stops if the dump fails.
    $bash = Join-Path $env:ProgramFiles 'Git\bin\bash.exe'
    if (-not (Test-Path -LiteralPath $bash)) { throw "Git Bash not found at $bash; install Git for Windows." }
    & $bash -lc "cd '$(ConvertTo-BashPath $Repo)' && ./scripts/backup.sh"
    if ($LASTEXITCODE -ne 0) { throw "Backup failed with exit code $LASTEXITCODE; nothing was changed." }
    Write-Log 'Backup written.'

    # Keep the old image under a rollback tag before the tag "main" moves to the new one.
    if ($current) { & docker tag $current $rollbackTag }

    $changed = $true
    Invoke-Compose up -d --no-build app

    $newContainer = "$(& docker @composeArgs ps -q app)".Trim()
    $deadline = (Get-Date).AddSeconds($HealthTimeoutSeconds)
    $status = ''
    do {
        Start-Sleep -Seconds 5
        $status = "$(& docker inspect --format '{{.State.Health.Status}}' $newContainer)".Trim()
    } until ($status -eq 'healthy' -or $status -eq 'unhealthy' -or (Get-Date) -gt $deadline)

    if ($status -ne 'healthy') { throw "New app did not become healthy (status: $status)." }
    Write-Log "Deployed $latest; app is healthy."
    exit 0
}
catch {
    Write-Log "FAILED at line $($_.InvocationInfo.ScriptLineNumber): $($_.Exception.Message)"
    if ($changed -and $current) {
        Write-Log 'Rolling back to the previous image.'
        try {
            & docker tag $current $image
            Invoke-Compose up -d --no-build app
            Write-Log 'Rollback started. Check the app health and the logs before trusting it.'
        }
        catch {
            Write-Log "ROLLBACK FAILED: $($_.Exception.Message). Restore the latest backup by hand."
        }
        if ($latest) { Set-Content -LiteralPath $failedFile -Value $latest }
    }
    exit 1
}
finally {
    $mutex.ReleaseMutex()
    $mutex.Dispose()
}
