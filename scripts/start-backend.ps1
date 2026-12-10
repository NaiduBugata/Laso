$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$backendDir = Join-Path $repoRoot "backend"

Write-Host "Checking WSL Redis..."
$redisPing = wsl -e bash -lc "redis-cli ping 2>/dev/null"
if ($redisPing -notmatch "PONG") {
  Write-Host "Starting Redis in WSL..."
  wsl -u root -e bash -lc "service redis-server start || true"
}

Write-Host "Starting LaSO NestJS Backend (port 3000) and BullMQ Worker..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$backendDir'; `$env:SIMULATION_MODE='false'; npm run start"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$backendDir'; `$env:SIMULATION_MODE='false'; npm run start:worker"
