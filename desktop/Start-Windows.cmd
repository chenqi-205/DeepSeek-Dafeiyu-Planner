@echo off
chcp 65001 >nul
cd /d "%~dp0"
where npm.cmd >nul 2>nul
if errorlevel 1 (
  echo 请先安装 Node.js 22.12 或更新版本。https://nodejs.org/
  pause
  exit /b 1
)
if not exist node_modules\electron\path.txt (
  call npm.cmd ci --ignore-scripts --no-audit --no-fund
  if errorlevel 1 goto failed
  node node_modules\electron\install.js
  if errorlevel 1 goto failed
)
call npm.cmd start
if not errorlevel 1 exit /b 0
:failed
echo 桌面窗口启动失败，请检查上方的错误信息。
pause
exit /b 1
