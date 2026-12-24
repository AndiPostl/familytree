@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"
title Familienchronik - Veroeffentlichen

rem ---------- Node.js suchen (wie in Start.cmd) ----------
set "APP_NODE="
where node >nul 2>nul && set "APP_NODE=node"
if not defined APP_NODE if exist "C:\Program Files\nodejs\node.exe" set "APP_NODE=C:\Program Files\nodejs\node.exe"
if not defined APP_NODE if exist "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" set "APP_NODE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if not defined APP_NODE if exist "%LOCALAPPDATA%\OpenAI\Codex\runtimes\cua_node\6a86821985684e13\bin\node.exe" set "APP_NODE=%LOCALAPPDATA%\OpenAI\Codex\runtimes\cua_node\6a86821985684e13\bin\node.exe"
if not defined APP_NODE (
  echo [FEHLER] Node.js wurde nicht gefunden.
  echo Bitte Node.js 22 oder neuer von https://nodejs.org installieren
  echo und diese Datei danach erneut starten.
  echo.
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

set "WRANGLER=node_modules\wrangler\bin\wrangler.js"
if not exist "%WRANGLER%" (
  echo [FEHLER] Der Ordner node_modules ist unvollstaendig.
  echo Bitte im Projektordner einmal diesen Befehl ausfuehren:
  echo   npx --yes pnpm@10 install --frozen-lockfile
  echo.
  pause
  exit /b 1
)

:menu
cls
echo ==========================================
echo   Familienchronik - Veroeffentlichen
echo ==========================================
echo.
echo   Der Reihe nach durchgehen. Schritt 1, 2 und 4
echo   sind nur einmal noetig, Schritt 3 bei jeder
echo   neuen Fassung.
echo.
echo   1  Bei Cloudflare anmelden
echo   2  Datenbank und Dateispeicher anlegen
echo   3  Bauen und veroeffentlichen
echo   4  Anmeldung mit Google einrichten
echo   5  Adressen der Anwendung anzeigen
echo   6  Eingabeaufforderung mit Node oeffnen
echo   7  Beenden
echo.
set "WAHL="
set /p "WAHL=Nummer eingeben und Enter druecken: "
if "%WAHL%"=="1" goto anmelden
if "%WAHL%"=="2" goto anlegen
if "%WAHL%"=="3" goto veroeffentlichen
if "%WAHL%"=="4" goto google
if "%WAHL%"=="5" goto anzeigen
if "%WAHL%"=="6" goto eingabe
if "%WAHL%"=="7" exit /b 0
goto menu

:anmelden
echo.
echo Es oeffnet sich der Browser. Dort mit dem Cloudflare-Konto
echo anmelden und den Zugriff bestaetigen.
echo.
"%APP_NODE%" "%WRANGLER%" login
echo.
pause
goto menu

:anlegen
echo.
echo Datenbank und Dateispeicher fuer die Urkunden werden angelegt,
echo falls es sie noch nicht gibt. Die ID der Datenbank wird von selbst
echo in deploy\wrangler.jsonc eingetragen.
echo.
"%APP_NODE%" "scripts\cloud-resources.mjs"
echo.
pause
goto menu

:veroeffentlichen
echo.
findstr /c:"HIER_DIE_D1_ID_EINTRAGEN" "deploy\wrangler.jsonc" >nul 2>nul
if not errorlevel 1 (
  echo [ABBRUCH] In deploy\wrangler.jsonc steht noch der Platzhalter
  echo HIER_DIE_D1_ID_EINTRAGEN. Bitte zuerst Schritt 2 erledigen.
  echo.
  pause
  goto menu
)
echo Die App wird gebaut ...
"%APP_NODE%" "scripts\stamp-version.mjs"
"%APP_NODE%" "node_modules\vinext\dist\cli.js" build
if errorlevel 1 (
  echo.
  echo [FEHLER] Der Build ist fehlgeschlagen. Nichts wurde veroeffentlicht.
  echo.
  pause
  goto menu
)
echo.
echo Die App wird veroeffentlicht ...
"%APP_NODE%" "%WRANGLER%" deploy --config deploy\wrangler.jsonc
if errorlevel 1 (
  echo.
  echo [FEHLER] Das Veroeffentlichen ist fehlgeschlagen.
) else (
  echo.
  echo Fertig. Die Adresse steht in der Ausgabe oben.
  echo.
  echo Solange die Anmeldung nicht eingerichtet ist ^(Punkt 4^), bleibt
  echo die App unter dieser Adresse fuer alle gesperrt.
)
echo.
pause
goto menu

:google
echo.
echo ==========================================
echo   Anmeldung mit Google einrichten
echo ==========================================
echo.
echo Vorher muss die App einmal veroeffentlicht sein (Punkt 3) -
echo ihre Adresse wird gleich gebraucht.
echo.
echo 1. Im Browser https://console.cloud.google.com/apis/credentials
echo    oeffnen und mit dem Google-Konto anmelden.
echo 2. Falls verlangt: ein Projekt anlegen und den Zustimmungsbildschirm
echo    ausfuellen (Typ "Extern", Name z. B. Familienchronik).
echo 3. "Anmeldedaten erstellen" - "OAuth-Client-ID" - Typ "Webanwendung".
echo 4. Unter "Autorisierte Weiterleitungs-URIs" eintragen:
echo.
echo       https://ADRESSE-DER-APP/api/auth/callback
echo.
echo    (ADRESSE-DER-APP ist die Adresse aus Punkt 3 bzw. Punkt 5.)
echo 5. Google zeigt danach eine Client-ID und einen Clientschluessel.
echo    Beide werden jetzt abgefragt und verschluesselt bei Cloudflare
echo    hinterlegt - sie stehen danach in keiner Datei.
echo.
set "WEITER="
set /p "WEITER=Liegen Client-ID und Clientschluessel bereit? (j/n): "
if /i not "%WEITER%"=="j" goto menu
echo.
echo --- Client-ID einfuegen und Enter druecken ---
"%APP_NODE%" "%WRANGLER%" secret put GOOGLE_CLIENT_ID --config deploy\wrangler.jsonc
if errorlevel 1 goto googlefehler
echo.
echo --- Clientschluessel einfuegen und Enter druecken ---
"%APP_NODE%" "%WRANGLER%" secret put GOOGLE_CLIENT_SECRET --config deploy\wrangler.jsonc
if errorlevel 1 goto googlefehler
echo.
echo Der Sitzungsschluessel signiert die Anmeldungen. Beim ersten
echo Einrichten muss er erzeugt werden. Ein neuer Schluessel meldet
echo alle angemeldeten Personen ab.
set "NEU="
set /p "NEU=Sitzungsschluessel jetzt erzeugen? (j/n): "
if /i not "%NEU%"=="j" goto googlefertig
rem Der Schluessel entsteht zufaellig und geht direkt an Cloudflare - er wird nirgends angezeigt.
"%APP_NODE%" -e "process.stdout.write(require('crypto').randomBytes(32).toString('base64url'))" | "%APP_NODE%" "%WRANGLER%" secret put SESSION_SECRET --config deploy\wrangler.jsonc
if errorlevel 1 goto googlefehler
:googlefertig
echo.
echo Administratoren duerfen aendern und schalten weitere Konten zum Lesen
echo frei. Ihre Google-Adressen werden als Geheimnis hinterlegt und stehen
echo in keiner Datei. Ohne Administratoren kann sich niemand anmelden.
set "ADMINS="
set /p "ADMINS=Administratoren jetzt festlegen? (j/n): "
if /i not "%ADMINS%"=="j" goto googleende
echo.
echo --- Google-Adressen der Administratoren, mit Komma getrennt, einfuegen und Enter druecken ---
"%APP_NODE%" "%WRANGLER%" secret put ADMIN_EMAILS --config deploy\wrangler.jsonc
if errorlevel 1 goto googlefehler
:googleende
echo.
echo Fertig. Die Administratoren schalten in der App unter
echo Einstellungen - Zugriff weitere Google-Konten zum Lesen frei.
echo.
pause
goto menu
:googlefehler
echo.
echo [FEHLER] Das Hinterlegen hat nicht geklappt. Ist die App schon
echo veroeffentlicht (Punkt 3) und die Anmeldung bei Cloudflare aktiv (Punkt 1)?
echo.
pause
goto menu

:anzeigen
echo.
"%APP_NODE%" "%WRANGLER%" deployments list --config deploy\wrangler.jsonc
echo.
pause
goto menu

:eingabe
rem Fuer "npx" braucht es ein Verzeichnis, in dem npx.cmd auch wirklich liegt.
set "NODE_DIR="
if exist "C:\Program Files\nodejs\npx.cmd" set "NODE_DIR=C:\Program Files\nodejs"
if not defined NODE_DIR for /d %%D in ("%LOCALAPPDATA%\OpenAI\Codex\runtimes\cua_node\*") do if exist "%%D\bin\npx.cmd" set "NODE_DIR=%%D\bin"
if not defined NODE_DIR (
  echo.
  echo In dieser Installation gibt es kein npx. Die Befehle aus der README
  echo funktionieren hier trotzdem, nur mit anderem Anfang:
  echo.
  echo   statt   npx wrangler whoami
  echo   dann    node node_modules\wrangler\bin\wrangler.js whoami
  echo.
  echo Bequemer ist es, Node.js von https://nodejs.org zu installieren.
  echo Danach funktioniert npx ueberall.
  echo.
  pause
  goto menu
)
setlocal
set "PATH=%NODE_DIR%;%PATH%"
echo.
echo Es oeffnet sich ein zweites Fenster, in dem node und npx bereitstehen.
start "Familienchronik - Befehle" cmd /k echo Node ist bereit. Beispiel: npx wrangler whoami
endlocal
goto menu
