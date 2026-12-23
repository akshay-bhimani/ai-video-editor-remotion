@echo off
rem Double-click once on a new PC: installs everything this tool needs.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup.ps1" %*
echo.
pause
