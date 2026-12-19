@echo off
rem Fichiers Storage des familles qui ne servent plus (envois supprimés avant le 19/12). LECTURE SEULE.
rem   fichiers-orphelins.bat
cd /d "%~dp0"
if not exist node_modules\firebase-admin (
  echo Installation de firebase-admin...
  call npm install --silent || exit /b 1
)
node fichiers-orphelins.js %*
pause
