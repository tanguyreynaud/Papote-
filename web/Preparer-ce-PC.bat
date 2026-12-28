@echo off
rem Papote : prepare ce PC pour installer des tablettes (une seule fois, sans droits d'administrateur).
rem Telecharge installation/preparer-pc.ps1 et l'ouvre. Rien a taper.
title Papote
rem Rempli par Papote Admin au telechargement (web/js/installer-pc.js) : la suite s'affiche dans sa page.
set "LIEN="
echo.
echo   Papote prepare ce PC. Une fenetre va s'ouvrir.
echo.
powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Minimized -Command "$ErrorActionPreference='Stop'; [Net.ServicePointManager]::SecurityProtocol='Tls12'; $f=Join-Path $env:TEMP 'papote-preparer-pc.ps1'; Invoke-WebRequest -UseBasicParsing 'https://raw.githubusercontent.com/tanguyreynaud/Papote-/installation-pc/installation/preparer-pc.ps1' -OutFile $f; & $f -Lien $env:LIEN"
if errorlevel 1 (
  echo   Ce PC n'est pas encore pret. Verifiez internet, puis ouvrez de nouveau ce fichier.
  pause
)
