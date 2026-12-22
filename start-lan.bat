@echo off
chcp 65001 >nul
:: 自動以系統管理員權限開啟，讓同一個 Wi-Fi 下的手機可以直接掃描 QR Code 連線遊玩
net session >nul 2>&1
if %errorlevel% neq 0 (
    echo 正在請求系統管理員權限以開啟區網（手機掃碼）連線...
    powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
    exit /b
)
cd /d "%~dp0"
netsh advfirewall firewall show rule name="ColorMatchStudio3080" >nul 2>&1
if %errorlevel% neq 0 (
    netsh advfirewall firewall add rule name="ColorMatchStudio3080" dir=in action=allow protocol=TCP localport=3080 >nul 2>&1
)
start "" "http://localhost:3080/admin"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -Port 3080
pause
