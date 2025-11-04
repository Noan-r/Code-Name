@echo off
chcp 65001 >nul
echo ========================================
echo    Codenames Online - Serveur
echo ========================================
echo.
echo Demarrage du serveur...
echo.

REM Verifier si Node.js est installe
node --version >nul 2>&1
if errorlevel 1 (
    echo ERREUR: Node.js n'est pas installe !
    echo.
    echo Veuillez installer Node.js depuis : https://nodejs.org
    echo.
    pause
    exit /b 1
)

REM Verifier si les dependances sont installees
if not exist "node_modules" (
    echo Installation des dependances...
    npm install
    echo.
)

REM Demarrer le serveur
echo Lancement du serveur...
echo.
echo Le jeu sera accessible sur : http://localhost:3000
echo.
echo Appuyez sur Ctrl+C pour arreter le serveur
echo ========================================
echo.

npm start

pause
