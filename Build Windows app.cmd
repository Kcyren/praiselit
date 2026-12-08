@echo off
rem Double-click to build release\Psalter-Windows.zip on this computer (see scripts\build-windows.ps1).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\build-windows.ps1"
echo.
pause
