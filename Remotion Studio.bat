@echo off
rem Opens Remotion Studio in the browser: preview and tweak the motion-graphics reels.
cd /d "%~dp0Remotion"
set "PATH=%PATH%;%LOCALAPPDATA%\Microsoft\WinGet\Links"
call npm run studio
pause
