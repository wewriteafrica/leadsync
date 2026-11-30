@echo off
rem Double-click to set up LeadSync on this computer (desktop icon + start at sign-in).
rem Add -Uninstall to remove the shortcuts, or -NoAutoStart to skip starting at sign-in.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-leadsync.ps1" %*
echo.
pause
