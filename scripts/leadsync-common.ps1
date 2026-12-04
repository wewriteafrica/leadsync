# Shared by launch-leadsync.ps1 and install-leadsync.ps1 (dot-sourced).
$root = Split-Path -Parent $PSScriptRoot
$port = 3000
$url = "http://localhost:$port"
$fingerprintFile = Join-Path $root '.next\leadsync-inputs.sha256'

# True only when the server on the port is LeadSync (not another program).
function Test-LeadSyncRunning {
  try {
    $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 3
    return $response.StatusCode -lt 500 -and $response.Content -match '<title>LeadSync'
  } catch { return $false }
}

# Hash of every build input: file paths and contents, so edits, additions and
# deletions all change it.
function Get-BuildFingerprint {
  $files = @(Get-ChildItem -Path (Join-Path $root 'src'), (Join-Path $root 'public') -Recurse -File)
  foreach ($name in 'package.json', 'package-lock.json', 'next.config.ts', 'tsconfig.json', 'postcss.config.mjs', '.env.local') {
    $path = Join-Path $root $name
    if (Test-Path $path) { $files += Get-Item $path }
  }
  $lines = $files | Sort-Object FullName | ForEach-Object {
    $relative = $_.FullName.Substring($root.Length).TrimStart('\')
    "$relative`t$((Get-FileHash -Algorithm SHA256 -LiteralPath $_.FullName).Hash)"
  }
  $bytes = [System.Text.Encoding]::UTF8.GetBytes(($lines -join "`n"))
  $sha = [System.Security.Cryptography.SHA256]::Create()
  try { return ([System.BitConverter]::ToString($sha.ComputeHash($bytes))).Replace('-', '') } finally { $sha.Dispose() }
}

function Test-BuildCurrent {
  if (-not (Test-Path (Join-Path $root '.next\BUILD_ID')) -or -not (Test-Path $fingerprintFile)) { return $false }
  return (Get-Content -Raw $fingerprintFile).Trim() -eq (Get-BuildFingerprint)
}

function Save-BuildFingerprint { Set-Content -Path $fingerprintFile -Value (Get-BuildFingerprint) -NoNewline }

# The process listening on the port, if it is this project's Next.js server.
function Get-LeadSyncServerProcess {
  $listener = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $listener) { return $null }
  $process = Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)"
  if ($process -and $process.CommandLine -like "*$root*" -and $process.CommandLine -match 'next.*\bstart\b') { return $process }
  return $null
}

# Stops this project's server (and its "LeadSync server" window) so a build
# never replaces files under a running server.
function Stop-LeadSyncServer {
  $process = Get-LeadSyncServerProcess
  if (-not $process) { return }
  # The server runs under npx inside the "LeadSync server" window: walk up to
  # that window so closing it ends the whole tree instead of leaving it empty.
  $target = $process.ProcessId
  $ancestor = $process
  for ($i = 0; $i -lt 5 -and $ancestor; $i++) {
    $ancestor = Get-CimInstance Win32_Process -Filter "ProcessId=$($ancestor.ParentProcessId)"
    if ($ancestor -and $ancestor.Name -eq 'cmd.exe' -and $ancestor.CommandLine -match 'LeadSync server') { $target = $ancestor.ProcessId; break }
  }
  taskkill /PID $target /T /F | Out-Null
  for ($i = 0; $i -lt 20 -and (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue); $i++) { Start-Sleep -Milliseconds 500 }
}
