@echo off
title Psalter Hub
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Node.js is not installed yet.
  echo Install the free "LTS" version from https://nodejs.org  ^(one time only^), then double-click this file again.
  echo.
  start https://nodejs.org
  pause
  exit /b 1
)
node hub.mjs
pause
