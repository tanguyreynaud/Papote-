# Mise à jour du moteur des pages (Android System WebView) : c'est lui qui dessine tout l'écran de Papote.
# Une tablette neuve arrive avec celui de l'usine (127 sur les Blackview Tab 60, été 2024), et il ne se met plus
# jamais à jour ensuite : le Play Store est coupé par economie-donnees.ps1 et aucun compte Google n'est gardé.
# Vu le 06/12 sur T-003 : un plantage du moteur (Papote s'est relancée seule). Décidé le 07/12 : mise à jour à
# chaque installation, EN WI-FI (≈ 80 à 100 Mo, jamais sur la carte SIM).
# D'abord la copie faite sur la tablette d'atelier (moteur-pages-atelier.ps1, 17/12) : aucun compte Google.
# Sans copie, il faut un compte Google le temps de la mise à jour : la personne qui installe se connecte, met à jour, puis
# retire le compte (sinon le mode kiosque refuse de s'activer). Le script ouvre chaque écran et vérifie.
# Lancé par installer-tablette.ps1 AVANT economie-donnees.ps1 ; seul : .\maj-moteur-pages.ps1 [-Serial X] [-Oui]
param(
    [string]$Serial,
    # -Oui : installation sans question (rien n'est demandé, la mise à jour est seulement signalée si elle manque)
    [switch]$Oui
)

$ErrorActionPreference = 'Stop'
$WebView = 'com.google.android.webview'
# Version minimale acceptée (Chrome/WebView 150 = juin 2026). À remonter de temps en temps.
$Minimum = 150
function Say($text, $color = 'Gray') { Write-Host $text -ForegroundColor $color }
# Fenêtre « Installer une tablette » (23/12) : sans elle, rien ne change (voir fenetre-liaison.ps1).
. (Join-Path $PSScriptRoot 'fenetre-liaison.ps1')
if (-not $script:AdbExe) {
    # Mêmes endroits que installer-tablette.ps1 (Find-Adb) : lancé seul, adb n'est pas toujours dans le PATH.
    $cmd = Get-Command adb -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    $script:AdbExe = if ($cmd) { $cmd.Path } else {
        @((Join-Path $PSScriptRoot 'platform-tools\adb.exe'), "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe",
          'C:\Android\Sdk\platform-tools\adb.exe') | Where-Object { Test-Path $_ } | Select-Object -First 1
    }
    if (-not $script:AdbExe) { Say 'adb introuvable : mise à jour du moteur des pages non faite.' 'Red'; return }
}
if ($Serial) { $env:ANDROID_SERIAL = $Serial }
function Adb {
    $old = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $out = & $script:AdbExe @args 2>&1 | ForEach-Object { "$_" }
    $ErrorActionPreference = $old
    return ($out -join "`n").Trim()
}
function Version {
    $v = [regex]::Match((Adb shell dumpsys package $WebView), 'versionName=([0-9.]+)').Groups[1].Value
    return $v
}
function Majeure($v) { if ($v -match '^(\d+)') { return [int]$Matches[1] } else { return 0 } }
function EnWifi { return (Adb shell cmd wifi status) -match 'connected to' }
function Comptes { return [regex]::Matches((Adb shell dumpsys account), 'Account \{name=').Count }
# Carte SIM dans la tablette (même bloquée par un code PIN) : un état par emplacement, séparés par des virgules.
function SimDedans {
    $etats = @("$(Adb shell getprop gsm.sim.state)" -split ',' | ForEach-Object { $_.Trim() })
    return [bool]($etats | Where-Object { $_ -match '^(READY|LOADED|PIN_REQUIRED|PUK_REQUIRED|NETWORK_LOCKED)$' })
}

$avant = Version
if (-not $avant) { Say 'Moteur des pages (WebView) introuvable : rien à faire.' 'Yellow'; return }
if ((Majeure $avant) -ge $Minimum) { Say "Moteur des pages à jour (version $avant)." 'Green'; return }

Say "`nMoteur des pages trop ancien (version $avant) : mise à jour en Wi-Fi, environ 5 minutes." 'Cyan'
# Mode kiosque déjà actif (tablette déjà installée) : le Play Store ne peut pas s'afficher par-dessus Papote.
if ((Adb shell dpm list-owners) -match 'com\.papote\.tablette.*DeviceOwner') {
    Say 'La tablette est déjà en mode kiosque : la mise à jour du moteur se fait pendant l''installation, avant le kiosque. Rien n''est changé.' 'Yellow'
    return
}
# 0. Moteur copié depuis la tablette d'atelier (moteur-pages-atelier.ps1, 17/12) : posé sans compte Google ni
#    Play Store ni internet. Seulement une copie du même type de processeur, assez récente et plus récente que celui
#    de la tablette ; Android refuse lui-même un fichier qui ne serait pas signé par Google.
$abiTablette = "$(Adb shell getprop ro.product.cpu.abi)".Trim()
$copies = @(Get-ChildItem (Join-Path $PSScriptRoot 'moteur-pages') -Directory -ErrorAction SilentlyContinue | ForEach-Object {
    $info = Join-Path $_.FullName 'moteur.txt'
    if (-not (Test-Path $info)) { return }
    $t = Get-Content $info -Raw
    $v = [regex]::Match($t, 'version=([0-9.]+)').Groups[1].Value
    $a = [regex]::Match($t, 'abi=(\S+)').Groups[1].Value
    $apks = @(Get-ChildItem $_.FullName -Filter *.apk)
    if ($v -and $apks.Count -and $a -eq $abiTablette -and (Majeure $v) -ge $Minimum) {
        [pscustomobject]@{ Version = $v; Apks = $apks; Cle = [version]((@($v -split '\.') + @('0', '0', '0'))[0..3] -join '.') }
    }
} | Sort-Object Cle -Descending)
foreach ($copie in $copies) {
    Say "Moteur des pages copié depuis la tablette d'atelier : $($copie.Version), posé sans compte Google…" 'Cyan'
    $fichiers = @($copie.Apks | ForEach-Object { $_.FullName })
    $res = if ($fichiers.Count -gt 1) { Adb install-multiple -r @fichiers } else { Adb install -r $fichiers[0] }
    $apres = Version
    if ((Majeure $apres) -ge $Minimum) { Say "Moteur des pages mis à jour : $avant → $apres." 'Green'; return }
    Say "Copie $($copie.Version) refusée par la tablette ($res)." 'Yellow'
}
if (-not $copies.Count) {
    Say 'Aucune copie du moteur des pages sur ce PC (moteur-pages-atelier.ps1, tablette d''atelier sans carte SIM).' 'DarkGray'
}

if ($Oui) { Say 'Mode sans question : mise à jour NON faite, à refaire avec .\maj-moteur-pages.ps1 avant l''envoi.' 'Yellow'; return }

# 1. Wi-Fi obligatoire (jamais sur la carte SIM : 80 à 100 Mo).
while (-not (EnWifi)) {
    Adb shell am start -a android.settings.WIFI_SETTINGS | Out-Null
    Say 'La tablette n''est pas en Wi-Fi. Connectez-la au Wi-Fi sur l''écran ouvert, puis appuyez sur Entrée (ou tapez « passer »).' 'Yellow'
    if ((Demander 'moteur-wifi' 'Connectez la tablette au Wi-Fi sur l''écran ouvert.' @(@{ v = ''; x = 'C''est fait' }, @{ v = 'passer'; x = 'Passer cette mise à jour' })) -eq 'passer') { Say 'Mise à jour du moteur passée : à refaire avant l''envoi.' 'Yellow'; return }
}
# 2. JAMAIS de compte Google avec une carte SIM dans la tablette (17/12). Android rattache tout seul le numéro de la
#    SIM au compte connecté (« Vérifier automatiquement les numéros »), et Google le garde même après le retrait du
#    compte : le bouton vidéo de l'appli Téléphone d'un proche (Google Meet) faisait alors sonner le téléphone de la
#    personne qui avait installé la tablette (T-003, 17/12). La carte est retirée le temps de la mise à jour.
$simRetiree = $false
while (SimDedans) {
    $simRetiree = $true
    Say ('Retirez la carte SIM de la tablette avant de vous connecter avec un compte Google : sinon son numéro reste ' +
         'rattaché à ce compte, et un appel vidéo vers la tablette ferait sonner votre téléphone. ' +
         'Appuyez sur Entrée une fois la carte retirée (ou tapez « passer » pour ne pas faire la mise à jour).') 'Yellow'
    if ((Demander 'moteur-sim' 'Retirez la carte SIM de la tablette avant de vous connecter avec un compte Google.' @(@{ v = ''; x = 'Carte retirée' }, @{ v = 'passer'; x = 'Passer cette mise à jour' })) -eq 'passer') { Say 'Mise à jour du moteur passée : à refaire avant l''envoi, carte SIM retirée.' 'Yellow'; return }
}
# 2. Play Store réactivé le temps de la mise à jour, toujours recoupé à la fin (même lancé seul, même en cas d'erreur).
try {
Adb shell pm enable com.android.vending | Out-Null
Adb shell am start -a android.intent.action.VIEW -d 'market://details?id=com.google.android.webview' | Out-Null
Say ("Sur la tablette : connectez-vous avec un compte Google (le vôtre, il sera retiré juste après), " +
     "puis touchez « Mettre à jour » sur « Android System WebView ». Appuyez sur Entrée quand c'est fini.") 'Yellow'
Demander 'moteur-maj' 'Sur la tablette : connectez-vous avec votre compte Google, puis touchez « Mettre à jour » sur « Android System WebView ».' @(@{ v = ''; x = 'C''est fini' }) | Out-Null
for ($i = 0; $i -lt 12 -and (Majeure (Version)) -lt $Minimum; $i++) {
    Say 'Mise à jour pas encore installée, nouvelle vérification dans 10 s…' 'DarkGray'; Start-Sleep -Seconds 10
}
$apres = Version
if ((Majeure $apres) -ge $Minimum) { Say "Moteur des pages mis à jour : $avant → $apres." 'Green' }
else { Say "Moteur des pages toujours en version $apres : à refaire avant l'envoi (.\maj-moteur-pages.ps1)." 'Red' }
# 3. Le compte Google est retiré (le mode kiosque l'exige, et rien de Google ne doit tourner sur la SIM).
while ((Comptes) -gt 0) {
    Adb shell am start -a android.settings.SYNC_SETTINGS | Out-Null
    Say 'Retirez le compte Google sur l''écran ouvert (touchez le compte, puis « Supprimer le compte »), puis appuyez sur Entrée (ou tapez « passer »).' 'Yellow'
    if ((Demander 'moteur-compte' 'Retirez le compte Google sur l''écran ouvert : touchez le compte, puis « Supprimer le compte ».' @(@{ v = ''; x = 'Compte retiré' }, @{ v = 'passer'; x = 'Laisser le compte' })) -eq 'passer') { Say 'Compte laissé : le mode kiosque refusera de s''activer tant qu''il est là.' 'Yellow'; break }
}
if ((Comptes) -eq 0) { Say 'Aucun compte sur la tablette.' 'Green' }
if ($simRetiree) {
    if ((Comptes) -eq 0) { Say 'Vous pouvez remettre la carte SIM dans la tablette.' 'Green' }
    else { Say 'Ne remettez PAS la carte SIM tant qu''un compte Google est sur la tablette.' 'Red' }
}
Adb shell input keyevent KEYCODE_HOME | Out-Null
} finally {
    # Comme economie-donnees.ps1 : Play Store coupé, pour qu'il ne télécharge rien sur la carte SIM.
    Adb shell pm disable-user --user 0 com.android.vending | Out-Null
}
