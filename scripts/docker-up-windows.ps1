#Requires -Version 5.1
# ModelBridge AI - Docker Desktop up/down (Windows)

param(
  [switch]$Down,
  [switch]$Rebuild,
  [switch]$Logs
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
if (-not (Test-Path (Join-Path $Root "docker"))) {
  $Root = (Get-Location).Path
}

$ComposeFile = Join-Path $Root "docker\docker-compose.yml"
$DbDir = Join-Path $Root "database"
$DockerEnvExample = Join-Path $Root "docker\.env.example"
$DockerEnv = Join-Path $Root "docker\.env"

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  throw "docker not found. Install Docker Desktop for Windows and start it."
}

try {
  docker info 1>$null 2>$null
  if ($LASTEXITCODE -ne 0) { throw "docker info failed" }
} catch {
  throw "Docker engine not ready. Start Docker Desktop and wait until it is running."
}

if (-not (Test-Path $DbDir)) {
  New-Item -ItemType Directory -Path $DbDir | Out-Null
  Write-Host "[OK] Created database folder (SQLite volume)" -ForegroundColor Yellow
}

if (-not (Test-Path $DockerEnv) -and (Test-Path $DockerEnvExample)) {
  Copy-Item $DockerEnvExample $DockerEnv
  Write-Host "[OK] Copied docker\.env.example -> docker\.env" -ForegroundColor Yellow
}

Set-Location (Join-Path $Root "docker")

if ($Down) {
  docker compose -f $ComposeFile down
  if ($LASTEXITCODE -ne 0) { throw "docker compose down failed" }
  Write-Host "[OK] Containers stopped" -ForegroundColor Green
  exit 0
}

if ($Logs) {
  docker compose -f $ComposeFile logs -f --tail=200
  exit 0
}

$composeArgs = @("-f", $ComposeFile, "up", "-d", "--build")
Write-Host "CWD: $(Get-Location)" -ForegroundColor DarkGray
Write-Host "docker compose $($composeArgs -join ' ')" -ForegroundColor Cyan
docker compose @composeArgs
if ($LASTEXITCODE -ne 0) {
  throw "docker compose failed. Check Docker Desktop and ports 3000/8080."
}

Write-Host ""
Write-Host "[OK] Deployed (Windows Docker Desktop)" -ForegroundColor Green
Write-Host "Frontend: http://localhost:8080"
Write-Host "Backend : http://localhost:3000"
Write-Host "Swagger : http://localhost:3000/docs"
Write-Host "Health  : http://localhost:3000/health"
Write-Host ""
Write-Host "Admin: admin / admin123456"
Write-Host "Demo : demo / demo123456"
Write-Host "Logs : .\scripts\docker-up-windows.ps1 -Logs"
Write-Host "Stop : .\scripts\docker-up-windows.ps1 -Down"