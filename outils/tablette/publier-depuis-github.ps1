# Publie une version de la tablette depuis GitHub (.github/workflows/publier-tablette.yml), sans le PC de Tanguy.
# Les contrôles et la publication sont ceux du PC : installation\maj-commun.ps1, publier-mise-a-jour.ps1 et
# promouvoir-mise-a-jour.ps1 de la branche de la tablette ($Racine). Ici, en plus, AVANT tout changement :
#   - la branche n'a pas bougé depuis les vérifications, et le numéro est bien celui demandé ;
#   - une mise en ligne d'essai à une adresse à part (24 h), avec les versions d'aujourd'hui : si la clé de publication
#     n'a pas le droit, on le sait avant d'avoir usé un numéro de version. Les tablettes ne lisent pas cette adresse.
param(
    [Parameter(Mandatory)][string]$Racine,
    [Parameter(Mandatory)][ValidateSet('test', 'toutes')][string]$Canal,
    [Parameter(Mandatory)][int]$Version,
    [Parameter(Mandatory)][string]$Commit,
    [string]$Apk,
    [switch]$Essai,
    [switch]$Urgence
)
$ErrorActionPreference = 'Stop'
$root = $Racine
. (Join-Path $Racine 'installation/maj-commun.ps1')

# Get-EtiquettesDistantes lit les étiquettes du dépôt du dossier courant : se placer dans celui de la tablette.
Push-Location $Racine
try {

# Personne devant l'écran : la question « Urgence ? » des scripts reçoit le choix fait au lancement.
$reponse = if ($Urgence) { 'O' } else { 'N' }
Set-Item function:global:Read-Host { param($invite) Write-Host "$invite $reponse"; $reponse }.GetNewClosure()

# Mise en ligne d'essai (séparée pour les essais).
if (-not (Get-Command Invoke-EssaiFirebase -ErrorAction SilentlyContinue)) {
    function Invoke-EssaiFirebase($config) {
        firebase hosting:channel:deploy essai-publication --expires 1d --no-authorized-domains --config $config --project papote-famille --non-interactive
        if ($LASTEXITCODE) { throw "Publication arrêtée, rien n'a été changé : la mise en ligne d'essai a échoué (la clé de publication a-t-elle le droit de publier papote-maj ?)." }
    }
}

$avant = Get-PublishedFeeds
$etiquettes = Get-EtiquettesDistantes
if ($Canal -eq 'test') {
    $tete = (git -C $Racine rev-parse HEAD).Trim()
    if ($tete -ne $Commit) { throw "Publication arrêtée, rien n'a été changé : la branche a bougé pendant les vérifications ($($Commit.Substring(0, 8)) puis $($tete.Substring(0, 8))). Relancez." }
    $gradle = git -C $Racine show HEAD:android/app/build.gradle.kts | Out-String
    $nom = [regex]::Match($gradle, 'versionName = "([^"]+)"').Groups[1].Value
    if ($Version -le $avant.test.versionCode) { throw "Publication arrêtée, rien n'a été changé : la version de test en ligne est déjà la $($avant.test.versionCode)." }
    Assert-CodeLibre $Version $etiquettes
    Assert-EtiquetteLibre (Get-NomEtiquette 'test' $nom $Version) $etiquettes
    Get-ApkGitHub $Apk $Commit $Version $nom ([System.IO.Path]::GetTempPath()) | Out-Null
} else {
    if ($avant.test.versionCode -ne $Version) { throw "Publication arrêtée, rien n'a été changé : la version en test est la $($avant.test.versionCode), pas la $Version." }
    if ($Version -le $avant.stable.versionCode) { throw "Publication arrêtée, rien n'a été changé : toutes les tablettes ont déjà la version $($avant.stable.versionCode)." }
    $nom = $avant.test.versionName
    Assert-EtiquetteLibre (Get-NomEtiquette 'stable' $nom $Version) $etiquettes
    $pb = @(Test-ApkPublie $avant.test 'version-test.json' | Where-Object { $_ })
    if ($pb.Count) { throw "Publication arrêtée, rien n'a été changé : $($pb -join ' ; ')." }
    Confirm-StableCadence
}
Write-Host "Contrôles : $nom ($Version) peut être publiée." -ForegroundColor Green

# Configuration et fichiers d'aujourd'hui dans un dossier à part.
$dossier = Join-Path ([System.IO.Path]::GetTempPath()) "papote-essai-ligne-$([guid]::NewGuid().ToString('N'))"
New-Item -ItemType Directory -Force (Join-Path $dossier 'public') | Out-Null
Copy-Item (Join-Path $Racine 'maj/firebase.json') $dossier
foreach ($p in @(@('version.json', $avant.stable), @('version-test.json', $avant.test))) {
    [System.IO.File]::WriteAllText((Join-Path $dossier "public/$($p[0])"), ($p[1] | ConvertTo-Json), (New-Object System.Text.UTF8Encoding $false))
}
Invoke-EssaiFirebase (Join-Path $dossier 'firebase.json')

if ($Essai) {
    Write-Host 'Essai seulement : tout est prêt, rien n''a été publié pour les tablettes.' -ForegroundColor Yellow
    return
}

if ($Canal -eq 'test') { & (Join-Path $Racine 'installation/publier-mise-a-jour.ps1') -Test -Fichier $Apk }
else { & (Join-Path $Racine 'installation/promouvoir-mise-a-jour.ps1') }

# Ce qui est vraiment en ligne, relu à la fin. En test, la version de toutes les tablettes ne doit pas avoir bougé.
$apres = Get-PublishedFeeds
if ($apres.test.versionCode -ne $Version) { throw "ATTENTION : version-test.json annonce $($apres.test.versionCode), pas $Version." }
$attendu = if ($Canal -eq 'test') { $avant.stable.versionCode } else { $Version }
if ($apres.stable.versionCode -ne $attendu) { throw "ATTENTION : version.json annonce $($apres.stable.versionCode), pas $attendu." }
$bilan = "En ligne : toutes les tablettes $($apres.stable.versionName) ($($apres.stable.versionCode)), tablettes de test $($apres.test.versionName) ($($apres.test.versionCode))."
Write-Host $bilan -ForegroundColor Green
if ($env:GITHUB_STEP_SUMMARY) { [System.IO.File]::AppendAllText($env:GITHUB_STEP_SUMMARY, "$bilan`n") }
} finally { Pop-Location }
