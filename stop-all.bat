@echo off
chcp 65001 >nul
setlocal

rem 关闭 start-all.bat 启动的开发服务器（按端口 + 窗口标题清理）
set "PORT=5173"
set "WINDOW_TITLE=MyDream-Dev"
set "KILLED=0"

for /f "tokens=5" %%p in ('netstat -ano ^| findstr /c:":%PORT% " ^| findstr /i "LISTENING"') do (
  taskkill /f /pid %%p >nul 2>nul
  if not errorlevel 1 set "KILLED=1"
)

taskkill /f /fi "WINDOWTITLE eq %WINDOW_TITLE%" >nul 2>nul
if not errorlevel 1 set "KILLED=1"

if "%KILLED%"=="1" (
  echo [信息] 开发服务器已关闭。
) else (
  echo [信息] 未发现运行中的开发服务器（端口 %PORT%）。
)
timeout /t 2 /nobreak >nul
exit /b 0
