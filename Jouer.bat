@echo off
rem Clash of Explorers — double-click launcher (solo, local).
rem Starts the local server then opens the game in Chrome app mode.
cd /d %~dp0
start "CoE Server" /min node server.js
timeout /t 2 >nul
start "" chrome --app=http://127.0.0.1:47822/ --window-size=1600,900
