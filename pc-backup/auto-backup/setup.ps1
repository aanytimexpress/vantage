# Turns on the automatic backup: a Windows scheduled task for this user, every 3 hours, without a window.
$ErrorActionPreference = 'Stop'
$name = 'BAPPI online backup'
$runner = Join-Path $PSScriptRoot 'run-hidden.vbs'
$action = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument ('"' + $runner + '"')
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddHours(3) -RepetitionInterval (New-TimeSpan -Hours 3)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 20)
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Description 'Saves bappi.online data and code to this folder every 3 hours.' -Force | Out-Null
Write-Host 'Automatic backup is ON (every 3 hours). First backup now...' -ForegroundColor Green
& (Join-Path $PSScriptRoot 'backup.ps1')
