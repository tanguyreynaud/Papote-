# Clé de signature de l'appli Android des proches (telephone\) pour GitHub : secret TELEPHONE_SIGNATURE
# du workflow « APK téléphone ». À lancer UNE fois sur le PC (Tanguy, 23/12).
#
#  - Si la clé existe déjà (C:\Users\<vous>\.papote\papote-telephone.jks), elle est reprise telle quelle.
#  - Sinon elle est créée, avec un mot de passe tiré au hasard, et rangée dans C:\Users\<vous>\.papote\
#    (+ une copie dans G:\Mon Drive\PapoteSauvegardes\cle-appli-telephone\ si ce dossier existe).
#    C'est la clé de l'appli pour toujours : Google Play la reprendra à la sortie sur le store.
#  - google-services.json (identifiants Firebase de l'appli fr.mapapote.famille) est cherché sur le PC.
#
# Rien n'est envoyé nulle part : le texte du secret est seulement copié dans le presse-papiers, puis effacé.
#
# Lancer :
#   powershell -ExecutionPolicy Bypass -File outils\telephone\preparer-cle-github.ps1
# Puis coller dans la page GitHub qui s'ouvre (nom du secret : TELEPHONE_SIGNATURE).
param([string]$GoogleServices)

$ErrorActionPreference = 'Stop'
$coffre = Join-Path $env:USERPROFILE '.papote'
$cle = Join-Path $coffre 'papote-telephone.jks'
$props = Join-Path $coffre 'papote-telephone.properties'
$latin1 = [Text.Encoding]::GetEncoding(28591)

# --- 1. google-services.json de l'appli des proches -------------------------------------------------
function Est-Bon($f) { (Test-Path $f) -and ((Get-Content $f -Raw) -match '"fr\.mapapote\.famille"') }
if (-not $GoogleServices) {
    $candidats = @(
        (Join-Path $env:USERPROFILE 'papote-telephone\telephone\app\google-services.json'),
        (Join-Path $env:USERPROFILE 'Documents\Projet\Papote\telephone\app\google-services.json'),
        (Join-Path (Split-Path (Split-Path $PSScriptRoot -Parent) -Parent) 'telephone\app\google-services.json')
    )
    $candidats += @(Get-ChildItem (Join-Path $env:USERPROFILE 'Downloads') -Filter 'google-services*.json' -ErrorAction SilentlyContinue |
        Sort-Object LastWriteTime -Descending | ForEach-Object FullName)
    $GoogleServices = $candidats | Where-Object { Est-Bon $_ } | Select-Object -First 1
}
if (-not $GoogleServices -or -not (Est-Bon $GoogleServices)) {
    Write-Host ''
    Write-Host 'Fichier google-services.json de l''appli des proches introuvable sur ce PC.' -ForegroundColor Yellow
    Write-Host 'Le télécharger : console Firebase > projet papote-famille > roue dentée > Paramètres du projet >'
    Write-Host '« Vos applications » > appli Android fr.mapapote.famille > bouton « google-services.json ».'
    Write-Host 'Il arrive dans Téléchargements : relancez ce script, il l''y trouvera.'
    Start-Process 'https://console.firebase.google.com/project/papote-famille/settings/general'
    exit 1
}
Write-Host "Identifiants Firebase : $GoogleServices"

# --- 2. La clé : reprise ou créée --------------------------------------------------------------------
function Trouver-Keytool {
    $k = Get-Command keytool -ErrorAction SilentlyContinue
    if ($k) { return $k.Source }
    $chemins = @(
        "$env:ProgramFiles\Android\Android Studio\jbr\bin\keytool.exe",
        "$env:LOCALAPPDATA\Programs\Android Studio\jbr\bin\keytool.exe"
    )
    if ($env:JAVA_HOME) { $chemins = @("$env:JAVA_HOME\bin\keytool.exe") + $chemins }
    $chemins += @(Get-ChildItem "$env:ProgramFiles\Eclipse Adoptium", "$env:ProgramFiles\Java" -Recurse -Filter keytool.exe -ErrorAction SilentlyContinue | ForEach-Object FullName)
    $chemins | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
}

if ((Test-Path $cle) -and (Test-Path $props)) {
    Write-Host "Clé existante reprise : $cle" -ForegroundColor Green
} elseif (Test-Path $cle) {
    # Clé créée autrefois avec le README (mots de passe dans telephone\signing.properties d'un dossier de travail).
    $ancien = @((Join-Path $env:USERPROFILE 'papote-telephone\telephone\signing.properties'),
                (Join-Path $env:USERPROFILE 'Documents\Projet\Papote\telephone\signing.properties')) |
        Where-Object { Test-Path $_ } | Select-Object -First 1
    if (-not $ancien) {
        throw "La clé $cle existe mais pas son fichier de mots de passe : ne rien effacer, prévenir Claude."
    }
    $lignes = [IO.File]::ReadAllLines($ancien, $latin1) | ForEach-Object { if ($_ -match '^\s*storeFile\s*[=:]') { 'storeFile=papote-telephone.jks' } else { $_ } }
    [IO.File]::WriteAllLines($props, [string[]]$lignes, $latin1)
    Write-Host "Clé existante reprise : $cle (mots de passe de $ancien)" -ForegroundColor Green
} else {
    $keytool = Trouver-Keytool
    if (-not $keytool) { throw 'keytool introuvable (il vient avec Android Studio) : prévenir Claude.' }
    New-Item -ItemType Directory -Force $coffre | Out-Null
    $lettres = [char[]]'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
    $octets = New-Object byte[] 28
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($octets)
    $mdp = -join ($octets | ForEach-Object { $lettres[$_ % $lettres.Length] })
    # Mots de passe écrits AVANT la clé : jamais une clé sans son fichier.
    [IO.File]::WriteAllLines($props, [string[]]@(
        '# Clé de l''appli Android des proches (fr.mapapote.famille). À NE JAMAIS PERDRE NI PARTAGER.',
        'storeFile=papote-telephone.jks', "storePassword=$mdp", 'keyAlias=papote', "keyPassword=$mdp"), $latin1)
    # keytool écrit sur stderr même quand tout va bien : Windows PowerShell 5.1 en ferait une erreur
    # bloquante avec 'Stop'. On ne juge que sur son code de sortie.
    $ErrorActionPreference = 'Continue'
    & $keytool -genkeypair -keystore $cle -storetype PKCS12 -alias papote -keyalg RSA -keysize 4096 -validity 10000 `
        -storepass $mdp -keypass $mdp -dname 'CN=Papote Famille, O=Papote Famille, L=Lyon, C=FR' 2>&1 | Out-Null
    $code = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    if ($code -ne 0 -or -not (Test-Path $cle)) {
        # Rien n'existait avant ce lancement (on est dans la branche « pas de clé ») : on efface ce qui a été créé à moitié.
        Remove-Item $cle, $props -Force -ErrorAction SilentlyContinue
        throw "La création de la clé a échoué (keytool code $code). Rien n'est gardé, le script peut être relancé."
    }
    Remove-Variable mdp
    Write-Host "Clé créée : $cle" -ForegroundColor Green
    $sauvegarde = 'G:\Mon Drive\PapoteSauvegardes'
    if (Test-Path $sauvegarde) {
        $d = Join-Path $sauvegarde 'cle-appli-telephone'
        New-Item -ItemType Directory -Force $d | Out-Null
        Copy-Item $cle, $props $d -Force
        Write-Host "Copie de secours : $d" -ForegroundColor Green
    } else {
        Write-Host "Pensez à copier $coffre\papote-telephone.* en lieu sûr (clé USB, coffre) : sans elle, plus de mise à jour possible." -ForegroundColor Yellow
    }
}

# --- 3. Le secret pour GitHub -----------------------------------------------------------------------
$tmp = Join-Path $env:TEMP ('papote-tel-' + [guid]::NewGuid().ToString('N'))
$zip = "$tmp.zip"
New-Item -ItemType Directory $tmp | Out-Null
try {
    Copy-Item $cle (Join-Path $tmp 'cle.jks')
    Copy-Item $GoogleServices (Join-Path $tmp 'google-services.json')
    $copie = [IO.File]::ReadAllLines($props, $latin1) | Where-Object { $_ -notmatch '^\s*#' } |
        ForEach-Object { if ($_ -match '^\s*storeFile\s*[=:]') { 'storeFile=cle.jks' } else { $_ } }
    [IO.File]::WriteAllLines((Join-Path $tmp 'signing.properties'), [string[]]$copie, $latin1)
    Compress-Archive -Path (Join-Path $tmp '*') -DestinationPath $zip
    [Convert]::ToBase64String([IO.File]::ReadAllBytes($zip)) | Set-Clipboard
} finally {
    Remove-Item -Recurse -Force $tmp, $zip -ErrorAction SilentlyContinue
}

Write-Host ''
Write-Host 'Tout est copié (presse-papiers). Dans la page GitHub qui s''ouvre :' -ForegroundColor Green
Write-Host '  1. Name : tapez TELEPHONE_SIGNATURE au clavier (ne pas le copier : ça écraserait le presse-papiers)'
Write-Host '  2. Secret : clic droit > Coller (ou Ctrl+V)'
Write-Host '  3. Bouton vert « Add secret »'
Start-Process 'https://github.com/tanguyreynaud/Papote-/settings/secrets/actions/new'
Read-Host 'Appuyez sur Entrée ici une fois le secret enregistré (le presse-papiers sera vidé)' | Out-Null
Set-Clipboard -Value ' '
Write-Host 'Presse-papiers vidé. C''est fini, vous pouvez le dire à Claude.' -ForegroundColor Green
