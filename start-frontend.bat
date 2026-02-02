@echo off
setlocal
cd /d "%~dp0moyu-reader\reader-desktop"
if not exist node_modules (
  npm install
)
npm run dev
endlocal
