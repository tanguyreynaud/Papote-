@echo off
rem Double-cliquer une fois : pose l'icône "Installer une tablette" sur le bureau.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0creer-raccourci-bureau.ps1"
