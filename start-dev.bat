@echo off
setlocal
cd /d "%~dp0"

rem Usage: start-dev.bat [port]   (default port: 5173)
set "PORT=%~1"
if "%PORT%"=="" set "PORT=5173"

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js not found. Please install Node.js 18+ first.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [INFO] node_modules not found, installing dependencies...
  call npm install
  if errorlevel 1 (
    echo [ERROR] npm install failed.
    pause
    exit /b 1
  )
)

echo [INFO] Starting dev server on port %PORT% ...
echo [INFO] Local:   http://localhost:%PORT%/
echo [INFO] LAN:     use the Network URL printed by Vite (host 0.0.0.0)
echo.

call npm run dev -- --host 0.0.0.0 --port %PORT%
if errorlevel 1 (
  echo.
  echo [ERROR] Dev server exited with an error.
  pause
)

endlocal
