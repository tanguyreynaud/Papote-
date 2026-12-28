@echo off
rem Ouvre la fenêtre "Installer une tablette" (sans passer par Papote Admin).
start "" powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0installer-fenetre.ps1"
