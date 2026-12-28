# Lien entre Papote Admin et ce PC (28/12) : l'adresse « papote-installer: », que Papote Admin ouvre quand on touche
# « Installer une tablette ». Chargé par installer-fenetre.ps1 et creer-raccourci-bureau.ps1 : ouvrir l'icône du bureau
# une seule fois suffit, ensuite tout part de Papote Admin.
# Écrit pour ce compte Windows seulement (HKCU), sans droits d'administrateur. Le navigateur demande toujours avant d'ouvrir.
# Windows ne lance que ouvrir-depuis-admin.ps1, qui n'accepte qu'un numéro de port et un jeton.
function Relier-PapoteAdmin {
    param([string]$Racine = 'HKCU:\Software\Classes\papote-installer')
    $script = Join-Path $PSScriptRoot 'ouvrir-depuis-admin.ps1'
    $ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
    $commande = "`"$ps`" -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`" `"%1`""
    $ouvrir = Join-Path $Racine 'shell\open'
    New-Item -Path (Join-Path $ouvrir 'command') -Force | Out-Null
    Set-Item -Path $Racine -Value 'URL:Installer une tablette Papote'
    New-ItemProperty -Path $Racine -Name 'URL Protocol' -Value '' -Force | Out-Null
    # Nom montré par le navigateur dans « Ouvrir … ? » (sinon « Windows PowerShell »).
    New-ItemProperty -Path $ouvrir -Name 'FriendlyAppName' -Value 'Installer une tablette Papote' -Force | Out-Null
    Set-Item -Path (Join-Path $ouvrir 'command') -Value $commande
}
