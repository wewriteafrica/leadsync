# Opens LeadSync from the desktop shortcut.
#  - If LeadSync is already running and up to date, it just opens the window.
#  - If the code changed since the last build (edits, new or deleted files),
#    it stops the running server, rebuilds, and starts it again.
#  - The server runs in a minimized "LeadSync server" window; closing that
#    window stops LeadSync.
# -ServerOnly (used by the Windows Startup shortcut) starts the server without
# opening the app window.
param([switch]$ServerOnly)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'leadsync-common.ps1')

function Open-Window {
  $edge = Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'
  $chrome = Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'
  if (Test-Path $edge) { Start-Process $edge "--app=$url" }
  elseif (Test-Path $chrome) { Start-Process $chrome "--app=$url" }
  else { Start-Process $url }
}

function Show-Message($text) {
  Add-Type -AssemblyName PresentationFramework
  [System.Windows.MessageBox]::Show($text, 'LeadSync') | Out-Null
}

$current = Test-BuildCurrent
if (Test-LeadSyncRunning) {
  # Reuse it unless it is this project's production server running an old build.
  if ($current -or -not (Get-LeadSyncServerProcess)) { if (-not $ServerOnly) { Open-Window }; exit 0 }
  Stop-LeadSyncServer
}

$listener = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if ($listener) {
  Show-Message "Port $port is already used by another program (process $($listener[0].OwningProcess)). Close it, then open LeadSync again."
  exit 1
}

if (-not $current) {
  $build = Start-Process cmd.exe -ArgumentList '/c', 'title LeadSync - updating, please wait && npm run build' `
    -WorkingDirectory $root -Wait -PassThru
  if ($build.ExitCode -ne 0) { Show-Message 'LeadSync could not be prepared (the build failed). Ask your developer to check it.'; exit 1 }
  Save-BuildFingerprint
}

Start-Process cmd.exe -ArgumentList '/k', "title LeadSync server - close this window to stop LeadSync && npx next start -p $port" `
  -WorkingDirectory $root -WindowStyle Minimized

for ($i = 0; $i -lt 60; $i++) {
  if (Test-LeadSyncRunning) { if (-not $ServerOnly) { Open-Window }; exit 0 }
  Start-Sleep -Seconds 1
}
Show-Message "LeadSync did not start within a minute. Open the 'LeadSync server' window on the taskbar to see why."
exit 1
