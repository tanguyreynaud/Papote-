# Contrôle atelier : vérifie le matériel d'une tablette avant la mise en carton, sans famille ni commande.
# Lancé par installer-tablette.ps1 (ou seul : powershell -ExecutionPolicy Bypass -File controle-atelier.ps1 [-Serial X]).
# Son, prise jack, micro, caméra, écran tactile (questions O/N), puis en automatique : version à jour,
# photo, voix et vidéo comme dans Papote, voix d'Android, internet jusqu'à Firebase, wifi et kiosque.
#   -Reprendre : les essais à la main déjà réussis depuis moins d'un jour (contrôle raté ou installation arrêtée) ne sont
#     pas refaits. Ils sont notés au fur et à mesure dans $env:TEMP\controle-reussis-<série>.txt (28/12).
#   -Rapide : sans aucune question (~40 s) ; le micro s'écoute parler à la place des essais à l'oreille.
# À la fin, la tablette affiche « Tout est prêt ✓ » ou ce qui ne va pas (un toucher rend la main à Papote).
# Rien n'est écrit dans une famille : photo, voix et vidéo d'essai sont dans l'app.
# Code de sortie 0 si tout est bon, 1 sinon (« NE PAS ENVOYER »). Résumé dans $env:TEMP\controle-<série>.txt.
param(
    [string]$Serial,
    # Volume des essais de son (%), plus bas si quelqu'un dort à côté
    [int]$Volume = 70,
    # Sans question (installation avec -Oui, ou simple vérification) : tout est mesuré par la tablette
    [switch]$Rapide,
    [switch]$Reprendre
)

$ErrorActionPreference = 'Stop'
$Package = 'com.papote.tablette'
$Activite = "$Package/.ControleActivity"
$Fichier = "/sdcard/Android/data/$Package/files/controle.txt"

function Say($text, $color = 'Gray') { Write-Host $text -ForegroundColor $color }
# Fenêtre « Installer une tablette » (23/12) : sans elle, rien ne change (voir fenetre-liaison.ps1).
. (Join-Path $PSScriptRoot 'fenetre-liaison.ps1')
if (-not $script:AdbExe) {
    $cmd = Get-Command adb -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    $script:AdbExe = if ($cmd) { $cmd.Path } else { Join-Path $PSScriptRoot 'platform-tools\adb.exe' }
}
if ($Serial) { $env:ANDROID_SERIAL = $Serial }
function Adb {
    $old = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $out = & $script:AdbExe @args 2>&1 | ForEach-Object { "$_" }
    $ErrorActionPreference = $old
    return ($out -join "`n").Trim()
}
function Etape($nom) { Adb shell am start -n $Activite --es etape $nom --ei volume $Volume | Out-Null }
# Attend la ligne « nom=… » écrite par la tablette, renvoie sa valeur (ou $null).
function Resultat($nom, $secondes) {
    $fin = (Get-Date).AddSeconds($secondes)
    while ((Get-Date) -lt $fin) {
        $m = [regex]::Match((Adb shell cat $Fichier), "(?m)^$nom=(.*)$")
        if ($m.Success) { return $m.Groups[1].Value.Trim() }
        Start-Sleep -Milliseconds 700
    }
    return $null
}
function Oui($question) {
    while ($true) {
        $r = Demander 'controle' $question @(@{ v = 'O'; x = 'Oui' }, @{ v = 'N'; x = 'Non' }) "$question (O/N)"
        if ($r -match '^[oOyY]') { return $true }
        if ($r -match '^[nN]') { return $false }
    }
}
# Lit une ligne déjà écrite (sans attendre).
function Lu($nom) {
    $m = [regex]::Match((Adb shell cat $Fichier), "(?m)^$nom=(.*)$")
    if ($m.Success) { return $m.Groups[1].Value.Trim() } else { return $null }
}
function Note($titre, $valeur, $ok) {
    $bilan[$titre] = [bool]$ok
    if (-not $ok) { Say "  $titre : $(if ($valeur) { $valeur } else { 'pas de réponse' })" 'Yellow' }
}
# Voix française d'Android. Elle se télécharge toute seule à la première phrase ; or l'économie de données coupe internet à
# la voix de Google quand le Wi-Fi est « limité » (partage de connexion d'un téléphone : 5 échecs sur 5 le 28/12 chez
# Tanguy, réussi au premier essai une fois autorisée). Elle est donc autorisée le temps du téléchargement, jamais après, et le dernier essai
# se fait sans cette autorisation : c'est lui qui compte.
function Essai-Voix {
    Adb shell "sed -i '/^voix=/d' $Fichier" | Out-Null
    Etape voix
    return Resultat 'voix' 30
}
function Voix-Francaise {
    $moteur = "$(Adb shell settings get secure tts_default_synth)".Trim()
    if ($moteur -notmatch '^[\w.]+\.[\w.]+$') { $moteur = 'com.google.android.tts' }
    $uid = [regex]::Match((Adb shell dumpsys package $moteur), '(?:userId|appId)=(\d+)').Groups[1].Value
    if (-not $uid -or (Adb shell cmd netpolicy get restrict-background) -notmatch 'enabled') { return Essai-Voix }
    $v = $null
    foreach ($tour in 1..3) {
        try {
            Adb shell cmd netpolicy add restrict-background-whitelist $uid | Out-Null
            $v = Essai-Voix
            if ($v -match '^pas de voix') { return $v }
            # La première phrase passe par internet ; la voix finit d'arriver sur la tablette juste après (7 s le 28/12).
            Start-Sleep -Seconds 12
        } finally {
            Adb shell cmd netpolicy remove restrict-background-whitelist $uid | Out-Null
        }
        $v = Essai-Voix
        if ($v -eq 'ok') { break }
        if ($tour -lt 3) { Say "La voix française se télécharge encore…" }
    }
    return $v
}
function Casque { return (Adb shell dumpsys audio) -match 'Devices: [^\n]*(headset|headphone)\(' }

# Essais à la main déjà réussis sur cette tablette : le bruit, le casque et les 9 cases ne se refont pas pour une autre panne.
$serie = (Adb shell getprop ro.serialno).Trim()
$Reussis = Join-Path $env:TEMP "controle-reussis-$serie.txt"
$dejaBons = @(if ($Reprendre -and (Test-Path $Reussis) -and (Get-Item $Reussis).LastWriteTime -gt (Get-Date).AddDays(-1)) { Get-Content $Reussis -Encoding UTF8 })
if (-not $Rapide -and -not $dejaBons.Count) { Remove-Item $Reussis -ErrorAction SilentlyContinue }
function DejaBon($titre) {
    if ($dejaBons -notcontains $titre) { return $false }
    $bilan[$titre] = $true
    return $true
}
function NoterEssai($titre, $ok) {
    $bilan[$titre] = [bool]$ok
    if ($ok) { Add-Content -Path $Reussis -Value $titre -Encoding UTF8 }
}

$bilan = [ordered]@{}
Say "`n=== Contrôle atelier$(if ($Rapide) { ' rapide (sans question)' }) ===" 'Cyan'
Adb shell rm -f $Fichier | Out-Null

# 0. Version : au moins celle publiée pour toutes les tablettes (une tablette de test peut être devant).
$installee = [regex]::Match((Adb shell dumpsys package $Package), 'versionCode=(\d+)')
$code = if ($installee.Success) { [int]$installee.Groups[1].Value } else { 0 }
$publiee = $null
try { $publiee = Invoke-RestMethod -Uri 'https://papote-maj.web.app/version.json' -Headers @{ 'Cache-Control' = 'no-cache' } -TimeoutSec 15 } catch {}
if ($publiee -and $publiee.versionCode) {
    Note "Version à jour ($code)" "installée $code, publiée $($publiee.versionCode) ($($publiee.versionName))" ($code -ge [int]$publiee.versionCode)
} else {
    Say "Version installée : $code (version publiée pas lue : pas d'internet sur le PC)." 'Yellow'
}
if (-not $Rapide) {
if ($dejaBons.Count) { Say "Déjà réussi, pas refait : $($dejaBons -join ', ')." 'Green' }

# 1. Haut-parleur (casque débranché)
if (-not (DejaBon 'Haut-parleur')) {
if (Casque) {
    Say 'Débranchez le casque ou les écouteurs de la tablette…' 'Yellow'
    $t = (Get-Date).AddSeconds(60)
    while ((Casque) -and (Get-Date) -lt $t) { Start-Sleep -Seconds 1 }
}
Say "`n1. Haut-parleur : la tablette dit « Bonjour, et bienvenue sur Papote »."
do {
    Etape son
    $null = Resultat 'son' 15
    Adb shell "sed -i '/^son=/d' $Fichier" | Out-Null
    $ok = Oui 'Entendu clairement par le haut-parleur, sans grésillement ?'
} while (-not $ok -and (Oui 'Réessayer ?'))
NoterEssai 'Haut-parleur' $ok
}

# 2. Prise jack
if (-not (DejaBon 'Prise jack')) {
Say "`n2. Prise jack : branchez un casque ou des écouteurs sur la tablette."
$t = (Get-Date).AddSeconds(90)
while (-not (Casque) -and (Get-Date) -lt $t) { Start-Sleep -Seconds 1 }
if (-not (Casque)) {
    Say 'Aucun casque détecté par la tablette.' 'Yellow'
    NoterEssai 'Prise jack' $false
} else {
    Etape son
    $null = Resultat 'son' 15
    NoterEssai 'Prise jack' (Oui 'Le son passe dans le casque (et plus dans le haut-parleur) ?')
    Say 'Débranchez le casque.'
    $t = (Get-Date).AddSeconds(60)
    while ((Casque) -and (Get-Date) -lt $t) { Start-Sleep -Seconds 1 }
}
}

# 3. Micro : 4 s enregistrées puis réécoutées ; le niveau mesuré écarte un micro muet
if (-not (DejaBon 'Micro')) {
Say "`n3. Micro : quand l'écran dit « Parlez maintenant », dites une phrase près de la tablette."
Demander 'micro-pret' 'Prêt à parler près de la tablette ?' @(@{ v = ''; x = 'Je suis prêt' }) 'Appuyez sur Entrée pour commencer' | Out-Null
Etape micro
$niveau = Resultat 'micro' 20
$crete = if ($niveau -match 'niveau (\d+)') { [int]$Matches[1] } else { 0 }
Start-Sleep -Seconds 5
Say "Niveau mesuré : $crete (au moins 1000 pour une voix normale)." 'DarkGray'
NoterEssai 'Micro' (($crete -ge 1000) -and (Oui 'Votre phrase a été rejouée clairement ?'))
}

# 4. Caméra de face
if (-not (DejaBon 'Caméra')) {
Say "`n4. Caméra : placez-vous devant la tablette."
Etape camera
$cam = Resultat 'camera' 15
if ($cam -ne 'avant') { Say "Caméra : $cam" 'Yellow' }
NoterEssai 'Caméra' (($cam -eq 'avant') -and (Oui 'Vous vous voyez nettement à l''écran ?'))
}

# 5. Écran tactile : les 9 cases doivent toutes répondre
if (-not (DejaBon 'Écran tactile')) {
Say "`n5. Écran tactile : touchez les 9 cases, elles deviennent vertes."
Etape ecran
NoterEssai 'Écran tactile' ((Resultat 'ecran' 120) -eq 'ok')
if (-not $bilan['Écran tactile']) { Say 'Toutes les cases n''ont pas répondu.' 'Yellow' }
}
}

# Automatique : photo, voix enregistrée et vidéo dans la page (comme les envois de la famille),
# internet jusqu'aux serveurs, puis le lecteur vidéo et la voix d'Android.
Say "`nPhoto, voix et vidéo d'essai (automatique)…"
Etape medias
$null = Resultat 'medias' 45
Note 'Photo affichée' (Lu 'photo') ((Lu 'photo') -match '^ok')
Note 'Voix enregistrée' (Lu 'voix-mp3') ((Lu 'voix-mp3') -match '^ok')
Note 'Vidéo dans la page' (Lu 'video-page') ((Lu 'video-page') -match '^ok')
Note 'Internet jusqu''à Firebase' (Lu 'reseau') ((Lu 'reseau') -eq 'ok')
Etape video
$v = Resultat 'video' 15
Note 'Lecteur vidéo' $v ($v -match '^ok')
$v = Voix-Francaise
Note 'Voix de la tablette' $v ($v -eq 'ok')
if ($Rapide) {
    # Le micro doit entendre la tablette dire « Bonjour, et bienvenue sur Papote » (casque débranché).
    # Seuils mesurés sur la Tab 60 Pro à 50 % (26/10) : voix entendue entre 3 200 et 7 300, pièce
    # entre 10 et 4 700 selon le bruit. Un bruit passager (quelqu'un parle) : un second essai.
    $ok = $false
    foreach ($essai in 1..2) {
        Etape boucle
        $v = Resultat 'boucle' 15
        $calme = if ($v -match 'calme (\d+)') { [int]$Matches[1] } else { 0 }
        $son = if ($v -match 'son (\d+)') { [int]$Matches[1] } else { 0 }
        Say "Son entendu par le micro : $son (pièce : $calme)." 'DarkGray'
        $ok = ($son -ge 1500) -and ($son -gt 1.4 * $calme)
        if ($ok) { break }
    }
    Note 'Haut-parleur et micro' $v $ok
    Etape camera
    $cam = Resultat 'camera' 15
    $img = Resultat 'camera-image' 10
    Note 'Caméra de face' "$cam $img" (($cam -eq 'avant') -and ($img -match '^ok'))
}

# 6. Automatique : internet par le Wi-Fi ou par le réseau mobile (offre SIM : souvent sans Wi-Fi), kiosque
$net = Adb shell dumpsys connectivity
$wifi = [bool]($net -match 'ni\{WIFI CONNECTED[^\n]*IS_VALIDATED')
$mobile = [bool]($net -match 'ni\{(MOBILE|CELLULAR)(\[[^\]]*\])? CONNECTED[^\n]*IS_VALIDATED')
$reseau = 'Internet (ni Wi-Fi ni réseau mobile)'
if ($mobile) { $reseau = 'Internet par le réseau mobile' }
if ($wifi) { $reseau = 'Internet par le Wi-Fi' }
if ($wifi -and $mobile) { $reseau = 'Internet par le Wi-Fi et le réseau mobile' }
$bilan[$reseau] = $wifi -or $mobile
$bilan['Mode kiosque'] = (Adb shell dpm list-owners) -match "$([regex]::Escape($Package)).*DeviceOwner"

Adb shell rm -f $Fichier | Out-Null
Say "`n--- Bilan du contrôle atelier ---" 'Cyan'
$lignes = @()
foreach ($k in $bilan.Keys) {
    $v = [bool]$bilan[$k]
    Say ("  {0} {1}" -f $(if ($v) { 'OK ' } else { 'KO ' }), $k) $(if ($v) { 'Green' } else { 'Red' })
    $lignes += "$k=$(if ($v) { 'ok' } else { 'ko' })"
}
# Le même bilan sur l'écran de la tablette (base64 : accents et espaces passent tels quels par adb).
$b64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($lignes -join "`n"))
Adb shell am start -n $Activite --es etape bilan --es b64 $b64 | Out-Null
$lignes | Set-Content -Encoding utf8 (Join-Path $env:TEMP "controle-$serie.txt")
if ($bilan.Values -contains $false) {
    # Dit à installer-tablette.ps1 ce qui a raté.
    $global:PapoteControleRates = @($bilan.Keys | Where-Object { -not $bilan[$_] })
    Say "`n!!! NE PAS ENVOYER CETTE TABLETTE : contrôle atelier échoué." 'Red'
    exit 1
}
Say "`nContrôle atelier réussi." 'Green'
exit 0
