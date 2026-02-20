@echo off
echo ========================================
echo   CHOPPED MEAT - Video Editor Setup
echo ========================================
echo.

:: Check Node.js
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [FEHLER] Node.js ist nicht installiert!
    echo.
    echo Bitte Node.js herunterladen und installieren:
    echo   https://nodejs.org/
    echo.
    echo Nach der Installation dieses Script erneut ausfuehren.
    pause
    exit /b 1
)

echo [OK] Node.js gefunden: 
node --version
echo.

:: Install dependencies
echo Installiere Abhaengigkeiten (dies kann einige Minuten dauern)...
echo.
call npm install

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo [FEHLER] npm install fehlgeschlagen.
    echo Bitte Internetverbindung pruefen und erneut versuchen.
    pause
    exit /b 1
)

echo.
echo ========================================
echo   Installation abgeschlossen!
echo ========================================
echo.
echo Starten mit:  npm start
echo   oder:       Doppelklick auf START.bat
echo.

:: Create start script
echo @echo off > START.bat
echo cd /d "%%~dp0" >> START.bat
echo npm start >> START.bat

echo [OK] START.bat erstellt.
echo.
pause
