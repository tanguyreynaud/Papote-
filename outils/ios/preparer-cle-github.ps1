# Clés d'Apple pour GitHub : secret APPLE_ENVOI du workflow « Envoi iPhone ». À lancer UNE fois sur le PC (Tanguy, 28/12).
#
#  - La clé d'App Store Connect (AuthKey_XXXXXXXXXX.p8) est cherchée dans Téléchargements, puis rangée dans
#    C:\Users\<vous>\.papote\apple-envoi\ (Apple ne la donne qu'une fois).
#  - GoogleService-Info.plist (identifiants Firebase de l'appli iPhone) est cherché dans Téléchargements.
#
# Rien n'est envoyé nulle part : le texte du secret est seulement copié dans le presse-papiers, puis effacé.
#
# Lancer :
#   powershell -ExecutionPolicy Bypass -File outils\ios\preparer-cle-github.ps1
param([string]$Cle, [string]$IssuerId, [string]$GoogleServices)

$ErrorActionPreference = 'Stop'
$coffre = Join-Path $env:USERPROFILE '.papote\apple-envoi'
$telechargements = Join-Path $env:USERPROFILE 'Downloads'

# --- 1. La clé d'App Store Connect ------------------------------------------------------------------
if (-not $Cle) {
    $trouvees = @(@($coffre, $telechargements) | Where-Object { Test-Path $_ } |
        ForEach-Object { Get-ChildItem $_ -Filter 'AuthKey_*.p8' -ErrorAction SilentlyContinue } | Sort-Object Name -Unique)
    if ($trouvees.Count -gt 1) {
        Write-Host 'Plusieurs clés Apple sur ce PC :' -ForegroundColor Yellow
        $trouvees | ForEach-Object { Write-Host "  $($_.Name)" }
        $id = (Read-Host 'Identifiant de la clé « Envoi Papote » (10 caractères, page App Store Connect)').Trim()
        $trouvees = @($trouvees | Where-Object { $_.Name -eq "AuthKey_$id.p8" })
    }
    if ($trouvees.Count -ne 1) {
        Write-Host 'Clé Apple introuvable : téléchargez-la depuis la page qui s''ouvre, puis relancez ce script.' -ForegroundColor Yellow
        Start-Process 'https://appstoreconnect.apple.com/access/integrations/api'
        exit 1
    }
    $Cle = $trouvees[0].FullName
}
if ((Split-Path $Cle -Leaf) -notmatch '^AuthKey_([A-Z0-9]{10})\.p8$') { throw 'Le fichier doit garder son nom : AuthKey_ puis 10 caractères.' }
$keyId = $Matches[1]
if ((Get-Content $Cle -Raw) -notmatch 'BEGIN PRIVATE KEY') { throw 'Ce fichier n''est pas une clé Apple.' }
Write-Host "Clé Apple : $keyId" -ForegroundColor Green

# --- 2. Identifiants Firebase de l'appli iPhone ------------------------------------------------------
function Est-Bon($f) { $f -and (Test-Path $f) -and ((Get-Content $f -Raw) -match '<string>fr\.mapapote\.famille</string>') }
if (-not $GoogleServices) {
    $GoogleServices = @(@($coffre, $telechargements) | Where-Object { Test-Path $_ } |
        ForEach-Object { Get-ChildItem $_ -Filter 'GoogleService-Info*.plist' -ErrorAction SilentlyContinue } |
        Sort-Object LastWriteTime -Descending | ForEach-Object FullName) | Where-Object { Est-Bon $_ } | Select-Object -First 1
}
if (-not (Est-Bon $GoogleServices)) {
    Write-Host 'Fichier GoogleService-Info.plist introuvable : téléchargez-le depuis la page qui s''ouvre (appli iPhone' -ForegroundColor Yellow
    Write-Host 'fr.mapapote.famille), puis relancez ce script.' -ForegroundColor Yellow
    Start-Process 'https://console.firebase.google.com/project/papote-famille/settings/general'
    exit 1
}
Write-Host 'Identifiants Firebase : trouvés' -ForegroundColor Green

# --- 3. Issuer ID ------------------------------------------------------------------------------------
$note = Join-Path $coffre 'compte.json'
if (-not $IssuerId -and (Test-Path $note)) {
    $garde = Get-Content $note -Raw | ConvertFrom-Json
    if ($garde.keyId -eq $keyId) { $IssuerId = $garde.issuerId }
}
while ($IssuerId -notmatch '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$') {
    $IssuerId = (Read-Host 'Collez ici « Issuer ID » (en haut de la page des clés, bouton Copier), puis Entrée').Trim()
}

New-Item -ItemType Directory -Force $coffre | Out-Null
$rangee = Join-Path $coffre "AuthKey_$keyId.p8"
if ($Cle -ne $rangee) { Move-Item $Cle $rangee -Force }
$plist = Join-Path $coffre 'GoogleService-Info.plist'
if ($GoogleServices -ne $plist) { Copy-Item $GoogleServices $plist -Force }
[IO.File]::WriteAllText($note, (@{ keyId = $keyId; issuerId = $IssuerId } | ConvertTo-Json))
Write-Host "Clé rangée : $coffre" -ForegroundColor Green

# --- 4. Le secret pour GitHub ------------------------------------------------------------------------
$tmp = Join-Path $env:TEMP ('papote-ios-' + [guid]::NewGuid().ToString('N'))
$zip = "$tmp.zip"
New-Item -ItemType Directory $tmp | Out-Null
try {
    Copy-Item $rangee (Join-Path $tmp 'cle.p8')
    Copy-Item $note, $plist $tmp
    Compress-Archive -Path (Join-Path $tmp '*') -DestinationPath $zip
    [Convert]::ToBase64String([IO.File]::ReadAllBytes($zip)) | Set-Clipboard
} finally {
    Remove-Item -Recurse -Force $tmp, $zip -ErrorAction SilentlyContinue
}

Write-Host ''
Write-Host 'Tout est copié (presse-papiers). Dans la page GitHub qui s''ouvre :' -ForegroundColor Green
Write-Host '  1. Name : tapez APPLE_ENVOI au clavier (ne pas le copier : ça écraserait le presse-papiers)'
Write-Host '  2. Secret : clic droit > Coller (ou Ctrl+V)'
Write-Host '  3. Bouton vert « Add secret »'
Start-Process 'https://github.com/tanguyreynaud/Papote-/settings/secrets/actions/new'
Read-Host 'Appuyez sur Entrée ici une fois le secret enregistré (le presse-papiers sera vidé)' | Out-Null
Set-Clipboard -Value ' '
Write-Host 'Presse-papiers vidé. C''est fini, vous pouvez le dire à Claude.' -ForegroundColor Green
