# Essais de « Publier la tablette » (outils/tablette/publier-depuis-github.ps1) avec les VRAIS scripts de publication de
# la branche de la tablette, dans un faux dépôt : seuls le web (Invoke-WebRequest) et firebase sont remplacés.
# Lancer : pwsh installation/tests/publier-depuis-github.tests.ps1
# PAPOTE_BRANCHE_TABLETTE : autre branche de la tablette à essayer (par défaut celle des clients).
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'outils-essais.ps1')
$depot = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$outil = Join-Path $depot 'outils/tablette/publier-depuis-github.ps1'
$branche = if ($env:PAPOTE_BRANCHE_TABLETTE) { $env:PAPOTE_BRANCHE_TABLETTE } else { 'claude/project-thread-cmnwxy' }
$base = Join-Path ([System.IO.Path]::GetTempPath()) "papote-publier-$([guid]::NewGuid().ToString('N'))"
New-Item -ItemType Directory -Force $base | Out-Null
git -C $depot fetch -q --depth 1 origin $branche
if ($LASTEXITCODE) { throw "Branche $branche illisible" }
git -C $depot archive -o (Join-Path $base 'scripts.zip') FETCH_HEAD installation/canal-maj.ps1 installation/maj-commun.ps1 installation/publier-mise-a-jour.ps1 installation/promouvoir-mise-a-jour.ps1 maj/firebase.json
if ($LASTEXITCODE) { throw 'Scripts de publication introuvables sur la branche de la tablette' }

$global:essaiSite = @{}
$global:essaiApk = @{}
$global:essaiFirebase = @()
$global:essaiRefus = $false
$global:essaiRacine = ''

function global:Invoke-WebRequest {
    param($Uri, $Headers, $TimeoutSec, $OutFile, [switch]$UseBasicParsing, [switch]$PassThru)
    $u = [string]$Uri
    if ($u -match 'papote-maj\.web\.app/(.+)$') { return [pscustomobject]@{ StatusCode = 200; Content = $global:essaiSite[$Matches[1]] } }
    $m = [regex]::Match($u, '/([0-9a-f]{40})/(installation/.+)$')
    if ($global:essaiApk[$m.Groups[1].Value]) { [System.IO.File]::WriteAllBytes($OutFile, $global:essaiApk[$m.Groups[1].Value]) }
    else { Copy-Item (Join-Path $global:essaiRacine $m.Groups[2].Value) $OutFile -Force }
    return [pscustomobject]@{ StatusCode = 200 }
}
function global:firebase {
    $global:essaiFirebase += ($args -join ' ')
    if ($args[0] -eq 'hosting:channel:deploy') { $global:LASTEXITCODE = [int]$global:essaiRefus; return }
    foreach ($f in 'version.json', 'version-test.json') { $global:essaiSite[$f] = [System.IO.File]::ReadAllText((Join-Path $global:essaiRacine "maj/public/$f")) }
    $global:LASTEXITCODE = 0
}

function New-Situation {
    $d = Join-Path $base ([guid]::NewGuid().ToString('N'))
    $nu = Join-Path $d 'github.com/tanguyreynaud/Papote-.git'
    git init -q --bare $nu
    $r = Join-Path $d 'depot'
    git init -q -b essai $r
    git -C $r config user.email essai@exemple.invalid
    git -C $r config user.name Essai
    git -C $r config core.autocrlf false
    git -C $r remote add origin ($nu -replace '\\', '/')
    Expand-Archive (Join-Path $base 'scripts.zip') -DestinationPath $r
    New-Item -ItemType Directory -Force (Join-Path $r 'android/app') | Out-Null
    [System.IO.File]::WriteAllText((Join-Path $r '.gitignore'), "maj/public/`n")
    [System.IO.File]::WriteAllText((Join-Path $r 'android/app/build.gradle.kts'), "versionCode = 200`nversionName = `"3.0.1`"`n")
    $ancien = New-Object byte[] (600KB); $ancien[3] = 9
    [System.IO.File]::WriteAllBytes((Join-Path $r 'installation/Papote.apk'), $ancien)
    git -C $r add -A
    git -C $r commit -q -m 'Code 3.0.1'
    git -C $r push -q origin HEAD
    $commit = (git -C $r rev-parse HEAD).Trim()
    $sha = (Get-FileHash (Join-Path $r 'installation/Papote.apk') -Algorithm SHA256).Hash.ToLower()
    $global:essaiApk = @{ ('1' * 40) = $ancien }
    $e = ConvertTo-TexteVersion (New-EntreeEssai 190 '3.0.0' ('1' * 40) $sha)
    $global:essaiSite = @{ 'version.json' = $e; 'version-test.json' = $e }
    $global:essaiFirebase = @()
    $global:essaiRefus = $false
    $global:essaiRacine = $r
    $a = Join-Path $d 'apk'
    New-Item -ItemType Directory -Force $a | Out-Null
    $neuf = New-Object byte[] (700KB); $neuf[5] = 7
    [System.IO.File]::WriteAllBytes((Join-Path $a 'Papote-3.0.1-200.apk'), $neuf)
    $shaNeuf = (Get-FileHash (Join-Path $a 'Papote-3.0.1-200.apk') -Algorithm SHA256).Hash.ToLower()
    [System.IO.File]::WriteAllText((Join-Path $a 'info.json'), ([ordered]@{ commit = $commit; versionCode = 200; versionName = '3.0.1'; sha256 = $shaNeuf } | ConvertTo-Json))
    return [pscustomobject]@{ r = $r; commit = $commit; apk = $a; sha = $shaNeuf }
}
function Get-Code($fichier) { return [int](($global:essaiSite[$fichier] | ConvertFrom-Json).versionCode) }
function Assert-RienChange($s) {
    Assert-Vrai ((Get-Code 'version.json') -eq 190 -and (Get-Code 'version-test.json') -eq 190) 'versions en ligne inchangées'
    Assert-Vrai ((git -C $s.r rev-parse HEAD).Trim() -eq $s.commit -and -not (git -C $s.r tag -l)) 'ni commit ni étiquette'
    Assert-Vrai (-not @($global:essaiFirebase | Where-Object { $_ -like 'deploy*' }).Count) 'aucune mise en ligne'
}

try {
    Test-Cas 'essai : tout contrôlé, rien ne change' {
        $s = New-Situation
        & $outil -Racine $s.r -Canal test -Version 200 -Commit $s.commit -Apk $s.apk -Essai
        Assert-RienChange $s
        Assert-Vrai ($global:essaiFirebase.Count -eq 1) 'une seule mise en ligne, à part'
    }
    Test-Cas 'clé sans le droit de publier : arrêt avant d''user le numéro' {
        $s = New-Situation
        $global:essaiRefus = $true
        Assert-Erreur { & $outil -Racine $s.r -Canal test -Version 200 -Commit $s.commit -Apk $s.apk } "la mise en ligne d'essai a échoué"
        Assert-RienChange $s
    }
    Test-Cas 'branche qui a bougé, autre numéro, APK d''un autre commit : refusés' {
        $s = New-Situation
        Assert-Erreur { & $outil -Racine $s.r -Canal test -Version 200 -Commit ('a' * 40) -Apk $s.apk } 'la branche a bougé'
        Assert-Erreur { & $outil -Racine $s.r -Canal test -Version 201 -Commit $s.commit -Apk $s.apk } 'porte la version 3.0.1 (200)'
        $info = Join-Path $s.apk 'info.json'
        [System.IO.File]::WriteAllText($info, ([System.IO.File]::ReadAllText($info) -replace $s.commit, ('b' * 40)))
        Assert-Erreur { & $outil -Racine $s.r -Canal test -Version 200 -Commit $s.commit -Apk $s.apk } 'compilé depuis le commit bbbbbbbb'
        Assert-RienChange $s
    }
    Test-Cas 'toutes les tablettes : refusé tant que la version n''est pas passée par le test' {
        $s = New-Situation
        Assert-Erreur { & $outil -Racine $s.r -Canal toutes -Version 200 -Commit $s.commit -Urgence } 'la version en test est la 190, pas la 200'
        Assert-RienChange $s
    }
    Test-Cas 'test, puis toutes les tablettes : même APK, étiquettes, garde des 30 jours' {
        $s = New-Situation
        & $outil -Racine $s.r -Canal test -Version 200 -Commit $s.commit -Apk $s.apk
        Assert-Vrai ((Get-Code 'version-test.json') -eq 200 -and (Get-Code 'version.json') -eq 190) 'test en 200, les autres en 190'
        Assert-Erreur { & $outil -Racine $s.r -Canal test -Version 200 -Commit (git -C $s.r rev-parse HEAD).Trim() -Apk $s.apk } 'déjà la 200'
        Assert-Erreur { & $outil -Racine $s.r -Canal toutes -Version 200 -Commit $s.commit } "pas d'urgence"
        Assert-Vrai ((Get-Code 'version.json') -eq 190) 'toujours 190 sans urgence'
        & $outil -Racine $s.r -Canal toutes -Version 200 -Commit $s.commit -Urgence
        $v = $global:essaiSite['version.json'] | ConvertFrom-Json
        Assert-Vrai ($v.versionCode -eq 200 -and $v.sha256 -eq $s.sha) 'toutes en 200, avec l''APK essayé'
        $tags = (git -C $s.r ls-remote --tags origin) -join ' '
        Assert-Vrai ($tags -like '*tablette-test-v3.0.1-200*' -and $tags -like '*tablette-v3.0.1-200*') 'deux étiquettes sur GitHub'
        $msg = (git -C $s.r for-each-ref --format='%(contents)' refs/tags/tablette-v3.0.1-200) -join "`n"
        Assert-Vrai ($msg -like "*source: $($s.commit)*") 'code compilé noté'
    }
} finally {
    Remove-Item -Recurse -Force $base -ErrorAction SilentlyContinue
    foreach ($f in 'Invoke-WebRequest', 'firebase', 'Read-Host') { Remove-Item "function:global:$f" -ErrorAction SilentlyContinue }
}
Complete-Essais
