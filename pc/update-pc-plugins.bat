@echo off
rem Double-click this to update QuickChat and QuickCheck on PC (Equicord).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0update-pc-plugins.ps1" %*
echo.
pause
