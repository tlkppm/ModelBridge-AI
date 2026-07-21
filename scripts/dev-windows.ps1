#Requires -Version 5.1
# ModelBridge AI - start backend + frontend (Windows)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
if (-not (Test-Path (Join-Path $Root "backend"))) {
  $Root = (Get-Location).Path
}

$Backend = Join-Path $Root "backend"
$Frontend = Join-Path $Root "frontend"

if (-not (Test-Path (Join-Path $Backend "node_modules"))) {
  Write-Host "[WARN] backend deps missing, run init-windows.ps1 first" -ForegroundColor Yellow
  & (Join-Path $Root "scripts\init-windows.ps1")
}

Write-Host "[INFO] Starting NestJS backend + Vite frontend..." -ForegroundColor Cyan

Start-Process powershell -ArgumentList @(
  "-NoExit",
  "-ExecutionPolicy", "Bypass",
  "-Command",
  "Set-Location -LiteralPath '$Backend'; npm run start:dev"
) -WindowStyle Normal

Start-Sleep -Seconds 2

Start-Process powershell -ArgumentList @(
  "-NoExit",
  "-ExecutionPolicy", "Bypass",
  "-Command",
  "Set-Location -LiteralPath '$Frontend'; npm run dev"
) -WindowStyle Normal

Write-Host "[OK] Opened 2 terminal windows."
Write-Host "Frontend : http://localhost:5173"
Write-Host "Backend  : http://localhost:3000"
Write-Host "Swagger  : http://localhost:3000/docs"