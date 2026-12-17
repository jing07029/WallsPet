param(
  [switch]$CompanionOnly,
  [switch]$ForceRelaunch,
  [string]$OpenAntigravity
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$CompanionJs = Join-Path $ScriptDir "loop-companion.mjs"
$RelaunchJs = Join-Path $ScriptDir "relaunch-antigravity-themed.mjs"
$OutLog = Join-Path $ScriptDir "companion.log"
$ErrLog = Join-Path $ScriptDir "companion.err.log"
$Port = if ($env:HAKIMI_PORT) { $env:HAKIMI_PORT } else { "19829" }
$HealthUrl = "http://127.0.0.1:$Port/health"

# An ordinary shortcut must open Agy even if the companion is unavailable.
# Let the app focus an existing window without closing it or clearing its port.
if ($OpenAntigravity) {
  if ([IO.Path]::GetFileName($OpenAntigravity) -ne 'Antigravity.exe' -or
      -not (Test-Path -LiteralPath $OpenAntigravity -PathType Leaf)) {
    throw "Antigravity.exe not found."
  }
  foreach ($key in 'HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'NO_PROXY') {
    if ($null -eq [Environment]::GetEnvironmentVariable($key, 'Process')) {
      $value = [Environment]::GetEnvironmentVariable($key, 'User')
      if ($value) { [Environment]::SetEnvironmentVariable($key, $value, 'Process') }
    }
  }
  Start-Process -FilePath $OpenAntigravity -WorkingDirectory (Split-Path -Parent $OpenAntigravity) `
    -ArgumentList '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0' -WindowStyle Normal
  $CompanionOnly = $true
}

function Get-CompanionHealth {
  try {
    return Invoke-RestMethod -Uri $HealthUrl -TimeoutSec 2 -ErrorAction Stop
  } catch {
    return $null
  }
}

# The named handle exists only during a silent launch. Rapid clicks can still
# focus Antigravity, but only the first launcher starts the background service.
if ($CompanionOnly) {
  $firstLaunch = $false
  $launchGuard = [Threading.Mutex]::new($false, "Local\WallsPet-Companion-$Port", [ref]$firstLaunch)
  if (-not $firstLaunch) { exit 0 }
}
$Health = Get-CompanionHealth
if ($CompanionOnly -and $Health) { exit 0 }

# Explorer may not have the Node.js runtime that is available in a developer shell.
function Find-CompanionNode {
  $node = Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue
  if ($node -and (& $node.Source -v) -match '^v(\d+)\.' -and [int]$Matches[1] -ge 22) {
    return $node.Source
  }
  if (Get-Command Get-AppxPackage -ErrorAction SilentlyContinue) {
    $packages = Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime*' -ErrorAction SilentlyContinue |
      Sort-Object { [version]$_.Version } -Descending
    foreach ($package in $packages) {
      $candidate = Join-Path $package.InstallLocation 'dependencies\node\bin\node.exe'
      if ((Test-Path -LiteralPath $candidate) -and (& $candidate -v) -match '^v(\d+)\.' -and [int]$Matches[1] -ge 22) {
        return $candidate
      }
    }
  }
}

$NodeBin = Find-CompanionNode
if (-not $NodeBin) {
  Write-Host "[ERROR] 请先安装 Node.js 22+ (https://nodejs.org)" -ForegroundColor Red
  exit 1
}

# Start the companion if it is not already running.
if (-not $Health) {
  $NodeVerRaw = (& $NodeBin -v).Trim()
  Write-Host "[StarPet] 启动主题与桌宠后台服务 (Node $NodeVerRaw)..." -ForegroundColor Cyan
  Start-Process -FilePath $NodeBin `
    -ArgumentList @("`"$CompanionJs`"") `
    -WorkingDirectory $ScriptDir `
    -WindowStyle Hidden `
    -RedirectStandardOutput $OutLog `
    -RedirectStandardError $ErrLog | Out-Null

  for ($i = 0; $i -lt 25; $i++) {
    Start-Sleep -Milliseconds 200
    $Health = Get-CompanionHealth
    if ($Health) { break }
  }
  if (-not $Health) {
    Write-Host "[ERROR] 后台服务启动超时，请查看日志: $ErrLog" -ForegroundColor Red
    exit 1
  }
}

Write-Host ("[StarPet] 服务就绪 v{0} | 模式: {1} | CDP: {2}" -f $Health.version, $Health.petHostMode, $Health.cdpConnected) -ForegroundColor Green

if ($CompanionOnly) {
  exit 0
}

# 3. Launch or relaunch Antigravity with CDP enabled if not already attached
if ($ForceRelaunch -or -not $Health.cdpConnected) {
  Write-Host "[StarPet] 正在以主题模式启动 Antigravity..." -ForegroundColor Cyan
  & $NodeBin $RelaunchJs
  if ($LASTEXITCODE -ne 0) {
    Write-Host "[WARN] 未自动找到 Antigravity.exe，可设置环境变量 ANTIGRAVITY_BIN 指向其路径后重试。" -ForegroundColor Yellow
    exit $LASTEXITCODE
  }
  Write-Host "[StarPet] 完成！主题壁纸与桌宠将在几秒内自动挂载。" -ForegroundColor Green
} else {
  Write-Host "[StarPet] Antigravity 已挂载主题与桌宠，无需重启。" -ForegroundColor Green
}
