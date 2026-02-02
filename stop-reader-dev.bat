@echo off
setlocal
taskkill /IM "java.exe" /F >nul 2>nul
taskkill /IM "node.exe" /F >nul 2>nul
taskkill /IM "electron.exe" /F >nul 2>nul
endlocal
