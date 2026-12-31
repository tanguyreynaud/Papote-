# Essais de la fenêtre « Installer une tablette » (installer-fenetre.ps1, 23/12) sans navigateur ni tablette : le
# serveur local est lancé avec le faux adb (faux-adb.sh) ; on joue le rôle de la page (évènements, boutons).
# Lancer : pwsh installation/tests/installer-fenetre.tests.ps1 (Linux seulement, comme installer-tablette.tests.ps1).
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'outils-essais.ps1')

if ($PSVersionTable.PSVersion.Major -lt 6 -or $IsWindows) { Write-Host 'Essais de la fenêtre : seulement sous Linux (faux adb en bash).'; exit 0 }

$serveur = Join-Path $PSScriptRoot '..\installer-fenetre.ps1'
$dossier = Join-Path ([IO.Path]::GetTempPath()) "papote-fenetre-$PID"
$bin = Join-Path $dossier 'bin'
New-Item -ItemType Directory -Force -Path $bin | Out-Null
[IO.File]::WriteAllText((Join-Path $bin 'adb'), (Get-Content -Raw (Join-Path $PSScriptRoot 'faux-adb.sh')).Replace("`r`n", "`n"))
& chmod +x (Join-Path $bin 'adb')
# Faux node : seul preparer-tablette.js répond (stock de l'admin), avec deux achats possibles si FAKE_CHOIX est posé.
$fauxNode = @'
#!/bin/bash
if [[ "$*" == *suivre-installation* ]]; then echo "$PAPOTE_SUIVI" | base64 -d >> $FAKE_DIR/suivi; echo >> $FAKE_DIR/suivi; exit 0; fi
if [[ "$*" == *preparer-tablette* ]]; then
  echo "$*" >> $FAKE_DIR/stock
  if [[ "$*" == *--effacer* ]]; then
    [ -n "$FAKE_PANNE" ] && { echo "pas de réseau" >&2; exit 1; }
    echo "(node:1) avertissement" >&2
    [ -n "$FAKE_BLOQUE" ] && printf 'BLOQUE\t%s\n' "$FAKE_BLOQUE" || printf 'FICHE\tT-004\tRevenue\n'
    exit 0
  fi
  if [[ "$*" == *--etat* ]]; then [ -n "$FAKE_BLOQUE" ] && printf 'BLOQUE\t%s\n' "$FAKE_BLOQUE"; exit 0; fi
  if [[ "$*" == *--echec* ]]; then exit 0; fi
  if [ -n "$FAKE_BLOQUE" ]; then echo "$FAKE_BLOQUE"; exit 5; fi
  # Stock injoignable la première fois.
  if [ -n "$FAKE_PANNE" ] && [ ! -f $FAKE_DIR/panne ]; then touch $FAKE_DIR/panne; echo "pas de réseau" >&2; exit 1; fi
  # Boîtes numérotées à la réception du colis (Papote Admin).
  if [ -n "$FAKE_NUMEROS" ]; then
    if [[ "$*" != *--numero* ]]; then
      printf 'NUMERO\tT-005\tTab 60 Pro · Cdiscount · commande n° 4471\nNUMERO\tT-006\tTab 60 Pro · Amazon · commande n° 902-118\n'
      exit 4
    fi
    [[ "$*" == *"--numero T-006"* ]] && v="T-006 : Tab 60 Pro · Amazon · commande n° 902-118" || v="T-005 : Tab 60 Pro · Cdiscount · commande n° 4471"
    echo "Tablette $v."
    echo ">>> Écrivez ${v%% *} sur le carton."
    exit 0
  fi
  if [[ "$*" != *--achat* ]] && [ -n "$FAKE_CHOIX" ]; then
    printf 'CHOIX\ta1\tTab 60 Pro · Cdiscount · commande n° 4471 · achetée le 18/12/2026 · 168,00 € (3 pas encore installées)\n'
    printf 'CHOIX\ta2\tTab 60 Pro · Amazon · commande n° 902-118 · achetée le 20/12/2026 · 172,90 € (2 pas encore installées)\n'
    exit 3
  fi
  [[ "$*" == *"--achat a2"* ]] && v="Amazon · commande n° 902-118" || v="Cdiscount · commande n° 4471"
  echo "Tablette T-004 : Tab 60 Pro · $v · achetée le 18/12/2026 · 168,00 €."
  echo ">>> Écrivez T-004 sur le carton."
fi
exit 0
'@
[IO.File]::WriteAllText((Join-Path $bin 'node'), $fauxNode.Replace("`r`n", "`n"))
& chmod +x (Join-Path $bin 'node')
$lanceur = Join-Path $dossier 'lancer.ps1'
@'
function global:Invoke-RestMethod { throw 'pas d''internet (essai)' }
function global:Invoke-WebRequest { throw 'pas d''internet (essai)' }
function global:Start-Sleep { param([int]$Seconds, [int]$Milliseconds) }
$s = $args[0]; $h = @{}
for ($i = 1; $i -lt $args.Count; $i++) {
    $nom = $args[$i].TrimStart('-')
    if ($i + 1 -lt $args.Count -and $args[$i + 1] -notmatch '^-') { $i++; $h[$nom] = $args[$i] } else { $h[$nom] = $true }
}
& $s @h
exit $LASTEXITCODE
'@ | Set-Content -Path $lanceur -Encoding UTF8
$pathOrigine = $env:PATH
$pwsh = (Get-Process -Id $PID).Path
$jeton = 'jeton-essai-0123456789'

# Démarre le serveur (faux appareil $faux) ; renvoie l'adresse de base et le processus.
function Demarrer([hashtable]$faux = @{}, [string[]]$EnPlus = @()) {
    $etat = Join-Path $dossier ("t" + [guid]::NewGuid().ToString('N').Substring(0, 8))
    New-Item -ItemType Directory -Force -Path $etat | Out-Null
    $env:FAKE_DIR = $etat
    foreach ($k in 'FAKE_CHOIX', 'FAKE_NUMEROS', 'FAKE_BLOQUE', 'FAKE_PANNE', 'PAPOTE_SILENCE', 'FAKE_DEBRANCHE', 'FAKE_SIM', 'FAKE_WEBVIEW', 'FAKE_WIFI', 'FAKE_KIOSQUE', 'FAKE_VC', 'FAKE_SDK', 'FAKE_INSTALL_VC', 'FAKE_PERD', 'FAKE_TELEPHONE', 'FAKE_CARACTERE', 'FAKE_USINE_RATE', 'FAKE_SIM_DEDANS') { Remove-Item "env:$k" -ErrorAction SilentlyContinue }
    foreach ($k in $faux.Keys) { Set-Item "env:$k" $faux[$k] }
    $env:PATH = "$bin$([IO.Path]::PathSeparator)$pathOrigine"
    $env:USERPROFILE = $dossier
    $env:TEMP = $dossier
    # Stock relié seulement quand l'essai le demande (FAKE_CHOIX ou FAKE_STOCK) : jamais de vraie clé ici.
    $cle = Join-Path (Join-Path $dossier '.papote') 'cle-admin-firebase.json'
    if ($faux.ContainsKey('FAKE_CHOIX') -or $faux.ContainsKey('FAKE_NUMEROS') -or $faux.ContainsKey('FAKE_STOCK')) { New-Item -ItemType Directory -Force (Split-Path $cle) | Out-Null; '{}' | Set-Content $cle }
    else { Remove-Item $cle -ErrorAction SilentlyContinue }
    $l = New-Object Net.Sockets.TcpListener ([Net.IPAddress]::Loopback), 0; $l.Start(); $port = $l.LocalEndpoint.Port; $l.Stop()
    $p = Start-Process $pwsh -ArgumentList (@('-NoProfile', '-File', $serveur, '-Port', $port, '-SansNavigateur', '-SansMaj') + $EnPlus + @(
        '-Jeton', $jeton, '-Lanceur', $lanceur, '-Options', '-SansControle')) -PassThru -RedirectStandardOutput (Join-Path $etat 'serveur.txt')
    $base = "http://localhost:$port"
    for ($i = 0; $i -lt 100; $i++) {
        try { $null = Invoke-WebRequest "$base/?k=$jeton" -TimeoutSec 2; break } catch { Start-Sleep -Milliseconds 200 }
    }
    return [pscustomobject]@{ Base = $base; Proc = $p; Etat = $etat; Depuis = 0; Evts = New-Object Collections.ArrayList }
}
function Suivi($s) { @(Get-Content (Join-Path $s.Etat 'suivi') -ErrorAction SilentlyContinue | Where-Object { $_ } | ForEach-Object { $_ | ConvertFrom-Json }) }
function Action($s, $a, $v, $reprise) {
    Invoke-RestMethod -Method Post "$($s.Base)/api/action" -Headers @{ 'X-Papote' = $jeton } -ContentType 'application/json' -Body (@{ a = $a; v = $v; reprise = $reprise } | ConvertTo-Json -Compress)
}
# Lit les évènements jusqu'à ce que $condition soit vraie (ou 60 s).
function Attendre($s, [scriptblock]$condition) {
    $fin = (Get-Date).AddSeconds(60)
    while ((Get-Date) -lt $fin) {
        $r = Invoke-RestMethod "$($s.Base)/api/evenements?depuis=$($s.Depuis)" -Headers @{ 'X-Papote' = $jeton }
        foreach ($e in $r.e) { [void]$s.Evts.Add($e) }
        $s.Depuis = $r.n
        $trouve = @($s.Evts | Where-Object $condition)
        if ($trouve.Count) { return $trouve[0] }
        Start-Sleep -Milliseconds 200
    }
    throw "rien vu en 60 s (évènements : $(($s.Evts | ConvertTo-Json -Compress -Depth 4)))"
}
function Fermer($s) { try { Action $s 'fermer' } catch {}; $s.Proc | Wait-Process -Timeout 10 -ErrorAction SilentlyContinue; if (-not $s.Proc.HasExited) { $s.Proc.Kill() } }

Write-Host 'installer-fenetre.ps1 (faux adb, sans navigateur)'

Test-Cas 'sans le jeton : page et commandes refusées (une page web ouverte ailleurs ne peut rien lancer)' {
    $s = Demarrer
    try {
        $code = try { (Invoke-WebRequest "$($s.Base)/?k=mauvais" -SkipHttpErrorCheck).StatusCode } catch { 0 }
        Assert-Vrai ($code -eq 403) "page sans jeton : 403 (reçu $code)"
        $code = (Invoke-WebRequest -Method Post "$($s.Base)/api/action" -Body '{"a":"installer"}' -SkipHttpErrorCheck).StatusCode
        Assert-Vrai ($code -eq 403) "commande sans jeton : 403 (reçu $code)"
        $page = Invoke-WebRequest "$($s.Base)/?k=$jeton"
        Assert-Vrai ($page.StatusCode -eq 200 -and $page.Content -match 'Installer une tablette') 'page servie avec le jeton'
    } finally { Fermer $s }
}

Test-Cas '« Branchez la tablette » : n° de série et carte SIM dedans lus, pas les cartes d''avant ; téléphone seul = aucune' {
    $s = Demarrer @{ FAKE_SIM = 'READY' }
    try {
        Action $s 'lire' | Out-Null
        $l = Attendre $s { $_.t -eq 'lue' }
        Assert-Vrai ($l.serie -eq 'SER123' -and $l.iccid -eq '8933010000000000001' -and $l.carte -eq $true -and -not $l.erreur) "tablette lue ($($l | ConvertTo-Json -Compress))"
    } finally { Fermer $s }
    $s = Demarrer @{ FAKE_SIM_DEDANS = 'non' }
    try {
        Action $s 'lire' | Out-Null
        $l = Attendre $s { $_.t -eq 'lue' }
        Assert-Vrai ($l.serie -eq 'SER123' -and $l.iccid -eq '' -and $l.carte -eq $false) "sans carte ($($l | ConvertTo-Json -Compress))"
    } finally { Fermer $s }
    $s = Demarrer @{ FAKE_TELEPHONE = 'seul' }
    try {
        Action $s 'lire' | Out-Null
        $l = Attendre $s { $_.t -eq 'lue' }
        Assert-Vrai ($l.erreur -eq 'aucune') "téléphone seul : aucune tablette ($($l | ConvertTo-Json -Compress))"
    } finally { Fermer $s }
}

Test-Cas 'installation complète par la fenêtre : PC vérifié, question, « Oui », fin réussie, script terminé' {
    $s = Demarrer
    try {
        $null = Attendre $s { $_.t -eq 'pc-pret' }
        Action $s 'installer' | Out-Null
        $q = Attendre $s { $_.t -eq 'question' }
        Assert-Vrai ($q.id -eq 'confirmer') "question « Installer ? » (reçu $($q.id))"
        Action $s 'repondre' 'O' | Out-Null
        $f = Attendre $s { $_.t -eq 'fin' }
        Assert-Vrai ($f.ok -eq $true) "fin réussie ($($f | ConvertTo-Json -Compress))"
        $p = Attendre $s { $_.t -eq 'processus-fini' }
        Assert-Vrai ($p.code -eq 0) "code 0 (reçu $($p.code))"
        Assert-Vrai (@($s.Evts | Where-Object { $_.t -eq 'etape' }).Count -eq 4) 'quatre étapes reçues'
        $code = (Invoke-WebRequest -Method Post "$($s.Base)/api/action" -Headers @{ 'X-Papote' = $jeton } -Body '{"a":"installer"}' -SkipHttpErrorCheck).StatusCode
        Assert-Vrai ($code -eq 200) 'une autre installation peut repartir'
    } finally { Fermer $s }
}

Test-Cas 'suivi pour Papote Admin : « en cours » avec la tablette, fenêtre fermée = « arrêtée », puis « Reprendre » jusqu''à « finie »' {
    $s = Demarrer @{ FAKE_CHOIX = '1' }
    Action $s 'installer' 'test' | Out-Null
    $null = Attendre $s { $_.t -eq 'question' -and $_.id -eq 'confirmer' }
    Assert-Vrai (-not (Suivi $s).Count) 'rien de dit avant « Oui, installer »'
    Action $s 'repondre' 'O' | Out-Null
    $null = Attendre $s { $_.t -eq 'question' -and $_.id -eq 'commande' }
    Fermer $s
    $d = Suivi $s
    Assert-Vrai ($d[0].serie -eq 'SER123' -and $d[0].etat -eq 'en-cours' -and $d[0].modele -eq 'Tab 60 Pro' -and $d[0].essai) "début ($($d | ConvertTo-Json -Compress))"
    Assert-Vrai ($d[-1].etat -eq 'arretee') "arrêtée ($($d | ConvertTo-Json -Compress))"
    $s = Demarrer @{ FAKE_STOCK = '1' }
    try {
        Action $s 'installer' '' 'SER123' | Out-Null
        $f = Attendre $s { $_.t -eq 'fin' }
        Assert-Vrai ($f.ok -and $f.finie) "fin réussie ($($f | ConvertTo-Json -Compress))"
        Assert-Vrai (-not @($s.Evts | Where-Object { $_.t -eq 'question' }).Count) 'reprise : aucune question'
        $null = Attendre $s { $_.t -eq 'processus-fini' }
    } finally { Fermer $s }
    Assert-Vrai ((Suivi $s)[-1].etat -eq 'finie') "finie ($(Suivi $s | ConvertTo-Json -Compress))"
}

Test-Cas 'deux installations en même temps : la deuxième est refusée' {
    $s = Demarrer
    try {
        Action $s 'installer' | Out-Null
        $null = Attendre $s { $_.t -eq 'question' }
        $code = (Invoke-WebRequest -Method Post "$($s.Base)/api/action" -Headers @{ 'X-Papote' = $jeton } -Body '{"a":"installer"}' -SkipHttpErrorCheck).StatusCode
        Assert-Vrai ($code -eq 409) "409 (reçu $code)"
    } finally { Fermer $s }
}

Test-Cas 'carte SIM à code PIN : « Ne pas envoyer » avec la raison' {
    $s = Demarrer @{ FAKE_SIM = 'PIN_REQUIRED' }
    try {
        Action $s 'installer' | Out-Null
        $null = Attendre $s { $_.t -eq 'question' }
        Action $s 'repondre' 'O' | Out-Null
        $f = Attendre $s { $_.t -eq 'fin' }
        Assert-Vrai ($f.ok -eq $false -and ($f.raisons -join ' ') -match 'code PIN') "raison code PIN ($($f | ConvertTo-Json -Compress))"
    } finally { Fermer $s }
}

Test-Cas '« Vérifier une tablette » : le diagnostic passe par la fenêtre et finit par un bilan' {
    $s = Demarrer @{ FAKE_KIOSQUE = '1'; FAKE_VC = '255' }
    try {
        Action $s 'diagnostic' | Out-Null
        $f = Attendre $s { $_.t -eq 'fin' }
        Assert-Vrai ($null -ne $f.ok) 'fin reçue'
        Assert-Vrai ($f.ok -or @($f.raisons).Count -ge 1) 'des raisons quand ce n''est pas bon'
        $p = Attendre $s { $_.t -eq 'processus-fini' }
        Assert-Vrai ($null -ne $p) 'diagnostic terminé, sans attendre « Entrée »'
    } finally { Fermer $s }
}

Test-Cas '« Fermer » : le serveur s''arrête et arrête l''installation en cours' {
    $s = Demarrer
    Action $s 'installer' | Out-Null
    $null = Attendre $s { $_.t -eq 'question' }
    Action $s 'fermer' | Out-Null
    $s.Proc | Wait-Process -Timeout 15 -ErrorAction SilentlyContinue
    Assert-Vrai $s.Proc.HasExited 'serveur arrêté'
}

Test-Cas 'plusieurs achats possibles : question « commande » avec un bouton par achat, puis T-004 et l''achat choisi à la fin' {
    $s = Demarrer @{ FAKE_CHOIX = '1' }
    try {
        Action $s 'installer' | Out-Null
        $null = Attendre $s { $_.t -eq 'question' -and $_.id -eq 'confirmer' }
        Action $s 'repondre' 'O' | Out-Null
        $q = Attendre $s { $_.t -eq 'question' -and $_.id -eq 'commande' }
        Assert-Vrai (@($q.choix).Count -eq 2 -and $q.choix[1].x -match 'Amazon' -and $q.choix[1].v -eq '2') "deux boutons ($($q | ConvertTo-Json -Compress -Depth 4))"
        Action $s 'repondre' '2' | Out-Null
        $f = Attendre $s { $_.t -eq 'fin' }
        Assert-Vrai ($f.ok -and $f.ref -eq 'T-004') "T-004 ($($f | ConvertTo-Json -Compress))"
        Assert-Vrai ($f.achat -match 'Amazon · commande n° 902-118') "achat choisi dit à la fin ($($f.achat))"
    } finally { Fermer $s }
}

Test-Cas 'boîtes numérotées à la réception : « Quel numéro est écrit sur la boîte ? », le numéro choisi, ou « Je ne sais pas »' {
    foreach ($cas in @(@('T-006', 'T-006', 'Amazon'), @('inconnu', 'T-005', 'Cdiscount'))) {
        $s = Demarrer @{ FAKE_NUMEROS = '1' }
        try {
            Action $s 'installer' | Out-Null
            $null = Attendre $s { $_.t -eq 'question' -and $_.id -eq 'confirmer' }
            Action $s 'repondre' 'O' | Out-Null
            $q = Attendre $s { $_.t -eq 'question' -and $_.id -eq 'numero' }
            Assert-Vrai ((@($q.choix).v -join ',') -eq 'T-005,T-006,inconnu') "un bouton par boîte ($($q | ConvertTo-Json -Compress -Depth 4))"
            Action $s 'repondre' $cas[0] | Out-Null
            $f = Attendre $s { $_.t -eq 'fin' }
            Assert-Vrai ($f.ok -and $f.ref -eq $cas[1] -and $f.achat -match $cas[2]) "$($cas[1]) ($($f | ConvertTo-Json -Compress))"
        } finally { Fermer $s }
    }
}

function Stock($s) { $f = Join-Path $s.Etat 'stock'; if (Test-Path $f) { @(Get-Content $f) } else { @() } }

foreach ($cas in @(@{ nom = 'carte SIM à code PIN'; faux = @{ FAKE_SIM = 'PIN_REQUIRED' } }, @{ nom = 'version trop ancienne'; faux = @{ FAKE_INSTALL_VC = '254' } })) {
    Test-Cas "$($cas.nom) : « Ne pas envoyer », et jamais notée « Préparée » dans le stock" {
        $s = Demarrer ($cas.faux + @{ FAKE_STOCK = '1' })
        try {
            Action $s 'installer' | Out-Null
            $null = Attendre $s { $_.t -eq 'question' }
            Action $s 'repondre' 'O' | Out-Null
            $f = Attendre $s { $_.t -eq 'fin' }
            Assert-Vrai ($f.ok -eq $false) 'Ne pas envoyer'
            $appels = Stock $s
            Assert-Vrai (-not ($appels | Where-Object { $_ -notmatch '--etat|--echec' })) "pas notée (appels : $($appels -join ' | '))"
            Assert-Vrai (@($appels | Where-Object { $_ -match '--echec' }).Count -eq 1) 'l''échec est dit au stock'
        } finally { Fermer $s }
    }
}

Test-Cas 'tablette d''un client : prévenu avant de toucher à la tablette ; « Arrêter » n''installe rien' {
    $s = Demarrer @{ FAKE_STOCK = '1'; FAKE_BLOQUE = 'Tablette T-003 notée « Envoyée » dans le stock : elle est à un client.' }
    try {
        Action $s 'installer' | Out-Null
        $null = Attendre $s { $_.t -eq 'question' -and $_.id -eq 'confirmer' }
        Action $s 'repondre' 'O' | Out-Null
        $q = Attendre $s { $_.t -eq 'question' -and $_.id -eq 'stock-etat' }
        Assert-Vrai ($q.x -match 'T-003' -and $q.choix[0].x -eq 'Arrêter') "question ($($q | ConvertTo-Json -Compress -Depth 4))"
        Action $s 'repondre' 'N' | Out-Null
        $f = Attendre $s { $_.t -eq 'fin' }
        Assert-Vrai ($f.ok -eq $false -and ($f.raisons -join ' ') -match 'elle est à un client') 'raison dite'
        Assert-Vrai (-not ((Get-Content (Join-Path $s.Etat 'journal')) -match '^install')) 'rien installé'
    } finally { Fermer $s }
}

Test-Cas 'tablette d''un client, « Continuer » : jamais « Prête », la raison à la fin' {
    $s = Demarrer @{ FAKE_STOCK = '1'; FAKE_BLOQUE = 'Tablette T-003 notée « Envoyée » dans le stock : elle est à un client.' }
    try {
        Action $s 'installer' | Out-Null
        $null = Attendre $s { $_.t -eq 'question' -and $_.id -eq 'confirmer' }
        Action $s 'repondre' 'O' | Out-Null
        $null = Attendre $s { $_.t -eq 'question' -and $_.id -eq 'stock-etat' }
        Action $s 'repondre' 'O' | Out-Null
        $f = Attendre $s { $_.t -eq 'fin' }
        Assert-Vrai ($f.ok -eq $false -and ($f.raisons -join ' ') -match 'T-003') "pas « Prête » ($($f | ConvertTo-Json -Compress))"
    } finally { Fermer $s }
}

Test-Cas 'stock injoignable : la vraie raison, « Réessayer » suffit, « Finir » ne dit pas « Prête »' {
    foreach ($reponse in 'O', 'N') {
        $s = Demarrer @{ FAKE_STOCK = '1'; FAKE_PANNE = '1' }
        try {
            Action $s 'installer' | Out-Null
            $null = Attendre $s { $_.t -eq 'question' -and $_.id -eq 'confirmer' }
            Action $s 'repondre' 'O' | Out-Null
            $null = Attendre $s { $_.t -eq 'question' -and $_.id -eq 'stock' }
            Action $s 'repondre' $reponse | Out-Null
            $f = Attendre $s { $_.t -eq 'fin' }
            if ($reponse -eq 'O') { Assert-Vrai ($f.ok -and $f.ref -eq 'T-004') "Prête, T-004 ($($f | ConvertTo-Json -Compress))" }
            else { Assert-Vrai ($f.ok -eq $false -and ($f.raisons -join ' ') -match 'pas notée dans le stock.*pas de réseau') "raison ($($f | ConvertTo-Json -Compress))" }
        } finally { Fermer $s }
    }
}

Test-Cas 'fenêtre muette ou fermée en pleine installation : elle va au bout, puis tout s''arrête' {
    foreach ($comment in 'muette', 'fermée') {
        $s = Demarrer @{ FAKE_STOCK = '1'; PAPOTE_SILENCE = $(if ($comment -eq 'muette') { '1' } else { '180' }) }
        try {
            Action $s 'installer' | Out-Null
            $null = Attendre $s { $_.t -eq 'question' }
            Action $s 'repondre' 'O' | Out-Null
            if ($comment -eq 'fermée') { $null = Invoke-WebRequest -Method Post "$($s.Base)/api/partie?k=$jeton" }
            $s.Proc | Wait-Process -Timeout 60 -ErrorAction SilentlyContinue
            Assert-Vrai $s.Proc.HasExited "$comment : le serveur finit par s'arrêter"
            Assert-Vrai ((Get-Content (Join-Path $s.Etat 'journal')) -contains 'reboot') "$comment : installation allée jusqu'au redémarrage"
            Assert-Vrai (@(Stock $s | Where-Object { $_ -notmatch '--etat|--echec' }).Count -eq 1) "$comment : notée dans le stock"
        } finally { Fermer $s }
    }
}

Test-Cas 'fenêtre fermée pendant une question : arrêt propre, rien installé' {
    $s = Demarrer @{ PAPOTE_SILENCE = '1' }
    try {
        Action $s 'installer' | Out-Null
        $null = Attendre $s { $_.t -eq 'question' }
        $s.Proc | Wait-Process -Timeout 60 -ErrorAction SilentlyContinue
        Assert-Vrai $s.Proc.HasExited 'serveur arrêté'
        Assert-Vrai (-not ((Get-Content (Join-Path $s.Etat 'journal')) -match '^install')) 'rien installé'
    } finally { Fermer $s }
}

Test-Cas 'dans Papote Admin : seules ses adresses peuvent afficher la page ; ailleurs, personne' {
    foreach ($cas in @(@(@('-DansAdmin'), 'https://app.mapapote.fr https://papote-famille.web.app'), @(@(), "'none'"))) {
        $s = Demarrer @{} $cas[0]
        try {
            $r = Invoke-WebRequest "$($s.Base)/?k=$jeton"
            Assert-Vrai ("$($r.Headers['Content-Security-Policy'])".StartsWith("frame-ancestors $($cas[1]);")) "cadre ($($r.Headers['Content-Security-Policy']))"
            Assert-Vrai (-not $r.Headers.ContainsKey('Access-Control-Allow-Origin')) 'aucune autorisation CORS'
            $code = (Invoke-WebRequest -Method Options "$($s.Base)/api/action" -Headers @{ Origin = 'https://app.mapapote.fr' } -SkipHttpErrorCheck).StatusCode
            Assert-Vrai ($code -eq 403) "demande venue d'un autre site non autorisée (reçu $code)"
        } finally { Fermer $s }
    }
}

Test-Cas 'téléphone branché en plus de la tablette : mis de côté, jamais touché, la tablette est installée' {
    $s = Demarrer @{ FAKE_TELEPHONE = 'avec' }
    try {
        Action $s 'installer' | Out-Null
        $q = Attendre $s { $_.t -eq 'question' }
        Assert-Vrai ($q.x -match 'Tab 60 Pro') "question sur la tablette ($($q.x))"
        Action $s 'repondre' 'O' | Out-Null
        $f = Attendre $s { $_.t -eq 'fin' }
        Assert-Vrai $f.ok "fin réussie ($($f | ConvertTo-Json -Compress))"
        Assert-Vrai (-not ((Get-Content (Join-Path $s.Etat 'journal')) -contains 'TELEPHONE TOUCHE')) 'téléphone pas touché'
    } finally { Fermer $s }
}

Test-Cas 'téléphone seul : « Papote ne s''installe pas dessus », puis la tablette branchée prend le relais' {
    $s = Demarrer @{ FAKE_TELEPHONE = 'seul' }
    try {
        Action $s 'installer' | Out-Null
        $q = Attendre $s { $_.t -eq 'question' }
        Assert-Vrai ($q.x -match 'Tab 60 Pro') "question sur la tablette ($($q.x))"
        Assert-Vrai (@($s.Evts | Where-Object { $_.x -match 'Téléphone branché \(Pixel 9a\)' }).Count -eq 1) 'dit une fois'
        Assert-Vrai (-not ((Get-Content (Join-Path $s.Etat 'journal')) -contains 'TELEPHONE TOUCHE')) 'téléphone pas touché'
    } finally { Fermer $s }
}

Test-Cas 'tablette qui ne dit pas « tablet » : son grand écran suffit' {
    $s = Demarrer @{ FAKE_CARACTERE = 'default' }
    try {
        Action $s 'installer' | Out-Null
        $q = Attendre $s { $_.t -eq 'question' }
        Assert-Vrai ($q.x -match 'Tab 60 Pro') 'pas prise pour un téléphone'
    } finally { Fermer $s }
}

Test-Cas 'code de remplacement : donné à la tablette ; mal formé, rien ne part' {
    $s = Demarrer
    try {
        $code = (Invoke-WebRequest -Method Post "$($s.Base)/api/action" -Headers @{ 'X-Papote' = $jeton } -Body '{"a":"installer","code":"AB; rm"}' -SkipHttpErrorCheck).StatusCode
        Assert-Vrai ($code -eq 400) "400 (reçu $code)"
        $null = Invoke-WebRequest -Method Post "$($s.Base)/api/action" -Headers @{ 'X-Papote' = $jeton } -Body '{"a":"installer","code":"ABCD2345"}'
        $null = Attendre $s { $_.t -eq 'question' }
        Action $s 'repondre' 'O' | Out-Null
        $null = Attendre $s { $_.t -eq 'fin' }
        Assert-Vrai (@(Get-Content (Join-Path $s.Etat 'journal')) -match '--es code ABCD2345') 'code donné à la tablette'
    } finally { Fermer $s }
}

# --- « Effacer une tablette rendue » (remettre-a-zero.ps1, 28/12) ---
$rendue = @{ FAKE_KIOSQUE = '1'; FAKE_VC = '255' }
function Journal($s) { @(Get-Content (Join-Path $s.Etat 'journal')) }
function Demande-Effacer($s) { @(Journal $s | Where-Object { $_ -match 'papote_usine|--es usine|remove_owner' }) }

Test-Cas 'effacer : question avec le numéro T-004, « Tout effacer », la tablette s''efface' {
    $s = Demarrer ($rendue + @{ FAKE_TELEPHONE = 'avec' })
    try {
        Action $s 'effacer' | Out-Null
        $q = Attendre $s { $_.t -eq 'question' }
        Assert-Vrai ($q.id -eq 'effacer' -and $q.x -eq 'Effacer T-004 ?' -and (@($q.choix).x -join ',') -eq 'Arrêter,Tout effacer') "question ($($q | ConvertTo-Json -Compress -Depth 4))"
        Assert-Vrai (-not (Demande-Effacer $s)) 'rien touché avant la réponse'
        Action $s 'repondre' 'O' | Out-Null
        $f = Attendre $s { $_.t -eq 'fin' }
        Assert-Vrai ($f.ok -and $f.ref -eq 'T-004') "effacée ($($f | ConvertTo-Json -Compress))"
        Assert-Vrai (-not ((Journal $s) -contains 'TELEPHONE TOUCHE')) 'téléphone pas touché'
        Assert-Vrai ($null -ne (Attendre $s { $_.t -eq 'processus-fini' })) 'terminé sans attendre « Entrée »'
    } finally { Fermer $s }
}

foreach ($cas in @(
    @{ nom = '« Arrêter »'; faux = @{}; reponse = 'N'; raison = 'rien n''a été effacé' },
    @{ nom = 'tablette d''un client'; faux = @{ FAKE_BLOQUE = 'Tablette T-003 : elle est à un client.' }; raison = 'elle est à un client' },
    @{ nom = 'stock injoignable'; faux = @{ FAKE_PANNE = '1' }; raison = 'Le stock de Papote Admin ne répond pas' })) {
    Test-Cas "effacer, $($cas.nom) : rien n'est effacé, la raison est dite" {
        $s = Demarrer ($rendue + $cas.faux)
        try {
            Action $s 'effacer' | Out-Null
            if ($cas.reponse) {
                $null = Attendre $s { $_.t -eq 'question' }
                Action $s 'repondre' $cas.reponse | Out-Null
            }
            $f = Attendre $s { $_.t -eq 'fin' }
            Assert-Vrai ($f.ok -eq $false -and ($f.raisons -join ' ') -match $cas.raison) "raison ($($f | ConvertTo-Json -Compress))"
            Assert-Vrai (-not ($s.Evts | Where-Object { $_.t -eq 'question' -and -not $cas.reponse })) 'pas de question'
            Assert-Vrai (-not (Demande-Effacer $s)) 'rien touché'
        } finally { Fermer $s }
    }
}

Test-Cas 'effacer : la tablette ne redémarre pas, jamais annoncée effacée' {
    $s = Demarrer ($rendue + @{ FAKE_USINE_RATE = '1' })
    try {
        Action $s 'effacer' | Out-Null
        $null = Attendre $s { $_.t -eq 'question' }
        Action $s 'repondre' 'O' | Out-Null
        $f = Attendre $s { $_.t -eq 'fin' } 90
        Assert-Vrai ($f.ok -eq $false -and ($f.raisons -join ' ') -match 'pas effacée') "raison ($($f | ConvertTo-Json -Compress))"
    } finally { Fermer $s }
}

$env:PATH = $pathOrigine
Remove-Item -Recurse -Force $dossier -ErrorAction SilentlyContinue
Complete-Essais
# Le dernier faux lancement peut sortir en 1 (essai voulu) : sans ceci, la CI prendrait ce code pour un échec.
exit 0
