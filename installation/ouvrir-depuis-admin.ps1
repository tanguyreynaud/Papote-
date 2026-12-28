# Ouvert par Windows quand Papote Admin appelle « papote-installer:<port>/<jeton> » (28/12, voir lien-admin.ps1).
# N'importe quel site peut essayer d'ouvrir cette adresse : rien d'autre qu'un port et un jeton n'est accepté, aucune
# option ne passe, et la page servie ne s'affiche que dans Papote Admin (installer-fenetre.ps1, frame-ancestors).
param([string]$Lien)
if ("$Lien" -cnotmatch '^papote-installer:(\d{5})/([0-9a-f]{32})/?$') { exit 1 }
$port = [int]$Matches[1]
$jeton = $Matches[2]
if ($port -lt 20000 -or $port -gt 45000) { exit 1 }
& (Join-Path $PSScriptRoot 'installer-fenetre.ps1') -Port $port -Jeton $jeton -DansAdmin
