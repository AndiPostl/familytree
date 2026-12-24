@echo off
setlocal
cd /d "%~dp0"
title Familienchronik - Tests

set "APP_NODE="
where node >nul 2>nul && set "APP_NODE=node"
if not defined APP_NODE if exist "C:\Program Files\nodejs\node.exe" set "APP_NODE=C:\Program Files\nodejs\node.exe"
if not defined APP_NODE if exist "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" set "APP_NODE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if not defined APP_NODE (
  echo [FEHLER] Node.js wurde nicht gefunden.
  pause
  exit /b 1
)

rem ---------- Node.js-Version pruefen (mindestens 22.13) ----------
set "NODE_VER=unbekannt"
for /f "delims=" %%V in ('""%APP_NODE%" -v" 2^>nul') do set "NODE_VER=%%V"
"%APP_NODE%" -e "var v=process.versions.node.split('.').map(Number);process.exit(v[0]>22||(v[0]==22&&v[1]>=13)?0:1)" >nul 2>nul
if errorlevel 1 (
  echo [FEHLER] Node.js ist zu alt: gefunden %NODE_VER%, benoetigt wird 22.13 oder neuer.
  echo Bitte die aktuelle Version von https://nodejs.org installieren
  echo oder in PowerShell:  winget install OpenJS.NodeJS
  echo Danach ein neues Fenster oeffnen und diese Datei erneut starten.
  echo.
  pause
  exit /b 1
)

echo Tests werden uebersetzt ...
"%APP_NODE%" "node_modules\typescript\bin\tsc" -p tsconfig.test.json
if errorlevel 1 (
  echo [FEHLER] Die Tests liessen sich nicht uebersetzen.
  pause
  exit /b 1
)
echo.
"%APP_NODE%" tests/run.mjs
set "RESULT=%ERRORLEVEL%"
echo.
if "%RESULT%"=="0" (echo Alle Tests bestanden.) else (echo [FEHLER] Es sind Tests fehlgeschlagen.)
pause
exit /b %RESULT%
