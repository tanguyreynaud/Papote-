# Remet une tablette Papote à l'état usine, pour la rendre au fournisseur.
# Utilisation : double-cliquer sur remettre-a-zero.bat (tablette branchée en USB, débogage USB activé).
#   -Serial XXXX pour choisir la tablette si plusieurs appareils sont branchés.
# La tablette quitte sa famille, puis Android efface tout (comme Paramètres > Réinitialiser) :
# photos, comptes, wifi, Papote. Elle redémarre sur l'écran de première configuration.
# Garde-fou : le n° de série est à retaper.
# Ouvert aussi par la fenêtre du PC, donc depuis Papote Admin (« Effacer une tablette rendue », 28/12) : mêmes gestes, sans
# rien taper. Le n° de série retapé y est remplacé par le stock : une tablette à un client ou réservée n'est jamais
# effacée, et un stock injoignable arrête tout.
param(
    [string]$Serial
)

$ErrorActionPreference = 'Stop'
$Package = 'com.papote.tablette'
$Apk = Join-Path $PSScriptRoot 'Papote.apk'
# Première version de Papote qui sait se remettre à l'état usine.
$VersionMini = 67

function Say($text, $color = 'Gray') { Write-Host $text -ForegroundColor $color }
# Fenêtre du PC (fenetre-liaison.ps1) : sans elle, rien ne change.
. (Join-Path $PSScriptRoot 'fenetre-liaison.ps1')
function Fail($text) {
    Say "`n$text" 'Red'
    Signaler-Fin $false @("$text".Trim())
    if (-not $script:Fenetre) { Read-Host "`nAppuyez sur Entrée pour fermer" }
    exit 1
}
trap {
    Say "`nArrêt sur une erreur imprévue : $($_.Exception.Message)" 'Red'
    Signaler-Fin $false @("Arrêt sur une erreur imprévue : $($_.Exception.Message). Vérifiez le câble, puis réessayez.")
    if (-not $script:Fenetre) { Read-Host "`nAppuyez sur Entrée pour fermer" }
    exit 1
}

function Find-Adb {
    $cmd = Get-Command adb -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($cmd -and $cmd.Path) { return $cmd.Path }
    $candidates = @(
        (Join-Path $PSScriptRoot 'platform-tools\adb.exe'),
        "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe",
        'C:\Android\Sdk\platform-tools\adb.exe',
        "$env:LOCALAPPDATA\Flutter\platform-tools\adb.exe"
    )
    foreach ($c in $candidates) { if (Test-Path $c) { return $c } }
    return $null
}

function Adb {
    $old = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $out = & $script:AdbExe @args 2>&1 | ForEach-Object { "$_" }
    $ErrorActionPreference = $old
    return ($out -join "`n").Trim()
}

Say "=== Remise à l'état usine d'une tablette Papote ===`n" 'Cyan'

$script:AdbExe = Find-Adb
if (-not $script:AdbExe) { Fail 'ADB est introuvable (voir installer-tablette.ps1).' }

# 1. Une seule tablette branchée et autorisée
Adb start-server | Out-Null
if ($Serial) { $env:ANDROID_SERIAL = $Serial }
# Dans la fenêtre, on attend la tablette (5 minutes au plus). Seul un appareil où Papote est installé compte : un téléphone
# branché en même temps est ignoré, jamais touché.
Signaler-Etape 2
$limite = (Get-Date).AddMinutes(5)
$dite = ''
while ($true) {
    $lines = (Adb devices) -split "`n" | Select-Object -Skip 1 | Where-Object { $_.Trim() }
    if ($Serial) { $lines = @($lines | Where-Object { $_ -match "^$([regex]::Escape($Serial))\s" }) }
    $branches = @($lines | Where-Object { $_ -match "`tdevice$" } | ForEach-Object { ($_ -split '\s+')[0] })
    $ready = @($branches | Where-Object { (Adb -s $_ shell pm list packages $Package) -match [regex]::Escape($Package) })
    if ($ready.Count -eq 1) { break }
    if ($ready.Count -gt 1) { Fail 'Plusieurs tablettes sont branchées. Ne laissez que celle à remettre à zéro.' }
    $attente = if ($lines -match 'unauthorized') { 'Sur la tablette, acceptez « Autoriser le débogage USB ? ».' }
        elseif ($branches.Count) { 'L''appareil branché n''a pas Papote : ce n''est pas une tablette à effacer, ou elle l''est déjà.' }
        else { 'En attente de la tablette : allumez-la et branchez-la au PC.' }
    if (-not $script:Fenetre -or (Get-Date) -gt $limite) { Fail $attente }
    if ($attente -ne $dite) { Say $attente 'Yellow'; $dite = $attente }
    Start-Sleep -Seconds 2
}
$env:ANDROID_SERIAL = $ready[0]
$serie = (Adb shell getprop ro.serialno).Trim()
$model = Adb shell getprop ro.product.model
Say "Tablette branchée : $model, n° de série $serie" 'Green'

# 2. Papote doit être propriétaire de l'appareil, et assez récent
$owner = Adb shell dumpsys device_policy
if ($owner -notmatch "Device Owner[\s\S]*?$([regex]::Escape($Package))") {
    Fail "Papote n'est pas en mode kiosque sur cette tablette : faites la remise à zéro à la main (Paramètres > Système > Réinitialiser)."
}
$code = 0
if ((Adb shell dumpsys package $Package) -match 'versionCode=(\d+)') { $code = [int]$Matches[1] }
if ($code -lt $VersionMini) {
    if (-not (Test-Path $Apk)) { Fail "Fichier introuvable : $Apk" }
    Say "Mise à jour de Papote (version $code) pour pouvoir remettre la tablette à zéro…"
    $res = Adb install -r $Apk
    if ($res -notmatch 'Success') { Fail "La mise à jour a échoué :`n$res" }
    Start-Sleep -Seconds 8
}

# 3. Confirmation : le bouton rouge de la fenêtre, ou le n° de série à retaper
Say "`nATTENTION : tout sera effacé sur cette tablette (famille, photos, wifi, Papote)." 'Yellow'
Say 'Elle repartira comme sortie du carton. Cette opération ne peut pas être annulée.' 'Yellow'
$ref = ''
if ($script:Fenetre) {
    # Le stock dit si cette tablette peut être effacée. Pas de réponse : on n'efface pas.
    $outilStock = Join-Path $PSScriptRoot '..\outils\gestion\preparer-tablette.js'
    # Avec 'Stop', PowerShell 5.1 prendrait un simple avertissement de node pour une erreur.
    $oldPref = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $dit = try { "$(& node $outilStock --serie $serie --effacer 2>$null | Where-Object { $_ -match '^(FICHE|INCONNUE|BLOQUE)' } | Select-Object -First 1)" } catch { '' }
    $ErrorActionPreference = $oldPref
    if (-not $dit) { Fail 'Le stock de Papote Admin ne répond pas : impossible de vérifier que cette tablette n''est à aucun client. Vérifiez internet, puis réessayez.' }
    $champs = $dit -split "`t"
    if ($champs[0] -eq 'BLOQUE') { Fail $champs[1] }
    if ($champs[0] -eq 'FICHE') { $ref = $champs[1] }
    $nom = if ($ref) { $ref } else { 'cette tablette (absente du stock)' }
    Say 'Photos, famille, Wi-Fi : tout disparaît, sans retour possible.' 'Yellow'
    $r = Demander 'effacer' "Effacer $nom ?" @(@{ v = 'N'; x = 'Arrêter' }, @{ v = 'O'; x = 'Tout effacer' })
    if ($r -ne 'O') { Fail 'Arrêté : rien n''a été effacé.' }
} else {
    $typed = (Read-Host "`nPour confirmer, tapez le n° de série de la tablette ($serie)").Trim()
    if ($typed -ne $serie) { Fail 'N° de série différent : rien n''a été fait.' }
}
Signaler-Etape 3

# Sa clé App Check est retirée (la tablette effacée ne doit plus pouvoir obtenir de jeton).
$outilCle = Join-Path $PSScriptRoot '..\outils\admin\cle-tablette.js'
if (Test-Path $outilCle) {
    $oldPref = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try { & node $outilCle --retirer $serie 2>$null | Out-Null } catch { } finally { $ErrorActionPreference = $oldPref }
}

# 4. Papote quitte la famille puis demande à Android d'effacer la tablette.
#    Un code à usage unique est écrit dans les réglages d'Android (seul le câble peut le faire),
#    puis envoyé à Papote : il n'efface que si les deux sont identiques.
Say "`nRemise à l'état usine en cours…"
# Le droit d'effacer (« wipe-data ») n'est pris en compte qu'à l'activation du mode kiosque :
# on le désactive puis le réactive pour que la version installée l'obtienne.
Adb shell am start -n "$Package/.MainActivity" --ez remove_owner true | Out-Null
Start-Sleep -Seconds 4
$owner = Adb shell dpm set-device-owner "$Package/.AdminReceiver"
if ($owner -notmatch 'Success') { Say "Réactivation du mode kiosque : $owner" 'DarkGray' }
Start-Sleep -Seconds 2
$jeton = -join ((48..57) + (97..122) | Get-Random -Count 24 | ForEach-Object { [char]$_ })
Adb logcat -c | Out-Null
Adb shell settings put global papote_usine $jeton | Out-Null
Adb shell am start -n "$Package/.MainActivity" --es usine $jeton | Out-Null
# Elle s'efface et redémarre : elle disparaît du câble. « error: device … not found » contient aussi le mot « device » :
# seule la réponse exacte « device » veut dire qu'elle est toujours là (28/12 : un effacement réussi était annoncé raté).
for ($i = 0; $i -lt 15; $i++) {
    Start-Sleep -Seconds 3
    $still = (Adb get-state) -match '(?m)^device\s*$'
    if (-not $still) { break }
}
if ($still) {
    Adb shell settings delete global papote_usine | Out-Null
    $journal = (Adb logcat -d -s PapoteJournal) -split "`n" | Where-Object { $_ -match 'usine' }
    if ($journal) { Say "`nJournal de la tablette :" 'Yellow'; $journal | ForEach-Object { Say "  $_" 'Yellow' } }
    Say "`nLa tablette n'a pas redémarré. Faites-le à la main :" 'Yellow'
    Say 'Paramètres > Système > Réinitialiser > Effacer toutes les données.' 'Yellow'
    Signaler-Fin $false @('La tablette n''a pas redémarré : elle n''est pas effacée. Réessayez.')
    if ($script:Fenetre) { exit 1 }
} else {
    Say 'La tablette s''efface et redémarre. Vous pouvez la débrancher quand elle affiche l''écran de bienvenue d''Android.' 'Green'
    Signaler-Fin $true @() $ref
}
Say "`n=== Terminé ===" 'Cyan'
if (-not $script:Fenetre) { Read-Host "`nAppuyez sur Entrée pour fermer" }