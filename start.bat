@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在啟動 ColorMatch Studio 調色挑戰系統...
echo.
start "" "http://localhost:3080/admin"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -Port 3080
pause
