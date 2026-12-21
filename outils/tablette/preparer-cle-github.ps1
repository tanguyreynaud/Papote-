# Prépare la clé de signature de la tablette pour GitHub (secret TABLETTE_SIGNATURE de « APK tablette »).
# Rien n'est envoyé nulle part : le texte du secret est seulement copié dans le presse-papiers, puis effacé.
#
# Lancer (dans le dossier Papote du PC, celui qui contient android\) :
#   powershell -ExecutionPolicy Bypass -File preparer-cle-github.ps1
# Puis coller dans la page GitHub qui s'ouvre (nom du secret : TABLETTE_SIGNATURE).
param([string]$Papote)

$ErrorActionPreference = 'Stop'
if (-not $Papote) {
    $Papote = $PSScriptRoot
    # Lancé depuis un sous-dossier (outils\tablette, installation) : remonter jusqu'au dossier qui contient android\.
    while ($Papote -and -not (Test-Path (Join-Path $Papote 'android\signing.properties'))) { $Papote = Split-Path $Papote -Parent }
    if (-not $Papote) { $Papote = Join-Path $env:USERPROFILE 'Documents\Projet\Papote' }
}
$android = Join-Path $Papote 'android'
$props = Join-Path $android 'signing.properties'
$push = Join-Path $android 'app\google-services.json'
foreach ($f in $props, $push) { if (-not (Test-Path $f)) { throw "Fichier introuvable : $f" } }

# signing.properties est lu octet pour octet (Latin-1, comme Java) pour ne rien abîmer dans les mots de passe.
$latin1 = [Text.Encoding]::GetEncoding(28591)
$lignes = [IO.File]::ReadAllLines($props, $latin1)
$ligne = $lignes | Where-Object { $_ -match '^\s*storeFile\s*[=:]' } | Select-Object -First 1
if (-not $ligne) { throw "signing.properties ne dit pas où est la clé (ligne storeFile absente)." }
$cle = (($ligne -replace '^\s*storeFile\s*[=:]\s*', '').Trim()) -replace '\\(.)', '$1'
if (-not [IO.Path]::IsPathRooted($cle)) { $cle = Join-Path (Join-Path $android 'app') $cle }
if (-not (Test-Path $cle)) { throw "Clé de signature introuvable : $cle" }

$tmp = Join-Path $env:TEMP ('papote-signature-' + [guid]::NewGuid().ToString('N'))
$zip = "$tmp.zip"
New-Item -ItemType Directory $tmp | Out-Null
try {
    Copy-Item $cle (Join-Path $tmp 'cle.jks')
    Copy-Item $push (Join-Path $tmp 'google-services.json')
    $copie = $lignes | ForEach-Object { if ($_ -match '^\s*storeFile\s*[=:]') { 'storeFile=cle.jks' } else { $_ } }
    [IO.File]::WriteAllLines((Join-Path $tmp 'signing.properties'), [string[]]$copie, $latin1)
    Compress-Archive -Path (Join-Path $tmp '*') -DestinationPath $zip
    [Convert]::ToBase64String([IO.File]::ReadAllBytes($zip)) | Set-Clipboard
} finally {
    Remove-Item -Recurse -Force $tmp, $zip -ErrorAction SilentlyContinue
}

Write-Host ''
Write-Host 'La clé est copiée (presse-papiers). Dans la page GitHub qui s''ouvre :' -ForegroundColor Green
Write-Host '  1. Name : TABLETTE_SIGNATURE'
Write-Host '  2. Secret : clic droit > Coller (ou Ctrl+V)'
Write-Host '  3. Bouton vert « Add secret »'
Start-Process 'https://github.com/tanguyreynaud/Papote-/settings/secrets/actions/new'
Read-Host 'Appuyez sur Entrée ici une fois le secret enregistré (le presse-papiers sera vidé)' | Out-Null
Set-Clipboard -Value ' '
Write-Host 'Presse-papiers vidé. C''est fini.' -ForegroundColor Green
