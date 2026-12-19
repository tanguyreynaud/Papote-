@echo off
rem Badge « stockage » sur tous les comptes membres. Sans --oui : essai à blanc.
rem   poser-badges.bat        : essai à blanc
rem   poser-badges.bat --oui  : écrit les badges
cd /d "%~dp0"
if not exist node_modules\firebase-admin (
  echo Installation de firebase-admin...
  call npm install --silent || exit /b 1
)
node poser-badges.js %*
pause
