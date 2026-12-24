# bappi.online backup for this PC. No AI: Windows runs this by itself every 3 hours.
# Saves all data and the live site code into the folder above this one and replaces the previous LATEST files.
# A file is only replaced after the new copy is complete (SHA-256 checked).
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
$root = Split-Path -Parent $PSScriptRoot
$api = if ($env:BAPPI_API) { $env:BAPPI_API } else { 'https://bappi.online/api/admin/backup' }
$log = Join-Path $PSScriptRoot 'log.txt'
$status = Join-Path $root 'BACKUP-STATUS.txt'
$shaFile = Join-Path $PSScriptRoot 'code-version.txt'

function Say($text) {
  Write-Host $text
  Add-Content -LiteralPath $log -Value ((Get-Date -Format 'yyyy-MM-dd HH:mm') + '  ' + $text)
}
function Save-Whole($url, $target) {
  $folder = Split-Path -Parent $target
  if (-not (Test-Path -LiteralPath $folder)) { New-Item -ItemType Directory -Path $folder | Out-Null }
  $new = "$target.new"
  $answer = Invoke-WebRequest -Uri $url -Headers $headers -OutFile $new -PassThru -UseBasicParsing -TimeoutSec 300
  $want = (@($answer.Headers['x-content-sha256']) -join '').ToLower()
  $have = (Get-FileHash -LiteralPath $new -Algorithm SHA256).Hash.ToLower()
  if (-not $want -or $want -ne $have) { Remove-Item -LiteralPath $new -Force; throw 'The download was not complete. The old file was kept.' }
  Move-Item -LiteralPath $new -Destination $target -Force
  return $answer
}

try {
  if (Test-Path -LiteralPath $log) { $tail = @(Get-Content -LiteralPath $log -Tail 300); Set-Content -LiteralPath $log -Value $tail }
  $key = @(Get-Content -LiteralPath (Join-Path $root 'backup-key.txt'))[1].Trim()
  $headers = @{ 'x-backup-key' = $key }
  $data = Join-Path (Join-Path $root 'data') 'bappi-data-LATEST.json'
  $code = Join-Path (Join-Path $root 'code') 'bappi-site-code-LATEST.zip'

  $answer = Save-Whole "$($api)?from=pc" $data
  $rows = @($answer.Headers['x-rows']) -join ''
  Say "Data saved: $rows rows"

  $live = (Invoke-RestMethod -Uri "$($api)?info=1" -Headers $headers -TimeoutSec 60).sha
  $mine = if (Test-Path -LiteralPath $shaFile) { (Get-Content -LiteralPath $shaFile -TotalCount 1) } else { '' }
  if ($live -ne $mine -or -not (Test-Path -LiteralPath $code)) {
    Save-Whole "$($api)?code=1" $code | Out-Null
    Set-Content -LiteralPath $shaFile -Value $live
    Say 'Site code saved'
  } else { Say 'Site code: no change' }

  Set-Content -LiteralPath $status -Value @("Last backup: $(Get-Date -Format 'dd MMM yyyy, h:mm tt')", 'Saved by: this PC, automatically', "Result: OK, $rows rows")
  exit 0
} catch {
  Say "FAILED: $($_.Exception.Message)"
  $old = if (Test-Path -LiteralPath $status) { @(Get-Content -LiteralPath $status) | Where-Object { $_ -notlike 'Last try failed*' } } else { @() }
  Set-Content -LiteralPath $status -Value (@($old) + "Last try failed: $(Get-Date -Format 'dd MMM yyyy, h:mm tt') (it tries again by itself)")
  exit 1
}
