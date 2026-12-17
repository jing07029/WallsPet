param(
  [ValidateSet('Status', 'Enable', 'Disable')]
  [string]$Action = 'Status'
)

$ErrorActionPreference = 'Stop'
$shell = New-Object -ComObject WScript.Shell
$programs = [Environment]::GetFolderPath('Programs')
$links = [ordered]@{
  Desktop = Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'Antigravity.lnk'
  Programs = Join-Path $programs 'Antigravity.lnk'
  Subfolder = Join-Path $programs 'Antigravity\Antigravity.lnk'
}
$backupDir = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'WallsPet\AntigravityShortcuts'
$launcher = Join-Path $PSScriptRoot 'start-windows-silent.vbs'
$scriptHost = Join-Path $env:WINDIR 'System32\wscript.exe'
$prefix = '//Nologo "' + $launcher + '" -OpenAntigravity '

function Get-AgyShortcuts {
  foreach ($key in $links.Keys) {
    $file = $links[$key]
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { continue }
    $shortcut = $shell.CreateShortcut($file)
    $owned = $shortcut.TargetPath -eq $scriptHost -and
      $shortcut.Arguments.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase)
    # Only claim standard, argument-free application shortcuts.
    if (-not $owned -and (
        $shortcut.Arguments -or [IO.Path]::GetFileName($shortcut.TargetPath) -ne 'Antigravity.exe' -or
        -not (Test-Path -LiteralPath $shortcut.TargetPath -PathType Leaf))) { continue }
    [pscustomobject]@{
      File = $file
      Backup = Join-Path $backupDir "$key.lnk"
      Link = $shortcut
      Owned = $owned
    }
  }
}

$items = @(Get-AgyShortcuts)
if ($Action -ne 'Status') {
  $enable = $Action -eq 'Enable'
  if ($enable) {
    if (-not $items.Count) { throw 'No standard Antigravity shortcuts found.' }
    if (-not (Test-Path -LiteralPath $launcher) -or -not (Test-Path -LiteralPath $scriptHost)) {
      throw 'Windows shortcut launcher unavailable.'
    }
    [IO.Directory]::CreateDirectory($backupDir) | Out-Null
  }
  $originals = @{}
  try {
    foreach ($item in $items) {
      if ($item.Owned -eq $enable) { continue }
      $originals[$item.File] = [IO.File]::ReadAllBytes($item.File)
      if ($enable) {
        [IO.File]::WriteAllBytes($item.Backup, $originals[$item.File])
        $link = $item.Link
        $binary = $link.TargetPath
        if (-not $link.IconLocation -or $link.IconLocation -eq ',0') { $link.IconLocation = "$binary,0" }
        $link.TargetPath = $scriptHost
        $link.Arguments = $prefix + '"' + $binary + '"'
        $link.WorkingDirectory = $PSScriptRoot
        $link.Description = 'Antigravity + WallsPet'
        $link.Save()
      } else {
        $saved = $shell.CreateShortcut($item.Backup)
        if ([IO.Path]::GetFileName($saved.TargetPath) -ne 'Antigravity.exe' -or $saved.Arguments) {
          throw 'Original Antigravity shortcut unavailable.'
        }
        [IO.File]::Copy($item.Backup, $item.File, $true)
      }
    }
    $result = @(Get-AgyShortcuts)
    if ($result.Count -ne $items.Count -or @($result | Where-Object { $_.Owned -ne $enable }).Count) {
      throw 'Could not verify the updated Antigravity shortcuts.'
    }
    $items = $result
  } catch {
    foreach ($file in $originals.Keys) { [IO.File]::WriteAllBytes($file, $originals[$file]) }
    throw
  }
}

$linked = @($items | Where-Object { $_.Owned }).Count
[pscustomobject]@{
  available = $items.Count -gt 0
  enabled = $linked -gt 0
  partial = $linked -gt 0 -and $linked -lt $items.Count
} | ConvertTo-Json -Compress
