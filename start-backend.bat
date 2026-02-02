@echo off
setlocal
cd /d "%~dp0moyu-reader\reader-backend"
.\gradlew.bat bootRun
endlocal
