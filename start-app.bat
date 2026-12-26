@echo off
setlocal
title PulseAttend Attendance App

where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] Node.js 18+ is not installed or not in PATH.
  echo Install Node.js LTS from https://nodejs.org/ and re-run this script.
  pause
  exit /b 1
)

if "%NODE_ENV%"=="" set NODE_ENV=production
echo Starting PulseAttend in %NODE_ENV% mode on http://localhost:3000 ...
node "%~dp0server.js"
pause
