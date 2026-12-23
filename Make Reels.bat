@echo off
rem Double-click: makes every new/changed reel in Raw\  ->  Export\
rem Or from a terminal:  "Make Reels.bat" <client> [reel-name] [--force] [--gpu]
cd /d "%~dp0"
set "PATH=%PATH%;%LOCALAPPDATA%\Microsoft\WinGet\Links"
".venv\Scripts\python.exe" reel.py %*
echo.
pause
