@echo off
setlocal
title Ssetti Motors Website
cd /d "%~dp0"

set "OPEN_BROWSER=1"
if /i "%~1"=="nobrowser" set "OPEN_BROWSER=0"

curl.exe -s -m 2 http://localhost:3000/api/health >nul 2>&1
if not errorlevel 1 (
  echo Ssetti Motors is already running at http://localhost:3000
  if "%OPEN_BROWSER%"=="1" start "" "http://localhost:3000"
  exit /b 0
)

echo Starting Ssetti Motors...
echo.
echo   Website: http://localhost:3000
echo   Admin:   http://localhost:3000/#/admin
echo.
echo Keep this window open while using the website. Closing it stops the site.
echo.
if "%OPEN_BROWSER%"=="1" start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 2; Start-Process 'http://localhost:3000'"
call npm start
if errorlevel 1 (
  echo.
  echo Could not start Ssetti Motors. Make sure Node.js is installed and run "npm install" once in this folder.
  pause
)
