@echo off
rem Ouvre la fenêtre "Installer une tablette" (sans l'icône du bureau).
start "" powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0installer-fenetre.ps1"
