param(
  [ValidateSet('all', 'build', 'unit', 'compare', 'browser', 'layout', 'playtest', 'compat')]
  [string]$Stage = 'all',
  [string]$Chromium = $env:origChromium,
  [string]$OtherBrowsers = '',
  [switch]$WriteEvidence
)
$ErrorActionPreference = 'Stop'
if ($WriteEvidence -and $Stage -ne 'all') { throw 'Evidence requires the complete check.' }
$out = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../output/short-voyage'))
$oldProfile = $env:LOCALAPPDATA
$folders = @{
  TEMP='tmp'; TMP='tmp'; TMPDIR='tmp'; HOME='home'; USERPROFILE='home'
  APPDATA='appdata'; LOCALAPPDATA='localappdata'; XDG_CACHE_HOME='cache'
  XDG_CONFIG_HOME='config'; XDG_DATA_HOME='data'; npm_config_cache='npm-cache'
  PYTHONPYCACHEPREFIX='pycache'; DOTNET_CLI_HOME='home'; PLAYWRIGHT_BROWSERS_PATH='browsers'
  NODE_COMPILE_CACHE='node-cache'
}
$prior = @{}
try {
  foreach ($item in $folders.GetEnumerator()) {
    $prior[$item.Key] = [Environment]::GetEnvironmentVariable($item.Key)
    $dir = Join-Path $out $item.Value
    [Environment]::SetEnvironmentVariable($item.Key, $dir)
    if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
  }
  foreach ($key in @('origChromium','npm_config_offline','PYTHONDONTWRITEBYTECODE','CHROME_LOG_FILE')) {
    $prior[$key] = [Environment]::GetEnvironmentVariable($key)
  }
  $env:CHROME_LOG_FILE = Join-Path $out 'chrome.log'
  $env:npm_config_offline = 'true'
  $env:PYTHONDONTWRITEBYTECODE = '1'
  if (-not $Chromium) {
    $Chromium = Join-Path $oldProfile 'ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-win64/chrome-headless-shell.exe'
  }
  $env:origChromium = $Chromium
  function Invoke-ShortNode {
    param([string]$Script, [string[]]$Options = @())
    & node (Join-Path $PSScriptRoot $Script) @Options
    if ($LASTEXITCODE -ne 0) { throw "Node failed ($LASTEXITCODE) in $Script" }
  }
  Push-Location -LiteralPath $PSScriptRoot
  try {
    if ($Stage -in 'all','build','unit') { Invoke-ShortNode '../../node_modules/typescript/bin/tsc' @('--noEmit') }
    if ($Stage -in 'all','unit') { Invoke-ShortNode 'scripts/test.mjs' }
    if ($Stage -in 'all','build','browser','layout','playtest','compat') { Invoke-ShortNode 'scripts/build.mjs' }
    if ($Stage -in 'all','build','playtest','browser') { Invoke-ShortNode 'scripts/sample.mjs' }
    if ($Stage -in 'all','compare') { Invoke-ShortNode 'scripts/compare.mjs' }
    if ($Stage -in 'all','browser','playtest') { Invoke-ShortNode 'scripts/playtest.mjs' }
    if ($Stage -in 'all','browser','layout') { Invoke-ShortNode 'scripts/layout.mjs' }
    if ($Stage -eq 'compat' -or ($Stage -eq 'all' -and ($OtherBrowsers -or $WriteEvidence))) {
      if (-not $OtherBrowsers) { $OtherBrowsers = Join-Path $out '../test-browsers' }
      $env:PLAYWRIGHT_BROWSERS_PATH = [IO.Path]::GetFullPath($OtherBrowsers)
      Invoke-ShortNode 'scripts/compat.mjs'
    }
    if ($WriteEvidence) { Invoke-ShortNode 'scripts/evidence.mjs' }
  } finally { Pop-Location }
} finally {
  foreach ($item in $prior.GetEnumerator()) {
    [Environment]::SetEnvironmentVariable($item.Key, $item.Value)
  }
}
