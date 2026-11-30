# Sets up LeadSync on this computer:
#   1. checks Node.js and the .env.local settings file,
#   2. installs packages and builds the app,
#   3. adds a "LeadSync" icon to the desktop,
#   4. starts the LeadSync server automatically when you sign in to Windows.
# Run it from the project folder with install-leadsync.cmd (double-click).
# Run "install-leadsync.cmd -Uninstall" to remove the icon and the auto-start.
param([switch]$Uninstall, [switch]$NoAutoStart)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'leadsync-common.ps1')
$launcher = Join-Path $PSScriptRoot 'launch-leadsync.ps1'
$icon = Join-Path $PSScriptRoot 'leadsync.ico'
$desktopLink = Join-Path ([Environment]::GetFolderPath('Desktop')) 'LeadSync.lnk'
$startupLink = Join-Path ([Environment]::GetFolderPath('Startup')) 'LeadSync server.lnk'

function Step($text) { Write-Host "`n== $text" -ForegroundColor Green }
function Fail($text) { Write-Host "`n$text" -ForegroundColor Red; exit 1 }

if ($Uninstall) {
  foreach ($link in $desktopLink, $startupLink) { if (Test-Path $link) { Remove-Item $link -Confirm:$false; Write-Host "Removed $link" } }
  Write-Host 'LeadSync shortcuts removed. The project folder was not touched.'
  exit 0
}

Step 'Checking Node.js'
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Fail 'Node.js is not installed. Install the LTS version from https://nodejs.org, then run this again.'
}
$major = [int]((node --version).TrimStart('v').Split('.')[0])
if ($major -lt 20) { Fail "Node.js $(node --version) is too old. Install the LTS version (20 or newer) from https://nodejs.org." }
Write-Host "Node.js $(node --version) found."

Step 'Checking settings (.env.local)'
$envFile = Join-Path $root '.env.local'
if (-not (Test-Path $envFile)) {
  Fail ".env.local is missing in $root. Copy it from the computer that already runs LeadSync (it is not in git), then run this again."
}
$names = Get-Content $envFile | Where-Object { $_ -match '^\s*[A-Z_]+=' } | ForEach-Object { ($_ -split '=')[0].Trim() }
foreach ($required in 'NEXT_PUBLIC_SUPABASE_URL') { if ($names -notcontains $required) { Fail ".env.local has no $required." } }
if (-not ($names -contains 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY' -or $names -contains 'NEXT_PUBLIC_SUPABASE_ANON_KEY')) { Fail '.env.local has no NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.' }
if (-not ($names -contains 'SUPABASE_SERVICE_ROLE_KEY' -or $names -contains 'SUPABASE_SECRET_KEY')) {
  Write-Host 'Note: no service role key. Customers, Cars, Visits, the clinic, WhatsApp and invitations will not work on this computer.' -ForegroundColor Yellow
}
Write-Host 'Settings found.'

# A build must never replace files under a running LeadSync server.
if (Get-LeadSyncServerProcess) { Step 'Stopping the running LeadSync server'; Stop-LeadSyncServer }

Step 'Installing packages (a few minutes the first time)'
Push-Location $root
try {
  npm install --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { Fail 'npm install failed. Check the internet connection and try again.' }

  Step 'Building LeadSync'
  npm run build
  if ($LASTEXITCODE -ne 0) { Fail 'The build failed. Send the messages above to your developer.' }
  Save-BuildFingerprint
} finally { Pop-Location }

Step 'Adding shortcuts'
$shell = New-Object -ComObject WScript.Shell
function New-Link($path, $arguments, $description) {
  $link = $shell.CreateShortcut($path)
  $link.TargetPath = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
  $link.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$launcher`" $arguments".Trim()
  $link.WorkingDirectory = $root
  $link.IconLocation = "$icon,0"
  $link.Description = $description
  $link.WindowStyle = 7
  $link.Save()
  Write-Host "Created $path"
}
New-Link $desktopLink '' 'Open LeadSync'
if ($NoAutoStart) {
  if (Test-Path $startupLink) { Remove-Item $startupLink -Confirm:$false }
  Write-Host 'Auto-start skipped.'
} else {
  New-Link $startupLink '-ServerOnly' 'Start the LeadSync server when you sign in'
}

Step 'Starting LeadSync'
& $launcher
if ($LASTEXITCODE -ne 0) { Fail 'Setup finished, but LeadSync did not start. Try the LeadSync icon on the desktop; if it still fails, open the LeadSync server window on the taskbar to see why.' }
Write-Host "`nDone. Use the LeadSync icon on the desktop. Close the 'LeadSync server' window on the taskbar to stop it." -ForegroundColor Green
