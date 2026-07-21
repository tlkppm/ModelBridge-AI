#Requires -Version 5.1
# Fix broken backend node_modules on Windows + init SQLite (Prisma 6.x only)

$ErrorActionPreference = "Continue"
$Root = Split-Path -Parent $PSScriptRoot
$Backend = Join-Path $Root "backend"
if (-not (Test-Path (Join-Path $Backend "package.json"))) {
  throw "backend/package.json not found. Run from repo root."
}

Write-Host "Backend: $Backend" -ForegroundColor Cyan

Write-Host "Stopping node processes..."
Get-Process node -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 3

Push-Location $Backend
try {
  if (Test-Path "node_modules") {
    Write-Host "Removing node_modules..."
    for ($i = 1; $i -le 5; $i++) {
      cmd /c "rmdir /s /q node_modules" 2>$null | Out-Null
      if (-not (Test-Path "node_modules")) { break }
      Write-Host "retry rmdir $i ..."
      Get-Process node -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
      Start-Sleep -Seconds 3
    }
  }
  if (Test-Path "node_modules") {
    $bak = "node_modules.bak_$(Get-Date -Format 'yyyyMMddHHmmss')"
    Write-Host "Rename locked node_modules -> $bak"
    Rename-Item "node_modules" $bak -ErrorAction SilentlyContinue
  }
  if (Test-Path "package-lock.json") {
    Remove-Item "package-lock.json" -Force -ErrorAction SilentlyContinue
  }

  $ErrorActionPreference = "Stop"
  Write-Host "npm install (prisma pinned 6.19.0)..."
  npm install --no-fund --no-audit
  if ($LASTEXITCODE -ne 0) { throw "npm install failed" }

  $prismaPkg = Get-Content ".\node_modules\prisma\package.json" -Raw | ConvertFrom-Json
  Write-Host "Installed prisma: $($prismaPkg.version)"
  if ($prismaPkg.version -notlike "6.*") {
    throw "Bad prisma version: $($prismaPkg.version). Need 6.x"
  }

  $prisma = Join-Path (Get-Location) "node_modules\.bin\prisma.cmd"
  Write-Host "prisma generate + migrate + seed"
  & $prisma generate
  if ($LASTEXITCODE -ne 0) { throw "prisma generate failed" }

  & $prisma migrate deploy
  if ($LASTEXITCODE -ne 0) {
    Write-Host "migrate deploy failed, try db push..." -ForegroundColor DarkYellow
    & $prisma db push --accept-data-loss
    if ($LASTEXITCODE -ne 0) { throw "db init failed" }
  }

  npm run prisma:seed

  $db = Join-Path $Root "database\database.sqlite"
  Write-Host "Done. sqlite exists=$([bool](Test-Path $db))" -ForegroundColor Green
  Write-Host "Admin: admin / admin123456"
} finally {
  Pop-Location
}