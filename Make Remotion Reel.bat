@echo off
rem Renders a Remotion reel to Export\<client>\
rem   "Make Remotion Reel.bat" <client> <reel> [--no-music] [--draft]
rem Without arguments it lists the reels.
cd /d "%~dp0Remotion"
set "PATH=%PATH%;%LOCALAPPDATA%\Microsoft\WinGet\Links"
node scripts\make.mjs %*
echo.
pause
