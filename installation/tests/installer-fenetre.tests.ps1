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
if [[ "$*" == *preparer-tablette* ]]; then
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
function global:Start-Sleep { param([int]$Seconds) }
$s = $args[0]; $h = @{}
for ($i = 1; $i -lt $args.Count; $i++) { $h[$args[$i].TrimStart('-')] = $true }
& $s @h
exit $LASTEXITCODE
'@ | Set-Content -Path $lanceur -Encoding UTF8
$pathOrigine = $env:PATH
$pwsh = (Get-Process -Id $PID).Path
$jeton = 'jeton-essai-0123456789'

# Démarre le serveur (faux appareil $faux) ; renvoie l'adresse de base et le processus.
function Demarrer([hashtable]$faux = @{}) {
    $etat = Join-Path $dossier ("t" + [guid]::NewGuid().ToString('N').Substring(0, 8))
    New-Item -ItemType Directory -Force -Path $etat | Out-Null
    $env:FAKE_DIR = $etat
    foreach ($k in 'FAKE_CHOIX', 'FAKE_NUMEROS', 'FAKE_DEBRANCHE', 'FAKE_SIM', 'FAKE_WEBVIEW', 'FAKE_WIFI', 'FAKE_KIOSQUE', 'FAKE_VC', 'FAKE_SDK', 'FAKE_INSTALL_VC', 'FAKE_PERD') { Remove-Item "env:$k" -ErrorAction SilentlyContinue }
    foreach ($k in $faux.Keys) { Set-Item "env:$k" $faux[$k] }
    $env:PATH = "$bin$([IO.Path]::PathSeparator)$pathOrigine"
    $env:USERPROFILE = $dossier
    $env:TEMP = $dossier
    # Stock relié seulement quand l'essai le demande (FAKE_CHOIX ou FAKE_STOCK) : jamais de vraie clé ici.
    $cle = Join-Path (Join-Path $dossier '.papote') 'cle-admin-firebase.json'
    if ($faux.ContainsKey('FAKE_CHOIX') -or $faux.ContainsKey('FAKE_NUMEROS') -or $faux.ContainsKey('FAKE_STOCK')) { New-Item -ItemType Directory -Force (Split-Path $cle) | Out-Null; '{}' | Set-Content $cle }
    else { Remove-Item $cle -ErrorAction SilentlyContinue }
    $l = New-Object Net.Sockets.TcpListener ([Net.IPAddress]::Loopback), 0; $l.Start(); $port = $l.LocalEndpoint.Port; $l.Stop()
    $p = Start-Process $pwsh -ArgumentList @('-NoProfile', '-File', $serveur, '-Port', $port, '-SansNavigateur', '-SansMaj',
        '-Jeton', $jeton, '-Lanceur', $lanceur, '-Options', '-SansControle') -PassThru -RedirectStandardOutput (Join-Path $etat 'serveur.txt')
    $base = "http://localhost:$port"
    for ($i = 0; $i -lt 100; $i++) {
        try { $null = Invoke-WebRequest "$base/?k=$jeton" -TimeoutSec 2; break } catch { Start-Sleep -Milliseconds 200 }
    }
    return [pscustomobject]@{ Base = $base; Proc = $p; Depuis = 0; Evts = New-Object Collections.ArrayList }
}
function Action($s, $a, $v) {
    Invoke-RestMethod -Method Post "$($s.Base)/api/action" -Headers @{ 'X-Papote' = $jeton } -ContentType 'application/json' -Body (@{ a = $a; v = $v } | ConvertTo-Json -Compress)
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

$env:PATH = $pathOrigine
Remove-Item -Recurse -Force $dossier -ErrorAction SilentlyContinue
Complete-Essais
# Le dernier faux lancement peut sortir en 1 (essai voulu) : sans ceci, la CI prendrait ce code pour un échec.
exit 0
