# Copie du moteur des pages (Android System WebView) depuis une tablette d'ATELIER, pour l'installer ensuite sur
# chaque nouvelle tablette SANS compte Google (17/12 : un compte Google connecté avec la carte SIM dedans rattache
# le numéro de la SIM à ce compte, et un appel vidéo vers la tablette fait sonner son propriétaire).
# Tous les 2 à 3 mois : sur la tablette d'atelier, SANS carte SIM, connectez-vous au Play Store, mettez à jour
# « Android System WebView », puis lancez ce script (tablette branchée en USB). Il copie les fichiers signés par
# Google dans installation\moteur-pages\<version>\ ; maj-moteur-pages.ps1 les pose sur les nouvelles tablettes.
# Les fichiers ne vont pas dans le dépôt (.gitignore) : ils restent sur ce PC.
param([string]$Serial)

$ErrorActionPreference = 'Stop'
$WebView = 'com.google.android.webview'
function Say($text, $color = 'Gray') { Write-Host $text -ForegroundColor $color }
$cmd = Get-Command adb -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
$AdbExe = if ($cmd) { $cmd.Path } else {
    @((Join-Path $PSScriptRoot 'platform-tools\adb.exe'), "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe",
      'C:\Android\Sdk\platform-tools\adb.exe') | Where-Object { Test-Path $_ } | Select-Object -First 1
}
if (-not $AdbExe) { Say 'adb introuvable.' 'Red'; exit 1 }
if ($Serial) { $env:ANDROID_SERIAL = $Serial }
function Adb {
    $old = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $out = & $AdbExe @args 2>&1 | ForEach-Object { "$_" }
    $ErrorActionPreference = $old
    return ($out -join "`n").Trim()
}

$version = [regex]::Match((Adb shell dumpsys package $WebView), 'versionName=([0-9.]+)').Groups[1].Value
if (-not $version) { Say 'Aucune tablette branchée, ou moteur des pages introuvable.' 'Red'; exit 1 }
$etats = @("$(Adb shell getprop gsm.sim.state)" -split ',' | ForEach-Object { $_.Trim() })
if ($etats | Where-Object { $_ -match '^(READY|LOADED|PIN_REQUIRED|PUK_REQUIRED|NETWORK_LOCKED)$' }) {
    Say 'Attention : cette tablette d''atelier a une carte SIM. Retirez-la, et vérifiez sur myaccount.google.com/phone que son numéro n''est pas sur votre compte.' 'Yellow'
}
# Depuis Android 10, le moteur s'appuie sur une bibliothèque à part (com.google.android.trichromelibrary_<n°>), de la même
# version : sans elle, une autre tablette refuserait la copie.
# « Hidden system packages » décrit la version d'usine, remplacée depuis : sa bibliothèque n'est pas celle du moteur en service (28/12).
$details = ((Adb shell dumpsys package $WebView) -split '(?m)^Hidden system packages')[0]
$bibliotheque = [regex]::Match($details, '(/\S*trichromelibrary\S*\.apk)').Groups[1].Value
if ($details -match 'trichromelibrary' -and -not $bibliotheque) { Say 'Bibliothèque du moteur des pages introuvable : copie impossible.' 'Red'; exit 1 }
$chemins = @([regex]::Matches((Adb shell pm path $WebView), 'package:(\S+\.apk)') | ForEach-Object { $_.Groups[1].Value })
if (-not $chemins.Count) { Say 'Fichiers du moteur des pages introuvables sur la tablette.' 'Red'; exit 1 }
$abi = "$(Adb shell getprop ro.product.cpu.abi)".Trim()
$sdk = "$(Adb shell getprop ro.build.version.sdk)".Trim()
$dossier = Join-Path $PSScriptRoot "moteur-pages\$version"
New-Item -ItemType Directory -Force -Path $dossier | Out-Null
Get-ChildItem $dossier -Filter *.apk -ErrorAction SilentlyContinue | Remove-Item -Force
foreach ($c in $chemins) {
    $nom = Split-Path $c -Leaf
    Adb pull $c (Join-Path $dossier $nom) | Out-Null
    if (-not (Test-Path (Join-Path $dossier $nom))) { Say "Copie de $nom impossible." 'Red'; exit 1 }
}
if ($bibliotheque) {
    New-Item -ItemType Directory -Force -Path (Join-Path $dossier 'bibliotheque') | Out-Null
    Adb pull $bibliotheque (Join-Path $dossier 'bibliotheque\base.apk') | Out-Null
    if (-not (Test-Path (Join-Path $dossier 'bibliotheque\base.apk'))) { Say 'Copie de la bibliothèque impossible.' 'Red'; exit 1 }
}
"version=$version`nabi=$abi`nsdk=$sdk`nbibliotheque=$(if ($bibliotheque) { 'oui' } else { 'non' })`nmodele=$("$(Adb shell getprop ro.product.model)".Trim())" |
    Set-Content -Path (Join-Path $dossier 'moteur.txt') -Encoding UTF8
Say "Moteur des pages $version copié ($($chemins.Count) fichier(s), $abi) dans $dossier." 'Green'
Say 'Les prochaines installations le poseront sans compte Google.' 'Green'
