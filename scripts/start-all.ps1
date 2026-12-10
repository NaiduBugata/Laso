$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path

& (Join-Path $PSScriptRoot "start-backend.ps1")
Start-Sleep -Seconds 3
& (Join-Path $PSScriptRoot "start-admin.ps1")

$riderDir = Join-Path $repoRoot "rider-frontend"
$driverDir = Join-Path $repoRoot "driver-frontend"
$adminMobileDir = Join-Path $repoRoot "admin-mobile"

Write-Host "Mapping ASCII drive aliases for React Native / Expo Metro..."
& subst.exe Z: /D 2>$null | Out-Null
& subst.exe Y: /D 2>$null | Out-Null
& subst.exe W: /D 2>$null | Out-Null
& subst.exe Z: $riderDir
& subst.exe Y: $driverDir
& subst.exe W: $adminMobileDir

Write-Host "Starting Rider (8081), Admin Mobile (8082), and Driver (8083) Metro bundlers..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location 'Z:\'; `$env:EXPO_PUBLIC_LASO_SIMULATION_MODE='false'; `$env:EXPO_PUBLIC_API_BASE_URL='http://127.0.0.1:3000/api/v1'; `$env:EXPO_PUBLIC_SOCKET_URL='http://127.0.0.1:3000'; npx expo start --port 8081"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location 'W:\'; `$env:EXPO_PUBLIC_API_URL='http://127.0.0.1:3000/api/v1'; `$env:EXPO_PUBLIC_SOCKET_URL='http://127.0.0.1:3000'; npx expo start --port 8082"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location 'Y:\'; `$env:EXPO_PUBLIC_LASO_SIMULATION_MODE='false'; `$env:EXPO_PUBLIC_API_BASE_URL='http://127.0.0.1:3000/api/v1'; `$env:EXPO_PUBLIC_SOCKET_URL='http://127.0.0.1:3000'; npx expo start --port 8083"
