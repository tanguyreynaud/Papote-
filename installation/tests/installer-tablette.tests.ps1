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
# Faux adb partagé avec installer-fenetre.tests.ps1 (faux-adb.sh, 23/12).
$fauxAdb = Get-Content -Raw (Join-Path $PSScriptRoot 'faux-adb.sh')
$bin = Join-Path $dossier 'bin'
New-Item -ItemType Directory -Force -Path $bin | Out-Null
[IO.File]::WriteAllText((Join-Path $bin 'adb'), $fauxAdb.Replace("`r`n", "`n"))
& chmod +x (Join-Path $bin 'adb')
# Lanceur : pas d'internet, pas d'attente réelle (Start-Sleep), le reste tel quel.
$lanceur = Join-Path $dossier 'lancer.ps1'
@'
function global:Invoke-RestMethod {
    if (-not $env:FAKE_PUBLIEE) { throw 'pas d''internet (essai)' }
    [pscustomobject]@{ versionCode = [int]$env:FAKE_PUBLIEE; versionName = "2.99.$env:FAKE_PUBLIEE"; url = 'https://exemple.test/x.apk'; sha256 = 'a' * 64 }
}
function global:Invoke-WebRequest { Add-Content (Join-Path $env:FAKE_DIR 'journal') 'TELECHARGEMENT'; throw 'pas d''internet (essai)' }
function global:Start-Sleep { param([int]$Seconds, [int]$Milliseconds) }
$s = $args[0]; $h = @{}
for ($i = 1; $i -lt $args.Count; $i++) {
    $nom = $args[$i].TrimStart('-')
    if ($i + 1 -lt $args.Count -and $args[$i + 1] -notmatch '^-') { $i++; $h[$nom] = $args[$i] } else { $h[$nom] = $true }
}
& $s @h
exit $LASTEXITCODE
'@ | Set-Content -Path $lanceur -Encoding UTF8

# Une installation : renvoie la sortie, le code de sortie, l'état final du faux appareil et le journal des appels.
function Installer([hashtable]$faux = @{}, [string[]]$options = @('-Oui', '-SansControle'), [string]$entree = '') {
    $etat = Join-Path $dossier ("t" + [guid]::NewGuid().ToString('N').Substring(0, 8))
    New-Item -ItemType Directory -Force -Path $etat | Out-Null
    $env:FAKE_DIR = $etat
    foreach ($k in 'FAKE_DEBRANCHE', 'FAKE_SIM', 'FAKE_WEBVIEW', 'FAKE_WIFI', 'FAKE_KIOSQUE', 'FAKE_VC', 'FAKE_SDK', 'FAKE_INSTALL_VC', 'FAKE_PERD', 'FAKE_PUBLIEE', 'FAKE_VOIX', 'FAKE_CHARGE', 'FAKE_CASQUE', 'FAKE_MICRO', 'FAKE_RESTE_ALLUMEE') { Remove-Item "env:$k" -ErrorAction SilentlyContinue }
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
    foreach ($f in Get-ChildItem (Join-Path $etat 's') -File -ErrorAction SilentlyContinue) { $s[$f.Name] = "$(Get-Content $f.FullName -Raw)".Trim() }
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
    Assert-Vrai ($r.Etat.vc -eq '255') 'appli installée'
    Assert-Vrai ($r.Etat.stayon -eq '7') 'écran allumé sur le chargeur'
}

Write-Host 'installer-tablette.ps1 (faux adb)'

# Moteur des pages trop ancien : pendant une installation, rien n'est demandé (28/12, Tanguy a tourné en rond ici).
foreach ($sim in 'LOADED', 'ABSENT') {
    Test-Cas "moteur des pages : pas de copie sur le PC (carte SIM $sim) → aucune question, l'installation va au bout et le dit" {
        $env:PAPOTE_FENETRE = '1'
        try { $r = Installer @{ FAKE_WEBVIEW = '127.0.6533.103'; FAKE_SIM = $sim } @('-SansControle') "O`n`n" } finally { Remove-Item env:PAPOTE_FENETRE -ErrorAction SilentlyContinue }
        Assert-Vrai ($r.Code -eq 0) "code 0 (sortie : $($r.Sortie))"
        Assert-Vrai ($r.Sortie -match 'laissé en version 127') 'dit que le moteur est resté'
        Assert-Vrai ($r.Sortie -notmatch 'compte Google|Retirez la carte SIM|"id":"moteur') 'ni compte Google, ni carte SIM, ni question'
        Assert-Vrai (-not ($r.Journal -match 'pm enable com.android.vending')) 'Play Store jamais ouvert'
    }
}
# Préparer la copie : jamais de compte Google avec une carte SIM dedans (17/12, numéro de T-003 rattaché au compte de
# l'installateur : un appel vidéo Google Meet vers la tablette faisait sonner son téléphone).
foreach ($sim in 'LOADED', 'PIN_REQUIRED') {
    Test-Cas "moteur des pages, préparer la copie : carte SIM $sim → arrêt net, Play Store jamais ouvert" {
        $installeur = Join-Path $PSScriptRoot '..\maj-moteur-pages.ps1'
        $r = Installer @{ FAKE_WEBVIEW = '127.0.6533.103'; FAKE_SIM = $sim } @('-CompteGoogle')
        Assert-Vrai ($r.Sortie -match 'carte SIM est encore dans la tablette') "le dit (sortie : $($r.Sortie))"
        Assert-Vrai (-not ($r.Journal -match 'pm enable com.android.vending')) 'Play Store pas réactivé'
    }
}
# Copie du moteur faite sur la tablette d'atelier (moteur-pages-atelier.ps1) : posée sans compte Google.
$copie = Join-Path $PSScriptRoot '..\moteur-pages\151.0.7000.1'
function Poser-Copie($abi) {
    New-Item -ItemType Directory -Force -Path $copie | Out-Null
    'x' | Set-Content (Join-Path $copie 'base.apk')
    'x' | Set-Content (Join-Path $copie 'split_config.arm64_v8a.apk')
    New-Item -ItemType Directory -Force -Path (Join-Path $copie 'bibliotheque') | Out-Null
    'x' | Set-Content (Join-Path $copie 'bibliotheque/base.apk')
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
        $poses = @($r.Journal | Where-Object { $_ -match '^install' })
        Assert-Vrai ($poses[0] -match 'bibliotheque' -and $poses[1] -match '^install-multiple') 'la bibliothèque posée avant le moteur'
        Assert-Vrai (-not ($r.Journal -match 'pm enable com.android.vending')) 'Play Store jamais ouvert'
        Assert-Vrai ($r.Sortie -notmatch 'Retirez la carte SIM|compte Google \(le vôtre') 'aucune connexion Google'
    }
    Test-Cas 'moteur des pages : copie d''un autre processeur → ignorée, rien n''est demandé' {
        Poser-Copie 'armeabi-v7a'
        $installeur = Join-Path $PSScriptRoot '..\maj-moteur-pages.ps1'
        $r = Installer @{ FAKE_WEBVIEW = '127.0.6533.103'; FAKE_SIM = 'LOADED' } @() 'passer'
        Assert-Vrai (-not ($r.Journal -match 'install-multiple')) 'copie pas posée'
        Assert-Vrai ($r.Sortie -match 'laissé en version 127' -and $r.Sortie -notmatch 'carte SIM|compte Google') 'on continue sans rien demander'
    }
# Seulement la fausse copie : le dossier moteur-pages garde les vraies copies de l'atelier quand les essais tournent sur le PC.
} finally { Remove-Item $copie -Recurse -Force -ErrorAction SilentlyContinue }
Test-Cas 'moteur des pages, préparer la copie : sans carte SIM → Play Store ouvert puis recoupé' {
    $installeur = Join-Path $PSScriptRoot '..\maj-moteur-pages.ps1'
    $r = Installer @{ FAKE_WEBVIEW = '127.0.6533.103' } @('-CompteGoogle') ''
    Assert-Vrai ($r.Journal -match 'pm enable com.android.vending') 'Play Store réactivé le temps de la mise à jour'
    Assert-Vrai ($r.Journal -match 'pm disable-user --user 0 com.android.vending') 'puis recoupé'
}

# Copier le moteur d'une tablette à jour : il faut aussi sa bibliothèque (Android 10+), sinon les autres la refusent.
$copieFaite = Join-Path $PSScriptRoot '..\moteur-pages\152.0.9999.1'
try {
    Test-Cas 'copier le moteur d''une tablette à jour → moteur et bibliothèque rangés sur le PC, puis posés sur la suivante' {
        $installeur = Join-Path $PSScriptRoot '..\moteur-pages-atelier.ps1'
        $r = Installer @{ FAKE_WEBVIEW = '152.0.9999.1' } @()
        Assert-Vrai (Test-Path (Join-Path $copieFaite 'base.apk')) "moteur copié (sortie : $($r.Sortie))"
        Assert-Vrai (Test-Path (Join-Path $copieFaite 'bibliotheque/base.apk')) 'bibliothèque copiée'
        Assert-Vrai (-not ($r.Journal -match '^install|pm (enable|disable)|settings put')) 'rien changé sur la tablette'
        $installeur = Join-Path $PSScriptRoot '..\maj-moteur-pages.ps1'
        $r = Installer @{ FAKE_WEBVIEW = '127.0.6533.103'; FAKE_WEBVIEW_COPIE = '152.0.9999.1' } @()
        Assert-Vrai ($r.Sortie -match '127\.0\.6533\.103 → 152\.0\.9999\.1') "posé sur la suivante (sortie : $($r.Sortie))"
    }
    Test-Cas 'copie sans sa bibliothèque → pas utilisée' {
        Remove-Item (Join-Path $copieFaite 'bibliotheque') -Recurse -Force
        $installeur = Join-Path $PSScriptRoot '..\maj-moteur-pages.ps1'
        $r = Installer @{ FAKE_WEBVIEW = '127.0.6533.103' } @()
        Assert-Vrai (-not ($r.Journal -match '^install')) 'rien posé'
        Assert-Vrai ($r.Sortie -match 'laissé en version 127') 'le dit'
    }
} finally { Remove-Item $copieFaite -Recurse -Force -ErrorAction SilentlyContinue }

Test-Cas 'installation normale : tout est posé, « Terminé ! », code 0' {
    $r = Installer
    Assert-Complete $r
    Assert-Vrai ($r.Sortie -match 'Terminé !') 'Terminé'
    Assert-Vrai ($r.Code -eq 0) "code 0 (reçu $($r.Code))"
    Assert-Vrai ($r.Sortie -notmatch 'Bienvenue') 'plus d''écran « Bienvenue » annoncé (09/12)'
    Assert-Vrai (@($r.Journal -match 'etape bilan --ez finie true').Count -eq 1) 'la tablette dit « Installation réussie »'
    Assert-Vrai ($r.Sortie -match 'La tablette est éteinte') "puis s'éteint (sortie : $($r.Sortie))"
}

Test-Cas 'la tablette refuse de s''éteindre : installation réussie quand même, le geste à la main est dit' {
    $r = Installer @{ FAKE_RESTE_ALLUMEE = '1' }
    Assert-Vrai ($r.Code -eq 0 -and $r.Sortie -match 'Terminé ! La tablette affiche Papote') "réussie (sortie : $($r.Sortie))"
    Assert-Vrai ($r.Sortie -match 'Éteindre pour le colis') 'dit comment l''éteindre à la main'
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
    $r = Installer @{ FAKE_KIOSQUE = '1'; FAKE_VC = '255' }
    Assert-Vrai ($r.Sortie -match 'Mode kiosque déjà actif') 'kiosque reconnu'
    Assert-Vrai ($r.Sortie -match 'Terminé !') 'Terminé'
}

Test-Cas 'deuxième lancement en kiosque sans Wi-Fi : l''écran Wi-Fi (qui ne peut pas s''ouvrir) n''est pas attendu' {
    $r = Installer @{ FAKE_KIOSQUE = '1'; FAKE_VC = '255'; FAKE_WIFI = '0' } @('-SansControle') "O`n`n`n`n"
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

Test-Cas 'version trop ancienne installée (pas d''internet, version d''avant « chez Papote ») : « NE PAS ENVOYER », code 1' {
    $r = Installer @{ FAKE_INSTALL_VC = '254' }
    Assert-Vrai ($r.Sortie -match 'NE PAS ENVOYER') "NE PAS ENVOYER (sortie : $($r.Sortie))"
    Assert-Vrai ($r.Sortie -match 'version 254, trop ancienne') 'dit la version trouvée'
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
    Assert-Vrai ($fin.Count -eq 1 -and $fin[0].ok -eq $true -and $fin[0].eteinte -eq $true) "une fin réussie, tablette éteinte (sortie : $($r.Sortie))"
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

# 28/12, première vraie installation (Tanguy) : fenêtre fermée en route, voix ratée, tout à refaire.
$dejaReussis = Join-Path $dossier 'controle-reussis-SER123.txt'
function Installer-Controle([hashtable]$faux, [string[]]$options, [string]$entree) {
    $env:PAPOTE_FENETRE = '1'
    try { return Installer $faux $options $entree } finally { Remove-Item env:PAPOTE_FENETRE -ErrorAction SilentlyContinue }
}
Test-Cas 'contrôle : seul l''essai raté est refait, puis tout est oublié à la fin' {
    Remove-Item $dejaReussis -ErrorAction SilentlyContinue
    # Installer, son, casque, prêt au micro, micro raté (niveau trop bas), caméra ; refaire ; micro encore ; continuer.
    $r = Installer-Controle @{ FAKE_CASQUE = '1'; FAKE_MICRO = '10' } @() "O`nO`nO`n`nO`nO`n`nN"
    $q = @(Messages-Fenetre $r | Where-Object { $_.t -eq 'question' } | ForEach-Object { $_.id })
    Assert-Vrai (($q -join ',') -eq 'confirmer,controle,controle,micro-pret,controle,controle-refaire,micro-pret,controle-refaire') "questions (reçu $($q -join ','))"
    Assert-Vrai (@($r.Journal | Where-Object { $_ -match 'etape son' }).Count -eq 2) 'son joué deux fois au premier tour, plus jamais ensuite'
    Assert-Vrai ((Get-Content $dejaReussis) -contains 'Caméra' -and (Get-Content $dejaReussis) -notcontains 'Micro') 'essais réussis gardés'
    # Relancée : « Reprendre » avec la même tablette, seul le micro est demandé.
    $r = Installer-Controle @{ FAKE_KIOSQUE = '1'; FAKE_VC = '255' } @('-Reprise', 'SER123') "`nO"
    $m = Messages-Fenetre $r
    $q = @($m | Where-Object { $_.t -eq 'question' } | ForEach-Object { $_.id })
    Assert-Vrai (($q -join ',') -eq 'micro-pret,controle') "reprise : seulement le micro (reçu $($q -join ','))"
    $fin = @($m | Where-Object { $_.t -eq 'fin' })[0]
    Assert-Vrai ($fin.ok -and $fin.finie) "fin réussie (sortie : $($r.Sortie))"
    Assert-Vrai (-not (Test-Path $dejaReussis)) 'essais oubliés une fois l''installation finie'
}
Test-Cas 'fenêtre fermée pendant le contrôle : la tablette revient à Papote, pas de « erreur imprévue »' {
    $r = Installer-Controle @{} @('-Reprise', 'SER123') '<EOF>'
    Assert-Vrai ($r.Journal[-1] -match 'ControleActivity --es etape fin') "écran rendu (dernier appel : $($r.Journal[-1]))"
    $fin = @(Messages-Fenetre $r | Where-Object { $_.t -eq 'fin' })
    Assert-Vrai ($fin.Count -eq 1 -and "$($fin[0].raisons)" -eq 'La fenêtre a été fermée.' -and $r.Sortie -notmatch 'erreur imprévue') "raison claire (sortie : $($r.Sortie))"
}
Test-Cas 'reprendre avec une autre tablette : demandé, « Arrêter » ne touche à rien' {
    $r = Installer-Controle @{} @('-SansControle', '-Reprise', 'AUTRE99') 'N'
    $q = @(Messages-Fenetre $r | Where-Object { $_.t -eq 'question' })
    Assert-Vrai ($q.Count -eq 1 -and $q[0].id -eq 'autre-tablette') 'question posée'
    Assert-Vrai (-not ($r.Journal -match '^install|settings put')) 'rien installé'
}
foreach ($n in 0, 1, 2, 9) {
    Test-Cas "voix française qui arrive après $n autorisation(s) : $(if ($n -lt 4) { 'bonne' } else { 'ratée, dite' }), et l'autorisation est toujours retirée" {
        $r = Installer @{ FAKE_VOIX = "$n" } @('-Oui')
        $a = @($r.Journal | Where-Object { $_ -match 'whitelist 10205' })
        Assert-Vrai ($a.Count -and $a[-1] -match 'remove') "retirée (reçu $($a -join ' | '))"
        Assert-Vrai (($r.Sortie -match 'OK  Voix de la tablette') -eq ($n -lt 4)) "résultat (sortie : $($r.Sortie))"
    }
}
Test-Cas 'version du canal déjà sur la tablette, mini-appli de charge déjà ouverte → ni téléchargement ni attente' {
    $r = Installer @{ FAKE_PUBLIEE = '258'; FAKE_VC = '258'; FAKE_CHARGE = '1' }
    Assert-Vrai ($r.Code -eq 0) "code 0 (sortie : $($r.Sortie))"
    Assert-Vrai (-not ($r.Journal -match 'TELECHARGEMENT|^install')) 'rien téléchargé ni posé'
    Assert-Vrai ($r.Sortie -notmatch 'attente du message Android') 'pas d''attente'
    $r = Installer @{ FAKE_PUBLIEE = '258'; FAKE_VC = '253' }
    Assert-Vrai ($r.Journal -match 'TELECHARGEMENT') 'ancienne version : téléchargée'
}
Test-Cas 'tablette d''essai réussie : fin bonne, dite « essai », jamais « Ne pas envoyer »' {
    $r = Installer-Controle @{} @('-SansControle', '-Canal', 'test') 'O'
    $fin = @(Messages-Fenetre $r | Where-Object { $_.t -eq 'fin' })
    Assert-Vrai ($fin.Count -eq 1 -and $fin[0].ok -and $fin[0].essai -and -not $fin[0].raisons) "fin ($($fin | ConvertTo-Json -Compress))"
}
Test-Cas 'aucune version assez récente publiée pour les clients : dit tout de suite, tablette pas touchée' {
    $r = Installer @{ FAKE_PUBLIEE = '253' }
    Assert-Vrai ($r.Code -eq 1 -and $r.Sortie -match 'Pas encore possible pour un client') "refus (sortie : $($r.Sortie))"
    Assert-Vrai (-not ($r.Journal -match '^install|set-device-owner|reboot')) 'rien fait'
}

Remove-Item -Recurse -Force $dossier -ErrorAction SilentlyContinue
Complete-Essais
# Le dernier faux lancement sortait en 1 (essai voulu) : sans ceci, la CI prenait ce code pour un échec.
exit 0
