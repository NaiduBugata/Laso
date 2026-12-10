$ErrorActionPreference = "Stop"

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\rider-frontend")).Path
$existingAlias = $null
$createdAlias = $false

if (-not ("LasoDosDevice" -as [type])) {
  Add-Type -TypeDefinition @"
using System.Text;
using System.Runtime.InteropServices;
public static class LasoDosDevice {
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  public static extern uint QueryDosDevice(string deviceName, StringBuilder targetPath, int bufferLength);
}
"@
}

# subst.exe can lose Unicode characters in its displayed target path.
foreach ($drive in Get-PSDrive -PSProvider FileSystem) {
  $targetPath = New-Object System.Text.StringBuilder 2048
  if ([LasoDosDevice]::QueryDosDevice("$($drive.Name):", $targetPath, $targetPath.Capacity) -gt 0) {
    $target = $targetPath.ToString() -replace "^\\\?\?\\", ""
    try {
      if ([System.IO.Path]::GetFullPath($target).TrimEnd("\") -ieq $projectRoot.TrimEnd("\")) {
        $existingAlias = $drive.Name
        break
      }
    } catch {
      continue
    }
  }
}

if ($existingAlias) {
  $driveLetter = $existingAlias
} else {
  $usedDrives = @((Get-PSDrive -PSProvider FileSystem).Name)
  $driveLetter = @("Z", "Y", "X", "W", "V", "U", "T", "S", "R", "Q", "P", "O", "N", "M", "L", "K", "J", "I", "H", "G", "F", "E", "D") |
    Where-Object { $usedDrives -notcontains $_ } |
    Select-Object -First 1

  if (-not $driveLetter) {
    throw "No free drive letter is available for an ASCII project-path alias."
  }

  & subst.exe "${driveLetter}:" $projectRoot
  if ($LASTEXITCODE -ne 0) {
    throw "Could not create an ASCII drive alias for the LaSO project."
  }
  $createdAlias = $true
}

$driveRoot = "{0}:\" -f $driveLetter
$expoCli = Join-Path $driveRoot "node_modules\.bin\expo.cmd"

try {
  Set-Location -LiteralPath $driveRoot

  $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 8081)
  try {
    $listener.Start()
  } catch {
    throw "Port 8081 is already occupied. Stop the existing Metro process before starting LaSO."
  } finally {
    $listener.Stop()
  }

  $adb = Get-Command adb.exe -ErrorAction SilentlyContinue
  if (-not $adb) {
    $sdkAdb = Join-Path $env:LOCALAPPDATA "Android\Sdk\platform-tools\adb.exe"
    if (Test-Path $sdkAdb) {
      $adb = Get-Item $sdkAdb
    }
  }

  if ($adb) {
    $devices = @(& $adb.Source devices | Select-String "^\S+\s+device$")
    foreach ($device in $devices) {
      $serial = ($device.Line -split "\s+")[0]
      & $adb.Source -s $serial reverse tcp:8081 tcp:8081
      if ($LASTEXITCODE -ne 0) {
        throw "Could not configure ADB reverse forwarding for $serial on port 8081."
      }
    }
  }

  if (-not (Test-Path $expoCli)) {
    throw "The local Expo CLI was not found at $expoCli."
  }

  & $expoCli start --port 8081
  exit $LASTEXITCODE
} finally {
  if ($createdAlias) {
    & subst.exe "${driveLetter}:" /D
  }
}
