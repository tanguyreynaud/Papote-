# Crée une fois pour toutes l'icône « Installer une tablette » sur le bureau (23/12).
# Double-cliquer sur creer-raccourci-bureau.bat. Relancer ne fait que la remettre à jour.
# -Silencieux : appelé par « Préparer ce PC » (preparer-pc.ps1), sans rien demander.
param([switch]$Silencieux)
$ErrorActionPreference = 'Stop'
$bureau = [Environment]::GetFolderPath('Desktop')
$lien = Join-Path $bureau 'Installer une tablette.lnk'
$ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$s = (New-Object -ComObject WScript.Shell).CreateShortcut($lien)
$s.TargetPath = $ps
$s.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$(Join-Path $PSScriptRoot 'installer-fenetre.ps1')`""
$s.WorkingDirectory = $PSScriptRoot
$s.IconLocation = (Join-Path $PSScriptRoot 'fenetre\papote-installer.ico')
$s.Description = 'Installer une tablette Papote'
$s.WindowStyle = 7
$s.Save()
# Papote Admin (sur ce PC) sait ensuite ouvrir l'installation tout seul (28/12).
. (Join-Path $PSScriptRoot 'lien-admin.ps1')
Relier-PapoteAdmin
Write-Host "Icône posée sur le bureau : « Installer une tablette »." -ForegroundColor Green
Write-Host "Papote Admin est relié à ce PC : « Stocks et envois », puis « J'installe une tablette »." -ForegroundColor Green
if (-not $Silencieux) { Read-Host "`nAppuyez sur Entrée pour fermer" | Out-Null }
