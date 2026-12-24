@echo off
title BAPPI backup
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0auto-backup\setup.ps1"
echo.
pause
