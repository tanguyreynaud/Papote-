@echo off
rem Remise a zero avant le lancement (voir remise-a-zero-lancement.js). Sans --oui : essai a blanc, rien ne change.
cd /d "%~dp0"
if not exist node_modules\firebase-admin (
  echo Installation de firebase-admin...
  call npm install --silent || exit /b 1
)
if not exist ..\stripe\node_modules\stripe (
  echo Installation de stripe...
  pushd ..\stripe
  call npm install --silent || exit /b 1
  popd
)
node remise-a-zero-lancement.js %*
pause
