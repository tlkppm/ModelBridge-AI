#Requires -Version 5.1
# ModelBridge AI - Windows local init (deps + prisma + seed)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
if (-not (Test-Path (Join-Path $Root "backend"))) {
  $Root = (Get-Location).Path
}

Write-Host "=== ModelBridge AI Windows Init ===" -ForegroundColor Cyan
Write-Host "Root: $Root"

function Assert-Command([string]$Name) {
  if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
    throw "Command not found: $Name. Install Node.js 20+ and reopen terminal."
  }
}

Assert-Command node
Assert-Command npm

$nodeVer = (node -v).Trim()
Write-Host "Node.js: $nodeVer"
if ($nodeVer -match '^v(\d+)') {
  $major = [int]$Matches[1]
  if ($major -lt 20) {
    Write-Host "[WARN] Node.js 20+ recommended, current $nodeVer" -ForegroundColor DarkYellow
  }
}

$DbDir = Join-Path $Root "database"
if (-not (Test-Path $DbDir)) {
  New-Item -ItemType Directory -Path $DbDir | Out-Null
  Write-Host "[OK] Created database folder"
}

$BackendEnv = Join-Path $Root "backend\.env"
$BackendEnvExample = Join-Path $Root "backend\.env.example"
if (-not (Test-Path $BackendEnv)) {
  if (Test-Path $BackendEnvExample) {
    Copy-Item $BackendEnvExample $BackendEnv
    Write-Host "[OK] Copied backend\.env.example -> backend\.env"
  } else {
    $envText = @(
      "PORT=3000"
      "JWT_SECRET=modelbridge-change-me-in-production"
      "JWT_EXPIRES_IN=7d"
      "DATABASE_URL=file:../../database/database.sqlite"
      "CORS_ORIGIN=http://localhost:5173,http://127.0.0.1:5173"
      "ADMIN_USERNAME=admin"
      "ADMIN_EMAIL=admin@modelbridge.local"
      "ADMIN_PASSWORD=admin123456"
      "DEFAULT_BALANCE=10"
      "THROTTLE_TTL_MS=60000"
      "THROTTLE_LIMIT=120"
      "API_KEY_THROTTLE_LIMIT=60"
    ) -join "`r`n"
    [System.IO.File]::WriteAllText($BackendEnv, $envText, (New-Object System.Text.UTF8Encoding $true))
    Write-Host "[OK] Created backend\.env"
  }
} else {
  Write-Host "[SKIP] backend\.env already exists"
}

Write-Host ""
Write-Host "[1/4] Install backend deps..." -ForegroundColor Yellow
Push-Location (Join-Path $Root "backend")
try {
  npm install
  if ($LASTEXITCODE -ne 0) { throw "backend npm install failed" }

  Write-Host "[2/4] Prisma generate..." -ForegroundColor Yellow
  $prismaCmd = Join-Path (Get-Location) "node_modules\.bin\prisma.cmd"
  if (-not (Test-Path $prismaCmd)) { throw "Local prisma not found. npm install may have failed." }
  & $prismaCmd generate
  if ($LASTEXITCODE -ne 0) { throw "prisma generate failed" }

  Write-Host "[3/4] Prisma migrate deploy..." -ForegroundColor Yellow
  & $prismaCmd migrate deploy
  if ($LASTEXITCODE -ne 0) {
    Write-Host "[WARN] migrate deploy failed, try db push..." -ForegroundColor DarkYellow
    & $prismaCmd db push --accept-data-loss
    if ($LASTEXITCODE -ne 0) { throw "database init failed" }
  }

  Write-Host "[4/4] Seed data..." -ForegroundColor Yellow
  npm run prisma:seed
  if ($LASTEXITCODE -ne 0) {
    Write-Host "[WARN] seed failed (retry later: npm run prisma:seed)" -ForegroundColor DarkYellow
  }
} finally {
  Pop-Location
}

Write-Host ""
Write-Host "Install frontend deps..." -ForegroundColor Yellow
Push-Location (Join-Path $Root "frontend")
try {
  npm install
  if ($LASTEXITCODE -ne 0) { throw "frontend npm install failed" }
} finally {
  Pop-Location
}

$dbFile = Join-Path $DbDir "database.sqlite"
Write-Host ""
Write-Host "=== Init complete ===" -ForegroundColor Green
Write-Host "Database: $dbFile  exists=$(Test-Path $dbFile)"
Write-Host "Admin : admin / admin123456"
Write-Host "Demo  : demo / demo123456"
Write-Host ""
Write-Host "Start dev:"
Write-Host "  .\scripts\dev-windows.ps1"
Write-Host "  or: npm run dev:win"
Write-Host ""
Write-Host "Frontend: http://localhost:5173"
Write-Host "Backend : http://localhost:3000"
Write-Host "Swagger : http://localhost:3000/docs"