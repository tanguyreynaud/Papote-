# Fenêtre « Installer une tablette » (23/12) : la petite application de Tanguy, ouverte par Papote Admin (lien-admin.ps1)
# ou par installer-fenetre.bat. Remplace PowerShell + git pull + installer-tablette.bat + diagnostic.bat.
# Comment ça marche, sans rien installer sur le PC :
#   - ce script met Papote à jour sur le PC (git pull, seulement si aucun fichier suivi n'est modifié) ;
#   - il ouvre la page fenetre/index.html dans une fenêtre Edge sans barre d'adresse (mode « application ») ;
#   - ou bien Papote Admin l'ouvre (28/12, -DansAdmin, voir lien-admin.ps1) : la même page s'affiche dans Papote Admin ;
#   - la page lui parle par http://localhost:<port>, adresse protégée par un jeton tiré au hasard à chaque ouverture ;
#   - il lance installer-tablette.ps1 (ou diagnostic.ps1, ou remettre-a-zero.ps1 depuis le 28/12) avec PAPOTE_FENETRE=1 : le script d'installation, celui qui
#     est testé, fait tout le travail ; ses messages, étapes et questions arrivent ici (fenetre-liaison.ps1) et
#     les réponses (boutons de la page) repartent vers lui.
# La fenêtre fermée, réduite longtemps ou en panne : l'installation en cours n'est JAMAIS coupée au milieu (25/12 : tablette
# laissée à moitié faite, kiosque posé). Elle va jusqu'à sa prochaine question ou sa fin, puis tout s'arrête. Rien d'écrit en dehors du dépôt, hormis le
# profil de la fenêtre Edge (%LOCALAPPDATA%\Papote\fenetre) et un journal par ouverture (%LOCALAPPDATA%\Papote\journal, les 20 derniers).
# Essais : installation/tests/installer-fenetre.tests.ps1 (faux adb, sans navigateur).
param(
    # Port de l'adresse locale (0 = un port libre au hasard)
    [int]$Port = 0,
    # Essais : pas de fenêtre Edge ni de git pull, jeton imposé
    [switch]$SansNavigateur,
    [switch]$SansMaj,
    [string]$Jeton,
    # Ouvert par Papote Admin (ouvrir-depuis-admin.ps1) : pas de fenêtre Edge, la page s'affiche dans l'admin
    [switch]$DansAdmin,
    # Essais : script intermédiaire qui lance installer-tablette.ps1 (faux internet, pas d'attente)
    [string]$Lanceur,
    # Options passées à installer-tablette.ps1 (essais : -SansControle)
    [string[]]$Options = @()
)

$ErrorActionPreference = 'Stop'
$Ici = $PSScriptRoot
$Depot = Split-Path $Ici -Parent
$PagePath = Join-Path (Join-Path $Ici 'fenetre') 'index.html'
$Utf8 = New-Object Text.UTF8Encoding $false
# Programmes posés par « Préparer ce PC » (preparer-pc.ps1), hors du PATH de Windows. Après ceux déjà installés.
if ($env:LOCALAPPDATA) {
    $env:PATH = (@($env:PATH) + @('git\cmd', 'node', 'platform-tools' | ForEach-Object { Join-Path "$env:LOCALAPPDATA\Papote" $_ } | Where-Object { Test-Path $_ })) -join [IO.Path]::PathSeparator
}
# Seules adresses qui peuvent afficher la page dans un cadre : celles de Papote Admin. Un autre site ne peut ni la
# montrer, ni faire cliquer dessus, ni lire ou envoyer quoi que ce soit (aucune autorisation CORS n'est jamais donnée).
$AdressesAdmin = 'https://app.mapapote.fr https://papote-famille.web.app'
$Cadre = if ($DansAdmin) { $AdressesAdmin } else { "'none'" }

# Ouvert sans Papote Admin (installer-fenetre.bat), sur un PC sans la clé d'administration : ce qu'on peut y faire dépend de la personne connectée à Papote
# Admin (28/12). Ce fichier ouvre donc Papote Admin, qui demande la connexion Google au besoin.
if (-not $SansNavigateur -and -not $DansAdmin -and -not (Test-Path (Join-Path $env:USERPROFILE '.papote\cle-admin-firebase.json'))) {
    try { . (Join-Path $Ici 'lien-admin.ps1'); Relier-PapoteAdmin } catch { }
    Start-Process 'https://app.mapapote.fr/admin.html#colis'
    exit 0
}

# Journal des événements envoyés à la page : chaque élément est un objet JSON déjà écrit.
$script:Evts = New-Object 'System.Collections.Generic.List[string]'
function Evt([hashtable]$m) { $j = $m | ConvertTo-Json -Compress -Depth 4; $script:Evts.Add($j); Journal $j }

# Journal sur le PC (28/12 : une fenêtre fermée en route ne laissait aucune trace). Les mêmes lignes que la page : aucune clé
# ni aucun mot de passe n'y passe.
$script:FichierJournal = $null
if ($env:LOCALAPPDATA) {
    try {
        $d = Join-Path $env:LOCALAPPDATA 'Papote\journal'
        New-Item -ItemType Directory -Force -Path $d | Out-Null
        Get-ChildItem $d -Filter 'installation-*.txt' | Sort-Object Name -Descending | Select-Object -Skip 19 | Remove-Item -Force -ErrorAction SilentlyContinue
        $script:FichierJournal = Join-Path $d "installation-$(Get-Date -Format 'yyyyMMdd-HHmmss')-$PID.txt"
    } catch { }
}
function Journal([string]$texte) {
    if ($script:FichierJournal) { try { [IO.File]::AppendAllText($script:FichierJournal, "$(Get-Date -Format 'HH:mm:ss') $texte`r`n", $Utf8) } catch { } }
}

if (-not $Port) {
    $l = New-Object Net.Sockets.TcpListener ([Net.IPAddress]::Loopback), 0
    $l.Start(); $Port = $l.LocalEndpoint.Port; $l.Stop()
}
if (-not $Jeton) { $Jeton = [guid]::NewGuid().ToString('N') }
# « localhost » : seule adresse qu'un compte Windows sans droits d'administrateur peut ouvrir.
$listener = New-Object Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()
$Adresse = "http://localhost:$Port/?k=$Jeton"
Write-Output "ADRESSE $Adresse"

# Relie aussi ce dossier à Papote Admin (pas une ouverture d'essai, qui passe des options).
if (-not $SansNavigateur -and -not $DansAdmin -and -not $Options.Count) {
    try { . (Join-Path $Ici 'lien-admin.ps1'); Relier-PapoteAdmin } catch { Write-Output "Lien avec Papote Admin pas posé : $($_.Exception.Message)" }
}

if (-not $SansNavigateur -and -not $DansAdmin) {
    $edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") |
        Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
    if ($edge) {
        Start-Process $edge -ArgumentList @("--app=$Adresse", '--window-size=1000,720', '--no-first-run',
            "--user-data-dir=$env:LOCALAPPDATA\Papote\fenetre")
    } else {
        Start-Process $Adresse
    }
}

# --- Le script d'installation (ou de vérification) qui tourne -----------------------------------------------------
$script:Proc = $null
$script:LectOut = $null
$script:LectErr = $null

# Suivi dans Papote Admin (28/12, Tanguy : voir les tablettes en cours d'installation et reprendre). Un petit programme à part
# (outils\gestion\suivre-installation.js) l'envoie : l'installation ne l'attend jamais, et marche pareil sans internet.
$script:Suivi = $null       # tablette suivie : @{ serie; modele; etape; essai; etat; raisons }
$script:SuiviAEnvoyer = $false
$script:SuiviProc = $null
$script:SuiviLe = Get-Date
function Suivre($e) {
    switch ("$($e.t)") {
        'tablette' { $script:Suivi = @{ serie = "$($e.serie)"; modele = "$($e.modele)"; etape = 3; essai = $script:EnEssai; etat = 'en-cours'; raisons = @() }; $script:SuiviAEnvoyer = $true }
        'etape' { if ($script:Suivi) { $script:Suivi.etape = [int]$e.n; $script:SuiviAEnvoyer = $true } }
        'fin' {
            if ($script:Suivi) {
                $script:Suivi.etat = if ($e.ok -or $e.finie) { 'finie' } else { 'arretee' }
                $script:Suivi.raisons = @($e.raisons | Where-Object { $_ })
                $script:SuiviAEnvoyer = $true
            }
        }
        'processus-fini' { if ($script:Suivi -and $script:Suivi.etat -eq 'en-cours') { $script:Suivi.etat = 'arretee'; $script:SuiviAEnvoyer = $true } }
    }
}
function Envoyer-Suivi {
    if ($script:SuiviProc) { if (-not $script:SuiviProc.HasExited) { return }; $script:SuiviProc.Dispose(); $script:SuiviProc = $null }
    if (-not $script:Suivi) { return }
    # Toujours en cours : redit toutes les 5 minutes, sinon Papote Admin la croit arrêtée (PC éteint, programme coupé).
    if (-not $script:SuiviAEnvoyer -and -not ($script:Suivi.etat -eq 'en-cours' -and ((Get-Date) - $script:SuiviLe).TotalMinutes -ge 5)) { return }
    $script:SuiviAEnvoyer = $false; $script:SuiviLe = Get-Date
    if (-not @('cle-admin-firebase.json', 'cle-pc.json' | Where-Object { Test-Path (Join-Path $env:USERPROFILE ".papote\$_") }).Count) { return }
    try {
        $psi = New-Object Diagnostics.ProcessStartInfo 'node'
        $psi.Arguments = '"' + (Join-Path $Depot 'outils\gestion\suivre-installation.js') + '"'
        $psi.UseShellExecute = $false; $psi.CreateNoWindow = $true
        # Par l'environnement : ni guillemets ni accents à protéger dans la ligne de commande.
        $psi.EnvironmentVariables['PAPOTE_SUIVI'] = [Convert]::ToBase64String($Utf8.GetBytes(($script:Suivi | ConvertTo-Json -Compress)))
        $script:SuiviProc = [Diagnostics.Process]::Start($psi)
    } catch { Journal "suivi pas envoyé : $($_.Exception.Message)" }
    if ($script:Suivi.etat -ne 'en-cours') { $script:Suivi = $null }
}

function Lancer([string]$quoi, [bool]$canalTest = $false, [string]$code = '', [string]$reprise = '') {
    $fichier = Join-Path $Ici $(switch ($quoi) { 'diagnostic' { 'diagnostic.ps1' } 'effacer' { 'remettre-a-zero.ps1' } default { 'installer-tablette.ps1' } })
    $arguments = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File')
    if ($Lanceur) { $arguments += @($Lanceur, $fichier) } else { $arguments += $fichier }
    if ($quoi -notin 'diagnostic', 'effacer') {
        $arguments += $Options
        # « Tablette d'essai » coché dans la page : version de test. Jamais pour un client.
        if ($canalTest -and $Options -notcontains '-Canal') { $arguments += @('-Canal', 'test') }
        # Code donné par Papote Admin (« Préparer une tablette de remplacement ») : elle entre seule dans la famille.
        if ($code) { $arguments += @('-Code', $code) }
        if ($reprise) { $arguments += @('-Reprise', $reprise) }
    }
    $psi = New-Object Diagnostics.ProcessStartInfo ((Get-Process -Id $PID).Path)
    $psi.Arguments = ($arguments | ForEach-Object { if ("$_" -match '[\s"]') { '"' + ("$_" -replace '"', '\"') + '"' } else { "$_" } }) -join ' '
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $psi.RedirectStandardInput = $true
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.StandardOutputEncoding = $Utf8
    $psi.StandardErrorEncoding = $Utf8
    $psi.WorkingDirectory = $Ici
    $psi.EnvironmentVariables['PAPOTE_FENETRE'] = '1'
    Evt @{ t = 'debut'; mode = $quoi }
    $script:EntreeFermee = $false
    $script:EnEssai = $canalTest
    $script:Proc = [Diagnostics.Process]::Start($psi)
    # Les réponses sont des lettres et des chiffres (O, N, 1, passer) : l'encodage de l'entrée n'a pas d'importance.
    $script:Proc.StandardInput.AutoFlush = $true
    $script:LectOut = $script:Proc.StandardOutput.ReadLineAsync()
    $script:LectErr = $script:Proc.StandardError.ReadLineAsync()
}

function Ligne([string]$texte, [bool]$erreur) {
    if (-not $erreur -and $texte.StartsWith('@@PAPOTE ')) {
        $json = $texte.Substring(9)
        try { $e = $json | ConvertFrom-Json; $script:Evts.Add($json); Journal $json; Suivre $e; return } catch {}
    }
    if ($texte.Trim()) { Evt @{ t = 'brut'; x = $texte.TrimEnd() } }
}

# Lit ce que le script a écrit depuis le dernier passage, sans jamais attendre.
function Pomper {
    if (-not $script:Proc) { return }
    while ($script:LectOut -and $script:LectOut.IsCompleted) {
        $t = $script:LectOut.Result
        if ($null -eq $t) { $script:LectOut = $null; break }
        Ligne $t $false
        $script:LectOut = $script:Proc.StandardOutput.ReadLineAsync()
    }
    while ($script:LectErr -and $script:LectErr.IsCompleted) {
        $t = $script:LectErr.Result
        if ($null -eq $t) { $script:LectErr = $null; break }
        Ligne $t $true
        $script:LectErr = $script:Proc.StandardError.ReadLineAsync()
    }
    if (-not $script:LectOut -and -not $script:LectErr -and $script:Proc.HasExited) {
        $script:Proc.WaitForExit()
        Evt @{ t = 'processus-fini'; code = $script:Proc.ExitCode }
        Suivre @{ t = 'processus-fini' }
        $script:Proc = $null
    }
}

function Arreter-Script {
    if ($script:Proc -and -not $script:Proc.HasExited) { try { $script:Proc.Kill() } catch {} }
}

# --- Ce PC, relié à Papote depuis Papote Admin (28/12, outils\gestion\poste.js) ---------------------------------------
# Pas encore relié : la page donne l'empreinte de sa clé à Papote Admin, qui demande « Relier ce PC ? », puis revérifie ici.
function Verifier-Poste {
    $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    $dit = try { "$(& node (Join-Path $Depot 'outils\gestion\poste.js') --verifier 2>$null | Select-Object -First 1)" } catch { '' }
    $ErrorActionPreference = $old
    $champs = $dit -split "`t"
    switch ($champs[0]) {
        'RELIE' { Evt @{ t = 'poste'; ok = $true }; Evt @{ t = 'pc'; ok = $true; x = 'PC relié à Papote' } }
        'A-RELIER' { Evt @{ t = 'poste'; ok = $false; empreinte = $champs[1]; nom = "$env:COMPUTERNAME" } }
        # Demandé par une personne qui n'est pas responsable : rien ne marche avant l'accord dans Papote Admin.
        'ATTENTE' { Evt @{ t = 'poste'; ok = $false; attente = $true } }
        # PC autorisé : la page demande à Papote Admin qui est connecté, et revient avec son laissez-passer.
        'QUI' { Evt @{ t = 'poste'; ok = $false; qui = $true; empreinte = $champs[1] } }
        'SANS-DROIT' { Evt @{ t = 'poste'; ok = $false; sansDroit = $true } }
        'INJOIGNABLE' { Evt @{ t = 'poste'; ok = $false; injoignable = $champs[1] } }
        default { Evt @{ t = 'pc'; ok = $false; x = 'Stock pas relié : pas de numéro T-… à la fin' } }
    }
}

# --- Le PC : à jour, relié au stock, adb présent -------------------------------------------------------------------
function Verifier-PC {
    $git = Get-Command git -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($SansMaj) {
    } elseif (-not $git -or -not (Test-Path (Join-Path $Depot '.git'))) {
        Evt @{ t = 'pc'; ok = $false; x = 'Mise à jour de Papote sur le PC impossible (git absent)' }
    } else {
        $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
        # Fichiers suivis modifiés à la main : ne rien forcer (guide 1). Les fichiers non suivis (platform-tools, copies
        # du moteur des pages) ne gênent pas.
        $modifies = & $git.Path -C $Depot status --porcelain --untracked-files=no 2>&1
        if ($modifies) {
            Evt @{ t = 'pc'; ok = $false; x = 'Fichiers modifiés sur ce PC : Papote pas mise à jour (demandez à Claude)' }
        } else {
            $res = (& $git.Path -C $Depot pull --ff-only 2>&1 | ForEach-Object { "$_" }) -join ' '
            if ($LASTEXITCODE -eq 0) { Evt @{ t = 'pc'; ok = $true; x = 'Papote à jour sur ce PC' } }
            else { Evt @{ t = 'pc'; ok = $false; x = 'Papote pas mise à jour (internet ?)'; detail = $res } }
        }
        $ErrorActionPreference = $old
    }
    if (Test-Path (Join-Path $env:USERPROFILE '.papote\cle-admin-firebase.json')) {
        Evt @{ t = 'pc'; ok = $true; x = 'Stock de l''admin relié' }
    } else { Verifier-Poste }
    $adb = (Get-Command adb -CommandType Application -ErrorAction SilentlyContinue) -or
        (@((Join-Path $Ici 'platform-tools\adb.exe'), "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe",
           'C:\Android\Sdk\platform-tools\adb.exe', "$env:LOCALAPPDATA\Flutter\platform-tools\adb.exe") | Where-Object { Test-Path $_ })
    if (-not $adb) { Evt @{ t = 'pc'; ok = $false; x = 'Il manque un programme : refaites « Préparer ce PC »' } }
    Evt @{ t = 'pc-pret' }
}

# --- « Branchez la tablette » (Tanguy 31/12, Préparer l'envoi, étape 1) ---------------------------------------------
# Papote Admin demande quelle tablette est branchée, et quelle carte SIM est dedans : rien n'est écrit ni installé, la
# lecture prend une seconde. Un téléphone branché pour se recharger ne compte pas. Jamais pendant une installation.
function Trouver-Adb {
    $c = Get-Command adb -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($c) { return $c.Path }
    return @((Join-Path $Ici 'platform-tools\adb.exe'), "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe",
        'C:\Android\Sdk\platform-tools\adb.exe', "$env:LOCALAPPDATA\Flutter\platform-tools\adb.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
}
function Lire-Tablette {
    $adb = Trouver-Adb
    if (-not $adb) { Evt @{ t = 'lue'; erreur = 'adb' }; return }
    $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    try {
        $sortie = { param($a) ((& $adb @a 2>&1 | ForEach-Object { "$_" }) -join "`n").Trim() }
        $lignes = (& $sortie @('devices')) -split "`n"
        $prets = @($lignes | Where-Object { $_ -match '^(\S+)\s+device$' } | ForEach-Object { ($_ -split '\s+')[0] })
        $refus = @($lignes | Where-Object { $_ -match '\s(unauthorized|offline)$' })
        $tablettes = @($prets | Where-Object { (& $sortie @('-s', $_, 'shell', 'getprop', 'ro.build.characteristics')) -match 'tablet' })
        if (-not $tablettes.Count) { Evt @{ t = 'lue'; erreur = $(if ($refus.Count) { 'autoriser' } else { 'aucune' }) }; return }
        if ($tablettes.Count -gt 1) { Evt @{ t = 'lue'; erreur = 'plusieurs' }; return }
        $id = $tablettes[0]
        $serie = & $sortie @('-s', $id, 'shell', 'getprop', 'ro.serialno')
        $etat = & $sortie @('-s', $id, 'shell', 'getprop', 'gsm.sim.state')
        # Seulement la carte DANS la tablette : Android garde aussi les cartes d'avant (sim_id = -1 pour elles).
        $sim = & $sortie @('-s', $id, 'shell', 'content', 'query', '--uri', 'content://telephony/siminfo', '--projection', 'icc_id:sim_id')
        if ($sim -notmatch 'icc_id=') { $sim = & $sortie @('-s', $id, 'shell', 'content', 'query', '--uri', 'content://telephony/siminfo') }
        $dedans = @($sim -split "`n" | Where-Object { $_ -match 'icc_id=(\d{10,22})' -and $_ -match 'sim_id=(\d+)' } |
            ForEach-Object { [regex]::Match($_, 'icc_id=(\d{10,22})').Groups[1].Value } | Select-Object -Unique)
        $presente = @($etat -split ',' | Where-Object { $_.Trim() -match '^(READY|LOADED|PIN_REQUIRED|PUK_REQUIRED|NETWORK_LOCKED)$' }).Count -gt 0
        Evt @{ t = 'lue'; serie = $serie; iccid = $(if ($dedans.Count -eq 1) { $dedans[0] } else { '' }); carte = ($presente -or $dedans.Count -gt 0); pin = ($etat -match 'PIN_REQUIRED|PUK_REQUIRED') }
    } finally { $ErrorActionPreference = $old }
}

# --- Les demandes de la page ---------------------------------------------------------------------------------------
function Envoyer($ctx, [int]$statut, [string]$type, [string]$corps) {
    $octets = $Utf8.GetBytes($corps)
    $ctx.Response.StatusCode = $statut
    $ctx.Response.ContentType = $type
    $ctx.Response.Headers['Cache-Control'] = 'no-store'
    $ctx.Response.Headers['Content-Security-Policy'] = "frame-ancestors $Cadre; object-src 'none'; base-uri 'none'"
    $ctx.Response.Headers['Referrer-Policy'] = 'no-referrer'
    $ctx.Response.Headers['X-Content-Type-Options'] = 'nosniff'
    $ctx.Response.ContentLength64 = $octets.Length
    $ctx.Response.OutputStream.Write($octets, 0, $octets.Length)
    $ctx.Response.Close()
}

$script:EnMarche = $true
$script:DernierAppel = $null
$script:Ouvert = Get-Date
$script:PageFermee = $null
# Sans nouvelles de la page : réduite, Edge ne la laisse parler qu'une fois par minute, d'où 3 minutes ; fermée pour de
# bon (elle l'a dit en partant), 10 secondes, le temps d'un rechargement.
$SilenceMax = if ($env:PAPOTE_SILENCE) { [int]$env:PAPOTE_SILENCE } else { 180 }
function Page-Partie {
    if (-not $script:DernierAppel) { return ((Get-Date) - $script:Ouvert).TotalMinutes -gt $(if ($DansAdmin) { 10 } else { 2 }) }
    if ($script:PageFermee -and ((Get-Date) - $script:PageFermee).TotalSeconds -gt 10) { return $true }
    return ((Get-Date) - $script:DernierAppel).TotalSeconds -gt $SilenceMax
}

function Traiter($ctx) {
    $req = $ctx.Request
    $chemin = $req.Url.AbsolutePath
    if ($req.HttpMethod -eq 'GET' -and $chemin -eq '/') {
        if ($req.QueryString['k'] -ne $Jeton) { Envoyer $ctx 403 'text/plain; charset=utf-8' 'Adresse périmée : relancez « Installer une tablette ».'; return }
        Envoyer $ctx 200 'text/html; charset=utf-8' ([IO.File]::ReadAllText($PagePath, $Utf8)); return
    }
    # Page fermée (navigator.sendBeacon ne peut pas mettre d'en-tête : jeton dans l'adresse, l'effet est limité à ceci).
    if ($req.HttpMethod -eq 'POST' -and $chemin -eq '/api/partie' -and $req.QueryString['k'] -eq $Jeton) {
        $script:PageFermee = Get-Date
        Envoyer $ctx 200 'application/json' '{"ok":true}'; return
    }
    # Tout le reste exige le jeton : une page web ouverte ailleurs sur le PC ne peut rien lancer.
    if ($req.Headers['X-Papote'] -ne $Jeton) { Envoyer $ctx 403 'text/plain' 'non'; return }
    $script:DernierAppel = Get-Date; $script:PageFermee = $null
    if ($req.HttpMethod -eq 'GET' -and $chemin -eq '/api/evenements') {
        $depuis = 0
        [void][int]::TryParse("$($req.QueryString['depuis'])", [ref]$depuis)
        $n = $script:Evts.Count
        $partie = if ($depuis -lt $n) { $script:Evts.GetRange([Math]::Max(0, $depuis), $n - [Math]::Max(0, $depuis)) -join ',' } else { '' }
        Envoyer $ctx 200 'application/json; charset=utf-8' ('{"n":' + $n + ',"enCours":' + $(if ($script:Proc) { 'true' } else { 'false' }) + ',"e":[' + $partie + ']}')
        return
    }
    if ($req.HttpMethod -eq 'POST' -and $chemin -eq '/api/action') {
        $lecteur = New-Object IO.StreamReader ($req.InputStream, $Utf8)
        $demande = $lecteur.ReadToEnd() | ConvertFrom-Json
        switch ("$($demande.a)") {
            { $_ -in 'installer', 'diagnostic', 'effacer' } {
                if ($script:Proc) { Envoyer $ctx 409 'application/json' '{"ok":false}'; return }
                $code = "$($demande.code)"
                if ($code -and $code -cnotmatch '^[A-Z0-9]{8}$') { Envoyer $ctx 400 'application/json' '{"ok":false}'; return }
                $reprise = "$($demande.reprise)"
                if ($reprise -and $reprise -cnotmatch '^[A-Za-z0-9._:-]{4,40}$') { Envoyer $ctx 400 'application/json' '{"ok":false}'; return }
                Lancer $_ ("$($demande.v)" -eq 'test') $code $reprise
            }
            'repondre' {
                if ($script:Proc -and -not $script:EntreeFermee) { Journal "réponse : $($demande.v)"; $script:Proc.StandardInput.WriteLine("$($demande.v)") }
            }
            'lire' {
                if ($script:Proc) { Envoyer $ctx 409 'application/json' '{"ok":false}'; return }
                Lire-Tablette
            }
            'verifier-poste' { Verifier-Poste }
            # En mémoire seulement, transmis aux scripts lancés d'ici (outils\gestion\poste.js).
            'passe' {
                if ("$($demande.v)" -cnotmatch '^[A-Za-z0-9_-]{43}$') { Envoyer $ctx 400 'application/json' '{"ok":false}'; return }
                $env:PAPOTE_PASSE = "$($demande.v)"
                Verifier-Poste
            }
            'arreter' { Arreter-Script }
            'fermer' { Arreter-Script; $script:EnMarche = $false }
            default { Envoyer $ctx 400 'application/json' '{"ok":false}'; return }
        }
        Envoyer $ctx 200 'application/json' '{"ok":true}'
        return
    }
    Envoyer $ctx 404 'text/plain' 'introuvable'
}

$pcVerifie = $false
$tour = Get-Date
$attente = $listener.GetContextAsync()
try {
    while ($script:EnMarche) {
        if ($attente.Wait(150)) {
            $ctx = $attente.Result
            $attente = $listener.GetContextAsync()
            try { Traiter $ctx } catch { try { Envoyer $ctx 500 'text/plain' "$($_.Exception.Message)" } catch {} }
        }
        Pomper
        Envoyer-Suivi
        # La page est ouverte : vérification du PC (git pull peut prendre quelques secondes).
        if (-not $pcVerifie -and $script:DernierAppel) { $pcVerifie = $true; Verifier-PC }
        # Le PC sort de veille (ou git a pris du temps) : la page n'a pas pu parler non plus, on lui laisse sa chance.
        if (((Get-Date) - $tour).TotalSeconds -gt 20 -and $script:DernierAppel) { $script:DernierAppel = Get-Date }
        $tour = Get-Date
        # Page partie : le script finit ce qu'il fait ; à sa prochaine question, plus personne pour répondre, il s'arrête
        # de lui-même (entrée fermée, « la fenêtre a été fermée »).
        if (Page-Partie) {
            if (-not $script:Proc) { $script:EnMarche = $false }
            elseif (-not $script:EntreeFermee) { $script:EntreeFermee = $true; try { $script:Proc.StandardInput.Close() } catch {} }
        }
    }
} finally {
    Arreter-Script
    $listener.Stop()
    # Programme fermé en pleine installation : Papote Admin le sait tout de suite. 15 secondes au plus, puis tant pis.
    if ($script:Suivi -and $script:Suivi.etat -eq 'en-cours') { Suivre @{ t = 'processus-fini' } }
    $fin = (Get-Date).AddSeconds(15)
    while ((Get-Date) -lt $fin -and ($script:SuiviAEnvoyer -or $script:SuiviProc)) { Envoyer-Suivi; Start-Sleep -Milliseconds 200 }
}
