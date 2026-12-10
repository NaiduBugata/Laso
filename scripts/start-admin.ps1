$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$adminWebDir = Join-Path $repoRoot "admin-web"
$adminLaravelDir = Join-Path $repoRoot "admin-laravel"

Write-Host "Starting LaSO React Admin Web (port 5173)..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$adminWebDir'; npm run dev"

Write-Host "Starting LaSO Laravel Admin Web (port 8000)..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$adminLaravelDir'; .\start-laravel.ps1"
