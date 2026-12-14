@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

rem 本项目为 React 前端 + CloudBase 云服务（无本地后端进程），
rem 此脚本负责启动前端开发服务器并自动打开浏览器。
rem 用法：双击 start-all.bat   （修改端口请改下面的 PORT）
set "PORT=5173"
set "WINDOW_TITLE=MyDream-Dev"

where node >nul 2>nul
if errorlevel 1 (
  echo [错误] 未检测到 Node.js，请先安装 Node.js 18 及以上版本。
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [信息] 未找到 node_modules，正在安装依赖...
  call npm install
  if errorlevel 1 (
    echo [错误] 依赖安装失败。
    pause
    exit /b 1
  )
)

echo [信息] 启动开发服务器，端口 %PORT% ...
start "%WINDOW_TITLE%" cmd /k "npm run dev -- --host 0.0.0.0 --port %PORT%"

echo [信息] 等待服务就绪...
set /a WAIT=0
:wait
set /a WAIT+=1
powershell -NoProfile -Command "$c=New-Object Net.Sockets.TcpClient; try{ $c.Connect('127.0.0.1',%PORT%); exit 0 }catch{ exit 1 }finally{ $c.Dispose() }" >nul 2>nul
if not errorlevel 1 goto ready
if %WAIT% geq 40 goto notready
timeout /t 1 /nobreak >nul
goto wait

:ready
echo [信息] 服务已就绪，正在打开浏览器 http://localhost:%PORT%/
start "" "http://localhost:%PORT%/"
echo [信息] 关闭服务请运行 stop-all.bat
timeout /t 3 /nobreak >nul
exit /b 0

:notready
echo [警告] 等待超时，请查看开发服务器窗口中的报错信息。
echo [信息] 关闭服务请运行 stop-all.bat
pause
exit /b 1
