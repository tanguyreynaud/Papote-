# Essais de installer-tablette.ps1 sans tablette (10/12) : un faux adb répond comme une Blackview Tab 60 Pro et peut
# « perdre » la tablette au milieu (câble débranché), avoir une carte SIM à code PIN, un mode kiosque déjà actif…
# Rien sur un vrai appareil, rien sur internet. Lancer : pwsh installation/tests/installer-tablette.tests.ps1
# Sous Windows PowerShell 5.1 (le faux adb est un script bash) : passé, le parseur de la CI le contrôle déjà.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'outils-essais.ps1')

if ($PSVersionTable.PSVersion.Major -lt 6 -or $IsWindows) { Write-Host 'Essais de l''installation : seulement sous Linux (faux adb en bash).'; exit 0 }

$installeur = Join-Path $PSScriptRoot '..\installer-tablette.ps1'
$dossier = Join-Path ([IO.Path]::GetTempPath()) "papote-installation-$PID"
New-Item -ItemType Directory -Force -Path $dossier | Out-Null

# Faux adb : son état (appli installée, kiosque, réglages) est gardé dans FAKE_DIR/s, chaque appel noté dans FAKE_DIR/journal.
$fauxAdb = @'
#!/bin/bash
D=${FAKE_DIR:?}
mkdir -p $D/s
echo "$*" >> $D/journal
get(){ cat "$D/s/$1" 2>/dev/null || echo "$2"; }
set_(){ echo "$2" > "$D/s/$1"; }
case "$1" in
  start-server) exit 0;;
  devices) echo "List of devices attached"; [ -f $D/debranche ] || echo -e "SER123\tdevice"; exit 0;;
  wait-for-device) rm -f $D/debranche; exit 0;;
  # Redémarrage : FAKE_PERD = un réglage qu'Android oublierait au redémarrage (fichier d'état effacé).
  reboot) set_ booted 0; [ -n "$FAKE_PERD" ] && rm -f "$D/s/$FAKE_PERD"; exit 0;;
esac
# Câble débranché juste avant la commande qui contient FAKE_DEBRANCHE (une seule fois) : rebranché par wait-for-device.
if [ -n "$FAKE_DEBRANCHE" ] && [[ "$*" == *"$FAKE_DEBRANCHE"* ]] && [ ! -f $D/deja ]; then touch $D/deja $D/debranche; fi
if [ -f $D/debranche ]; then echo "error: device 'SER123' not found" >&2; exit 1; fi
# Moteur des pages copié depuis la tablette d'atelier (maj-moteur-pages.ps1) : la version installée devient celle de la copie.
if [[ "$1" == install* ]] && [[ "$*" == *moteur-pages* ]]; then set_ webview "${FAKE_WEBVIEW_COPIE:-151.0.1}"; echo Success; exit 0; fi
if [ "$1" = install ]; then
  [[ "$*" == *charge* ]] || set_ vc ${FAKE_INSTALL_VC:-242}
  echo Success; exit 0
fi
shift
case "$*" in
  "getprop ro.product.model") echo "Tab 60 Pro";;
  "getprop ro.build.version.release") echo 15;;
  "getprop ro.build.version.sdk") echo ${FAKE_SDK:-35};;
  "getprop ro.board.platform") echo ums9230;;
  "getprop ro.product.brand"|"getprop ro.product.manufacturer") echo Blackview;;
  "getprop ro.serialno") echo SER123;;
  "getprop gsm.sim.state") echo "${FAKE_SIM:-ABSENT},ABSENT";;
  "getprop sys.boot_completed") if [ "$(get booted 1)" = 0 ]; then set_ booted 1; echo 0; else echo 1; fi;;
  "cmd wifi status") if [ "${FAKE_WIFI:-1}" = 1 ]; then echo 'Wifi is connected to "Maison"'; else echo "Wifi is disconnected"; fi;;
  "dumpsys package com.papote.tablette") vc=$(get vc ${FAKE_VC:-0}); [ "$vc" != 0 ] && echo "userId=10123 versionCode=$vc";;
  "dumpsys package com.google.android.webview") echo "versionName=$(get webview ${FAKE_WEBVIEW:-151.0.1})";;
  "getprop ro.product.cpu.abi") echo arm64-v8a;;
  "dumpsys package com.google.android.gms"|"dumpsys package com.google.android.gsf") echo "userId=10050";;
  "dpm list-owners") [ "$(get owner ${FAKE_KIOSQUE:-0})" = 1 ] && echo "User 0: admin=com.papote.tablette/.AdminReceiver,DeviceOwner" || echo "no owners";;
  dpm\ set-device-owner*) set_ owner 1; echo "Success: Device owner set";;
  "settings get global auto_time") get auto_time 0;;
  "settings put global auto_time 1") set_ auto_time 1;;
  "settings get global stay_on_while_plugged_in") get stayon 0;;
  "settings put global stay_on_while_plugged_in 7") set_ stayon 7;;
  "settings get system bv_custom_charging_max") get bvmax null;;
  "settings get system bv_charging_protection_mode") get bvmode null;;
  "settings put system bv_custom_charging_max 70") set_ bvmax 70;;
  "settings put system bv_charging_protection_mode 2") set_ bvmode 2;;
  "settings get system bv_task_clean_auto") get bvclean 1;;
  "settings put system bv_task_clean_auto 0") set_ bvclean 0;;
  "cmd role get-role-holders android.app.role.DIALER") get dialer com.android.dialer;;
  "cmd role add-role-holder android.app.role.DIALER com.papote.tablette") set_ dialer com.papote.tablette;;
  "dumpsys activity activities") echo "topResumedActivity=ActivityRecord{1 u0 com.papote.tablette/.MainActivity t5}"; echo "mLockTaskModeState=LOCKED";;
  "dumpsys window") if [ "$(get dlg 1)" = 1 ]; then set_ dlg 0; echo "mCurrentFocus=Window{1 u0 DeprecatedTargetSdkVersionDialog}"; else echo "mCurrentFocus=Window{1 u0 com.papote.tablette/.MainActivity}"; fi;;
  "cmd netpolicy get restrict-background") get restr "Restrict background status: disabled";;
  "cmd netpolicy set restrict-background true") set_ restr "Restrict background status: enabled";;
  "cmd netpolicy list restrict-background-whitelist") echo "Restrict background whitelisted UIDs: 10123";;
  "pm list packages") echo "package:com.android.vending";;
  pm\ disable-user*) echo "new state: disabled-user";;
  content\ query*) echo "Row: 0 icc_id=8933010000000000001";;
esac
exit 0
'@
$bin = Join-Path $dossier 'bin'
New-Item -ItemType Directory -Force -Path $bin | Out-Null
[IO.File]::WriteAllText((Join-Path $bin 'adb'), $fauxAdb.Replace("`r`n", "`n"))
& chmod +x (Join-Path $bin 'adb')
# Lanceur : pas d'internet, pas d'attente réelle (Start-Sleep), le reste tel quel.
$lanceur = Join-Path $dossier 'lancer.ps1'
@'
function global:Invoke-RestMethod { throw 'pas d''internet (essai)' }
function global:Invoke-WebRequest { throw 'pas d''internet (essai)' }
function global:Start-Sleep { param([int]$Seconds) }
$s = $args[0]; $h = @{}
for ($i = 1; $i -lt $args.Count; $i++) { $h[$args[$i].TrimStart('-')] = $true }
& $s @h
exit $LASTEXITCODE
'@ | Set-Content -Path $lanceur -Encoding UTF8

# Une installation : renvoie la sortie, le code de sortie, l'état final du faux appareil et le journal des appels.
function Installer([hashtable]$faux = @{}, [string[]]$options = @('-Oui', '-SansControle'), [string]$entree = '') {
    $etat = Join-Path $dossier ("t" + [guid]::NewGuid().ToString('N').Substring(0, 8))
    New-Item -ItemType Directory -Force -Path $etat | Out-Null
    $env:FAKE_DIR = $etat
    foreach ($k in 'FAKE_DEBRANCHE', 'FAKE_SIM', 'FAKE_WEBVIEW', 'FAKE_WIFI', 'FAKE_KIOSQUE', 'FAKE_VC', 'FAKE_SDK', 'FAKE_INSTALL_VC', 'FAKE_PERD') { Remove-Item "env:$k" -ErrorAction SilentlyContinue }
    foreach ($k in $faux.Keys) { Set-Item "env:$k" $faux[$k] }
    $env:PATH = "$bin$([IO.Path]::PathSeparator)$script:pathOrigine"
    $env:USERPROFILE = $dossier
    $env:TEMP = $dossier
    $pwsh = (Get-Process -Id $PID).Path
    # « <EOF> » : entrée standard fermée sans rien (la fenêtre qui se ferme en pleine question).
    $donnees = if ($entree -eq '<EOF>') { @() } else { $entree }
    $sortie = ($donnees | & $pwsh -NoProfile -File $lanceur $installeur @options 2>&1 | ForEach-Object { "$_" }) -join "`n"
    $code = $LASTEXITCODE
    $s = @{}
    foreach ($f in Get-ChildItem (Join-Path $etat 's') -File -ErrorAction SilentlyContinue) { $s[$f.Name] = (Get-Content $f.FullName -Raw).Trim() }
    $journal = if (Test-Path (Join-Path $etat 'journal')) { Get-Content (Join-Path $etat 'journal') } else { @() }
    return [pscustomobject]@{ Sortie = $sortie; Code = $code; Etat = $s; Journal = $journal }
}
$script:pathOrigine = $env:PATH

function Assert-Complete($r) {
    Assert-Vrai ($r.Etat.owner -eq '1') "mode kiosque posé (sortie : $($r.Sortie))"
    Assert-Vrai ($r.Etat.auto_time -eq '1') 'heure automatique posée'
    Assert-Vrai ($r.Etat.dialer -eq 'com.papote.tablette') 'Papote application Téléphone'
    Assert-Vrai ($r.Etat.bvmax -eq '70') 'limite de charge 70 %'
    Assert-Vrai ($r.Etat.bvclean -eq '0') 'nettoyage automatique Blackview coupé'
    Assert-Vrai ($r.Etat.restr -match 'enabled') 'économie de données'
    Assert-Vrai ($r.Etat.vc -eq '242') 'appli installée'
    Assert-Vrai ($r.Etat.stayon -eq '7') 'écran allumé sur le chargeur'
}

Write-Host 'installer-tablette.ps1 (faux adb)'

# Moteur des pages trop ancien : jamais de compte Google avec une carte SIM dedans (17/12, numéro de T-003 rattaché au
# compte de l'installateur : un appel vidéo Google Meet vers la tablette faisait sonner son téléphone).
Test-Cas 'moteur des pages : carte SIM dedans → retirer la carte, Play Store jamais ouvert' {
    $installeur = Join-Path $PSScriptRoot '..\maj-moteur-pages.ps1'
    $r = Installer @{ FAKE_WEBVIEW = '127.0.6533.103'; FAKE_SIM = 'LOADED' } @() 'passer'
    Assert-Vrai ($r.Sortie -match 'Retirez la carte SIM') "demande de retirer la carte (sortie : $($r.Sortie))"
    Assert-Vrai (-not ($r.Journal -match 'pm enable com.android.vending')) 'Play Store pas réactivé'
    Assert-Vrai (-not ($r.Sortie -match 'connectez-vous avec un compte Google')) 'pas de connexion Google demandée'
}
Test-Cas 'moteur des pages : carte SIM bloquée par un code PIN → retirer la carte aussi' {
    $installeur = Join-Path $PSScriptRoot '..\maj-moteur-pages.ps1'
    $r = Installer @{ FAKE_WEBVIEW = '127.0.6533.103'; FAKE_SIM = 'PIN_REQUIRED' } @() 'passer'
    Assert-Vrai ($r.Sortie -match 'Retirez la carte SIM') 'demande de retirer la carte'
}
# Copie du moteur faite sur la tablette d'atelier (moteur-pages-atelier.ps1) : posée sans compte Google.
$copie = Join-Path $PSScriptRoot '..\moteur-pages\151.0.7000.1'
function Poser-Copie($abi) {
    New-Item -ItemType Directory -Force -Path $copie | Out-Null
    'x' | Set-Content (Join-Path $copie 'base.apk')
    'x' | Set-Content (Join-Path $copie 'split_config.arm64_v8a.apk')
    "version=151.0.7000.1`
abi=$abi`
sdk=35" | Set-Content (Join-Path $copie 'moteur.txt')
}
try {
    Test-Cas 'moteur des pages : copie de l''atelier → posée sans compte Google, même avec la carte SIM' {
        Poser-Copie 'arm64-v8a'
        $installeur = Join-Path $PSScriptRoot '..\maj-moteur-pages.ps1'
        $r = Installer @{ FAKE_WEBVIEW = '127.0.6533.103'; FAKE_SIM = 'LOADED'; FAKE_WEBVIEW_COPIE = '151.0.7000.1' } @() ''
        Assert-Vrai ($r.Sortie -match '127\.0\.6533\.103 → 151\.0\.7000\.1') "mis à jour depuis la copie (sortie : $($r.Sortie))"
        Assert-Vrai ($r.Journal -match 'install-multiple -r .*base\.apk') 'les deux fichiers posés ensemble'
        Assert-Vrai (-not ($r.Journal -match 'pm enable com.android.vending')) 'Play Store jamais ouvert'
        Assert-Vrai ($r.Sortie -notmatch 'Retirez la carte SIM|compte Google \(le vôtre') 'aucune connexion Google'
    }
    Test-Cas 'moteur des pages : copie d''un autre processeur → ignorée, ancienne façon (SIM retirée)' {
        Poser-Copie 'armeabi-v7a'
        $installeur = Join-Path $PSScriptRoot '..\maj-moteur-pages.ps1'
        $r = Installer @{ FAKE_WEBVIEW = '127.0.6533.103'; FAKE_SIM = 'LOADED' } @() 'passer'
        Assert-Vrai (-not ($r.Journal -match 'install-multiple')) 'copie pas posée'
        Assert-Vrai ($r.Sortie -match 'Retirez la carte SIM') 'retombe sur la connexion Google, carte retirée'
    }
# Seulement la fausse copie : le dossier moteur-pages garde les vraies copies de l'atelier quand les essais tournent sur le PC.
} finally { Remove-Item $copie -Recurse -Force -ErrorAction SilentlyContinue }
Test-Cas 'moteur des pages : sans carte SIM → connexion Google demandée tout de suite' {
    $installeur = Join-Path $PSScriptRoot '..\maj-moteur-pages.ps1'
    $r = Installer @{ FAKE_WEBVIEW = '127.0.6533.103' } @() ''
    Assert-Vrai ($r.Sortie -notmatch 'Retirez la carte SIM') 'rien à retirer'
    Assert-Vrai ($r.Journal -match 'pm enable com.android.vending') 'Play Store réactivé le temps de la mise à jour'
    Assert-Vrai ($r.Journal -match 'pm disable-user --user 0 com.android.vending') 'puis recoupé'
}

Test-Cas 'installation normale : tout est posé, « Terminé ! », code 0' {
    $r = Installer
    Assert-Complete $r
    Assert-Vrai ($r.Sortie -match 'Terminé !') 'Terminé'
    Assert-Vrai ($r.Code -eq 0) "code 0 (reçu $($r.Code))"
    Assert-Vrai ($r.Sortie -notmatch 'Bienvenue') 'plus d''écran « Bienvenue » annoncé (09/12)'
    Assert-Vrai ($r.Sortie -match 'Éteindre pour le colis') 'dit comment éteindre la tablette pour la ranger'
}

foreach ($moment in @('getprop ro.build.version.sdk', 'settings put global auto_time 1', 'netpolicy set restrict-background', 'dpm set-device-owner', 'role add-role-holder android.app.role.DIALER')) {
    Test-Cas "câble débranché avant « $moment » : attend la tablette, reprend, tout est posé" {
        $r = Installer @{ FAKE_DEBRANCHE = $moment }
        Assert-Vrai ($r.Journal -contains $r.Journal.Where({ $_ -like "*$moment*" }, 'First')[0]) 'la commande a été tentée'
        Assert-Complete $r
        Assert-Vrai ($r.Sortie -match 'Terminé !') "Terminé (sortie : $($r.Sortie))"
    }
}

Test-Cas 'deuxième lancement sur une tablette déjà installée : rien ne casse, « Terminé ! »' {
    $r = Installer @{ FAKE_KIOSQUE = '1'; FAKE_VC = '242' }
    Assert-Vrai ($r.Sortie -match 'Mode kiosque déjà actif') 'kiosque reconnu'
    Assert-Vrai ($r.Sortie -match 'Terminé !') 'Terminé'
}

Test-Cas 'deuxième lancement en kiosque sans Wi-Fi : l''écran Wi-Fi (qui ne peut pas s''ouvrir) n''est pas attendu' {
    $r = Installer @{ FAKE_KIOSQUE = '1'; FAKE_VC = '242'; FAKE_WIFI = '0' } @('-SansControle') "O`n`n`n`n"
    Assert-Vrai (-not ($r.Journal -match 'WIFI_SETTINGS')) 'écran Wi-Fi pas demandé'
    Assert-Vrai ($r.Sortie -match '-Wifi') 'dit comment donner le Wi-Fi'
    Assert-Vrai ($r.Sortie -match 'Terminé !') "Terminé (sortie : $($r.Sortie))"
}

Test-Cas 'carte SIM à code PIN : « NE PAS ENVOYER », code 1' {
    $r = Installer @{ FAKE_SIM = 'PIN_REQUIRED' }
    Assert-Vrai ($r.Sortie -match 'NE PAS ENVOYER') 'NE PAS ENVOYER'
    Assert-Vrai ($r.Sortie -notmatch 'Terminé !') 'pas de « Terminé »'
    Assert-Vrai ($r.Code -eq 1) "code 1 (reçu $($r.Code))"
}

Test-Cas 'version trop ancienne installée (pas d''internet, APK du dossier en 2.99.133) : « NE PAS ENVOYER », code 1' {
    $r = Installer @{ FAKE_INSTALL_VC = '240' }
    Assert-Vrai ($r.Sortie -match 'NE PAS ENVOYER') "NE PAS ENVOYER (sortie : $($r.Sortie))"
    Assert-Vrai ($r.Sortie -match 'version 240, trop ancienne') 'dit la version trouvée'
    Assert-Vrai ($r.Sortie -match 'promouvoir-mise-a-jour') 'dit quoi faire'
    Assert-Vrai ($r.Code -eq 1) "code 1 (reçu $($r.Code))"
}

foreach ($perdu in @('dialer', 'restr', 'bvmax', 'stayon')) {
    Test-Cas "réglage oublié au redémarrage ($perdu) : « NE PAS ENVOYER », code 1" {
        $r = Installer @{ FAKE_PERD = $perdu }
        Assert-Vrai ($r.Sortie -match 'perdus au redémarrage') "réglage perdu signalé (sortie : $($r.Sortie))"
        Assert-Vrai ($r.Sortie -notmatch 'Terminé !') 'pas de « Terminé »'
        Assert-Vrai ($r.Code -eq 1) "code 1 (reçu $($r.Code))"
    }
}

Test-Cas 'réponse illisible de la tablette : message clair et code 1, pas une fenêtre qui se ferme' {
    $r = Installer @{ FAKE_SDK = 'abc' }
    Assert-Vrai ($r.Sortie -match 'erreur imprévue') "message (sortie : $($r.Sortie))"
    Assert-Vrai ($r.Sortie -match 'relancez installer-tablette.bat') 'dit de relancer'
    Assert-Vrai ($r.Code -eq 1) "code 1 (reçu $($r.Code))"
}

# Fenêtre « Installer une tablette » (23/12) : PAPOTE_FENETRE=1, tout passe en lignes « @@PAPOTE {json} », les
# réponses arrivent par l'entrée standard. Rien d'autre ne doit s'afficher, et aucune attente « Entrée pour fermer ».
function Messages-Fenetre($r) {
    return @($r.Sortie -split "`n" | Where-Object { $_ -like '@@PAPOTE *' } | ForEach-Object { $_.Substring(9) | ConvertFrom-Json })
}
function Installer-Fenetre([hashtable]$faux = @{}, [string]$entree = "O") {
    $env:PAPOTE_FENETRE = '1'
    try { return Installer $faux @('-SansControle') $entree } finally { Remove-Item env:PAPOTE_FENETRE -ErrorAction SilentlyContinue }
}

Test-Cas 'fenêtre : installation normale → étapes 2 à 5, question « Installer ? », fin réussie, rien en texte brut' {
    $r = Installer-Fenetre
    $m = Messages-Fenetre $r
    Assert-Complete $r
    $etapes = @($m | Where-Object { $_.t -eq 'etape' } | ForEach-Object { [int]$_.n })
    Assert-Vrai (($etapes -join ',') -eq '2,3,4,5') "étapes 2,3,4,5 (reçu $($etapes -join ','))"
    $q = @($m | Where-Object { $_.t -eq 'question' })
    Assert-Vrai ($q.Count -eq 1 -and $q[0].id -eq 'confirmer' -and $q[0].x -match 'Tab 60 Pro') "une seule question, avec le modèle (reçu $($q | ConvertTo-Json -Compress -Depth 4))"
    Assert-Vrai (@($q[0].choix).Count -eq 2) 'deux boutons'
    $fin = @($m | Where-Object { $_.t -eq 'fin' })
    Assert-Vrai ($fin.Count -eq 1 -and $fin[0].ok -eq $true) "une fin réussie (sortie : $($r.Sortie))"
    Assert-Vrai ($r.Code -eq 0) "code 0 (reçu $($r.Code))"
    $brut = @($r.Sortie -split "`n" | Where-Object { $_.Trim() -and $_ -notlike '@@PAPOTE *' })
    Assert-Vrai ($brut.Count -eq 0) "aucune ligne hors protocole (reçu : $($brut -join ' | '))"
    Assert-Vrai (@($m | Where-Object { $_.t -eq 'ligne' -and $_.x -match 'Terminé !' }).Count -eq 1) 'le « Terminé ! » passe aussi en ligne'
}

Test-Cas 'fenêtre : « Non, annuler » → fin non réussie « Installation annulée », rien installé' {
    $r = Installer-Fenetre @{} 'N'
    $fin = @(Messages-Fenetre $r | Where-Object { $_.t -eq 'fin' })
    Assert-Vrai ($fin.Count -eq 1 -and $fin[0].ok -eq $false -and ($fin[0].raisons -join ' ') -match 'annulée') "fin annulée (sortie : $($r.Sortie))"
    Assert-Vrai (-not ($r.Journal -match '^install')) 'rien installé'
    Assert-Vrai ($r.Code -eq 1) "code 1 (reçu $($r.Code))"
}

Test-Cas 'fenêtre : carte SIM à code PIN → fin non réussie avec la raison' {
    $r = Installer-Fenetre @{ FAKE_SIM = 'PIN_REQUIRED' }
    $fin = @(Messages-Fenetre $r | Where-Object { $_.t -eq 'fin' })
    Assert-Vrai ($fin.Count -eq 1 -and $fin[0].ok -eq $false -and ($fin[0].raisons -join ' ') -match 'code PIN') "raison code PIN (sortie : $($r.Sortie))"
}

Test-Cas 'fenêtre : pas de Wi-Fi → question « wifi », « C''est fait » attend le Wi-Fi, « Continuer sans Wi-Fi » passe' {
    $r = Installer-Fenetre @{ FAKE_WIFI = '0' } "passer`nO"
    $q = @(Messages-Fenetre $r | Where-Object { $_.t -eq 'question' })
    Assert-Vrai ($q[0].id -eq 'wifi' -and @($q[0].choix | Where-Object { $_.v -eq 'passer' }).Count -eq 1) "question wifi (reçu $($q | ConvertTo-Json -Compress -Depth 4))"
    Assert-Vrai ($q[1].id -eq 'confirmer') 'puis la confirmation'
}

Test-Cas 'fenêtre fermée en pleine question (entrée standard coupée) → arrêt propre, code 1' {
    $r = Installer-Fenetre @{} '<EOF>'
    Assert-Vrai ($r.Code -eq 1) "code 1 (reçu $($r.Code))"
    $fin = @(Messages-Fenetre $r | Where-Object { $_.t -eq 'fin' })
    Assert-Vrai ($fin.Count -eq 1 -and ($fin[0].raisons -join ' ') -match 'fenêtre a été fermée') "fin qui le dit (sortie : $($r.Sortie))"
    Assert-Vrai (-not ($r.Journal -match 'set-device-owner')) 'kiosque jamais posé'
}

Remove-Item -Recurse -Force $dossier -ErrorAction SilentlyContinue
Complete-Essais
# Le dernier faux lancement sortait en 1 (essai voulu) : sans ceci, la CI prenait ce code pour un échec.
exit 0
