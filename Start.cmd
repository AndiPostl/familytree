@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"
title Stammbaum-App

set "PORT=3000"

echo ==========================================
echo   Stammbaum-App (Familienchronik)
echo ==========================================
echo.

rem ---------- 1. Node.js suchen ----------
set "APP_NODE="
where node >nul 2>nul && set "APP_NODE=node"
if not defined APP_NODE if exist "C:\Program Files\nodejs\node.exe" set "APP_NODE=C:\Program Files\nodejs\node.exe"
if not defined APP_NODE if exist "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" set "APP_NODE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if not defined APP_NODE (
  echo [FEHLER] Node.js wurde nicht gefunden.
  echo Bitte Node.js 22 oder neuer von https://nodejs.org installieren
  echo und diese Datei danach erneut starten.
  echo.
  pause
  exit /b 1
)

rem ---------- 1b. Node.js-Version pruefen (mindestens 22.13) ----------
set "NODE_VER=unbekannt"
for /f "delims=" %%V in ('""%APP_NODE%" -v" 2^>nul') do set "NODE_VER=%%V"
"%APP_NODE%" -e "var v=process.versions.node.split('.').map(Number);process.exit(v[0]>22||(v[0]==22&&v[1]>=13)?0:1)" >nul 2>nul
if errorlevel 1 (
  echo [FEHLER] Node.js ist zu alt: gefunden !NODE_VER!, benoetigt wird 22.13 oder neuer.
  echo Bitte die aktuelle Version von https://nodejs.org installieren
  echo oder in PowerShell:  winget install OpenJS.NodeJS
  echo Danach ein neues Fenster oeffnen und diese Datei erneut starten.
  echo.
  pause
  exit /b 1
)
echo Node.js !NODE_VER! gefunden.

rem ---------- 2. Abhaengigkeiten pruefen ----------
if not exist "node_modules\vinext\dist\cli.js" (
  echo [FEHLER] Der Ordner node_modules ist unvollstaendig.
  echo Bitte im Projektordner einmal diesen Befehl ausfuehren:
  echo   npx --yes pnpm@10 install --frozen-lockfile
  echo.
  pause
  exit /b 1
)

rem ---------- 3. Port pruefen ----------
powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort %PORT% -State Listen -ErrorAction SilentlyContinue) { exit 1 }" >nul 2>nul
if errorlevel 1 (
  echo [HINWEIS] Port %PORT% ist bereits belegt.
  echo Vermutlich laeuft die App schon. Ich oeffne http://localhost:%PORT%
  echo Zum Neustarten das andere Fenster schliessen und diese Datei erneut starten.
  echo.
  start "" "http://localhost:%PORT%"
  pause
  exit /b 0
)

rem ---------- 4. Alte Sperrdateien entfernen ----------
if exist ".vinext\dev\lock.json" del /q ".vinext\dev\lock.json" >nul 2>nul
if exist ".wrangler\registry" rd /s /q ".wrangler\registry" >nul 2>nul

rem ---------- 5. Umgebung ----------
set "WRANGLER_WRITE_LOGS=false"
set "WRANGLER_LOG_PATH=.wrangler\logs"
set "MINIFLARE_REGISTRY_PATH=.wrangler\registry"

rem ---------- 6. Build, wenn er fehlt oder der Quelltext sich geaendert hat ----------
rem Gestartet wird die fertig gebaute App - sie laedt um ein Vielfaches schneller als der
rem Entwicklungsserver. "Start.cmd dev" startet stattdessen den Entwicklungsserver.
set "APP_MODE=fertig"
if /i "%~1"=="dev" set "APP_MODE=dev"
rem Der Versionsstempel in der Kopfzeile folgt der juengsten Aenderung am Quelltext.
"%APP_NODE%" "scripts\stamp-version.mjs" >nul
"%APP_NODE%" "scripts\needs-build.mjs"
if errorlevel 1 (
  echo Die App wird vorbereitet, das dauert einen Moment ...
  "%APP_NODE%" "node_modules\vinext\dist\cli.js" build >"%TEMP%\stammbaum-build.log" 2>&1
  if errorlevel 1 (
    echo.
    echo [FEHLER] Der Build ist fehlgeschlagen.
    echo Meldung:
    type "%TEMP%\stammbaum-build.log"
    echo.
    pause
    exit /b 1
  )
  "%APP_NODE%" "scripts\needs-build.mjs" --mark
)

rem ---------- 6b. Sicherungskopie des Datenstands ----------
rem Datenbank und Urkunden liegen in .wrangler\state. Vor jedem Start wandert eine Kopie
rem in den Ordner Sicherungen, wenn sich seit der letzten etwas geaendert hat.
"%APP_NODE%" "scripts\backup-state.mjs"

rem ---------- 7. Lokale Datenbank ----------
echo Datenbank wird geprueft ...
"%APP_NODE%" "node_modules\wrangler\bin\wrangler.js" d1 execute site-creator-d1 --local --config wrangler.local.json --file db/schema.sql >"%TEMP%\stammbaum-db.log" 2>&1
if errorlevel 1 (
  echo.
  echo [FEHLER] Die lokale Datenbank konnte nicht vorbereitet werden.
  echo Meldung:
  type "%TEMP%\stammbaum-db.log"
  echo.
  pause
  exit /b 1
)

rem ---------- 8. Starten ----------
rem STAMMBAUM_NO_BROWSER=1 unterdrueckt das Oeffnen des Browsers (fuer automatische Tests).
if not defined STAMMBAUM_NO_BROWSER start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 5; Start-Process 'http://localhost:%PORT%'"
echo.
echo Die App laeuft gleich unter http://localhost:%PORT%
echo Der Browser oeffnet sich automatisch.
echo.
echo Zum Beenden dieses Fenster schliessen oder Strg+C druecken.
echo.
if "%APP_MODE%"=="dev" (
  "%APP_NODE%" "node_modules\vinext\dist\cli.js" dev --port %PORT%
) else (
  rem Ein optionales API-Token aus .dev.vars gilt auch fuer die gebaute App.
  if exist "dist\server\.dev.vars" del /q "dist\server\.dev.vars" >nul 2>nul
  if exist ".dev.vars" copy /y ".dev.vars" "dist\server\.dev.vars" >nul
  "%APP_NODE%" "node_modules\wrangler\bin\wrangler.js" dev --config "dist\server\wrangler.json" --port %PORT% --persist-to ".wrangler\state" --show-interactive-dev-session=false
)

echo.
echo Die App wurde beendet.
pause
