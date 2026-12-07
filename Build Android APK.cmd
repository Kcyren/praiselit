@echo off
rem Double-click to build Psalter-android.apk on this computer (see scripts\build-apk.ps1).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\build-apk.ps1"
echo.
pause
