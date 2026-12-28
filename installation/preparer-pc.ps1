# « Préparer ce PC » (28/12, Tanguy : une personne qui n'a jamais utilisé PowerShell doit pouvoir tout gérer).
# Une seule fois par PC, sans droits d'administrateur et sans rien taper : « Preparer ce PC.bat », téléchargé depuis Papote
# Admin, télécharge ce fichier et l'ouvre. Relancer ne fait que compléter ou remettre à jour. Remplace le guide 0.
# Tout va dans %LOCALAPPDATA%\Papote : git, node, platform-tools (adb) et le dossier Papote. Rien d'autre n'est modifié dans
# Windows, à part l'adresse « papote-installer: » (lien-admin.ps1). Aucune icône : tout passe par Papote Admin (Tanguy, 28/12).
# Chaque programme vient de son site officiel, et n'est gardé que si sa signature est valable et du bon éditeur.
# Aucune clé : ce PC est relié ensuite dans Papote Admin (outils/gestion/poste.js).
param(
    [string]$Branche = 'installation-pc',
    [string]$Dossier = (Join-Path $env:LOCALAPPDATA 'Papote'),
    # Posé par Papote Admin dans le fichier téléchargé : à la fin, l'installation s'ouvre dans la page qui attend.
    [string]$Lien,
    # Essais (GitHub) : sans fenêtre, sans ouvrir le navigateur
    [switch]$SansFenetre
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'  # sinon Invoke-WebRequest est dix fois plus lent sous PowerShell 5.1
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Travail = {
    param($etat, $Branche, $Dossier)
    $ErrorActionPreference = 'Stop'
    $ProgressPreference = 'SilentlyContinue'
    function Etape([int]$n, [string]$texte) { $etat.n = $n; $etat.texte = $texte }
    # Télécharge un zip officiel, vérifie la signature du programme, puis seulement le met en place.
    function Poser([string]$nom, [string]$url, [string]$programme, [string]$editeur, [string]$empreinte) {
        $but = Join-Path $Dossier $nom
        if (Test-Path (Join-Path $but $programme)) { return }
        $zip = Join-Path $Dossier "$nom.zip"
        $neuf = Join-Path $Dossier "$nom.neuf"
        if (Test-Path $neuf) { Remove-Item -Recurse -Force $neuf }
        Invoke-WebRequest -UseBasicParsing $url -OutFile $zip
        if ($empreinte -and (Get-FileHash $zip -Algorithm SHA256).Hash -ne $empreinte) { throw "Le téléchargement de $nom est abîmé." }
        Expand-Archive -Path $zip -DestinationPath $neuf -Force
        # Certains zips ont un seul dossier au premier niveau (node-v…, platform-tools).
        $racine = $neuf
        if (-not (Test-Path (Join-Path $racine $programme))) { $racine = @(Get-ChildItem $neuf -Directory)[0].FullName }
        $signature = Get-AuthenticodeSignature (Join-Path $racine $programme)
        if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch $editeur) { throw "Le programme $nom n'a pas la bonne signature." }
        if (Test-Path $but) { Remove-Item -Recurse -Force $but }
        Move-Item $racine $but
        Remove-Item -Force $zip
        if (Test-Path $neuf) { Remove-Item -Recurse -Force $neuf }
    }
    function Lancer-Programme([string]$programme, [string]$souci) { $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
        $sortie = & (Join-Path $Dossier $programme) @args 2>&1 | ForEach-Object { "$_" }
        $ErrorActionPreference = $old
        if (-not $LASTEXITCODE) { return }
        # Le message du programme en entier, pour comprendre après coup.
        Set-Content -Path (Join-Path $Dossier 'preparer-erreur.txt') -Value $sortie -Encoding UTF8
        throw "$souci : $($sortie | Where-Object { $_ -notmatch 'complete log of this run' } | Select-Object -Last 1)" }
    function Git { Lancer-Programme 'git\cmd\git.exe' "Papote n'a pas pu être téléchargé" @args }
    try {
        New-Item -ItemType Directory -Force -Path $Dossier | Out-Null
        Etape 1 'Téléchargement des outils (1 sur 3)'
        $version = Invoke-RestMethod -UseBasicParsing 'https://api.github.com/repos/git-for-windows/git/releases/latest'
        $fichier = @($version.assets | Where-Object { $_.name -match '^MinGit-[\d.]+-64-bit\.zip$' })[0]
        Poser 'git' $fichier.browser_download_url 'cmd\git.exe' 'Johannes Schindelin' ("$($fichier.digest)" -replace '^sha256:', '')
        Etape 2 'Téléchargement des outils (2 sur 3)'
        $base = 'https://nodejs.org/dist/latest-v22.x'
        $ligne = @((Invoke-RestMethod -UseBasicParsing "$base/SHASUMS256.txt") -split "`n" | Where-Object { $_ -match 'node-v[\d.]+-win-x64\.zip$' })[0] -split '\s+'
        Poser 'node' "$base/$($ligne[1])" 'node.exe' 'OpenJS Foundation' $ligne[0]
        Etape 3 'Téléchargement des outils (3 sur 3)'
        Poser 'platform-tools' 'https://dl.google.com/android/repository/platform-tools-latest-windows.zip' 'adb.exe' 'O=Google LLC' ''
        Etape 4 'Téléchargement de Papote'
        $papote = Join-Path $Dossier 'Papote'
        if (Test-Path (Join-Path $papote '.git')) { Git -C $papote pull --ff-only }
        else {
            # Un téléchargement coupé la dernière fois : on repart de zéro.
            $neuf = Join-Path $Dossier 'Papote.neuf'
            if (Test-Path $neuf) { Remove-Item -Recurse -Force $neuf }
            Git clone --depth 1 --single-branch --branch $Branche 'https://github.com/tanguyreynaud/Papote-.git' $neuf
            Move-Item $neuf $papote
        }
        # PC qui a la clé d'administration (celui de Tanguy) : ses outils parlent à Papote avec firebase-admin, absent d'un
        # dossier neuf. Un PC relié depuis Papote Admin n'en a pas besoin.
        $outils = Join-Path $papote 'outils\admin'
        if ((Test-Path (Join-Path $env:USERPROFILE '.papote\cle-admin-firebase.json')) -and -not (Test-Path (Join-Path $outils 'node_modules\firebase-admin'))) {
            Push-Location $outils
            try { Lancer-Programme 'node\npm.cmd' "Les outils de Papote n'ont pas pu être téléchargés" install --ignore-scripts --no-package-lock --no-audit --no-fund }
            finally { Pop-Location }
        }
        Etape 5 'Dernier réglage'
        . (Join-Path $papote 'installation\lien-admin.ps1')
        Relier-PapoteAdmin
        $etat.fini = $true
    } catch {
        $etat.erreur = "$($_.Exception.Message)"
    }
}

$etat = [hashtable]::Synchronized(@{ n = 0; texte = 'Préparation'; fini = $false; erreur = '' })
if ($SansFenetre) {
    & $Travail $etat $Branche $Dossier
    if ($etat.erreur) { Write-Host "Étape $($etat.n) ($($etat.texte)) : $($etat.erreur)"; exit 1 }
    Write-Host 'Ce PC est prêt.'
    exit 0
}

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()
$bleu = [Drawing.Color]::FromArgb(79, 70, 229)
$f = New-Object Windows.Forms.Form -Property @{
    Text = 'Papote'; ClientSize = '520,300'; StartPosition = 'CenterScreen'; FormBorderStyle = 'FixedDialog'
    MaximizeBox = $false; BackColor = [Drawing.Color]::FromArgb(253, 250, 245); AutoScaleMode = 'Dpi'
}
$titre = New-Object Windows.Forms.Label -Property @{ Location = '20,50'; Size = '480,44'; TextAlign = 'MiddleCenter'; Font = (New-Object Drawing.Font 'Segoe UI', 19, ([Drawing.FontStyle]::Bold)); Text = 'Papote prépare ce PC' }
$texte = New-Object Windows.Forms.Label -Property @{ Location = '30,104'; Size = '460,64'; TextAlign = 'MiddleCenter'; Font = (New-Object Drawing.Font 'Segoe UI', 12); Text = '' }
$barre = New-Object Windows.Forms.ProgressBar -Property @{ Location = '60,184'; Size = '400,14'; Style = 'Marquee'; MarqueeAnimationSpeed = 30 }
$bouton = New-Object Windows.Forms.Button -Property @{ Location = '140,208'; Size = '240,52'; FlatStyle = 'Flat'; BackColor = $bleu; ForeColor = [Drawing.Color]::White; Font = (New-Object Drawing.Font 'Segoe UI', 12, ([Drawing.FontStyle]::Bold)); Visible = $false }
$bouton.FlatAppearance.BorderSize = 0
$f.Controls.AddRange(@($titre, $texte, $barre, $bouton))
function Demarrer {
    $etat.erreur = ''; $etat.fini = $false; $etat.n = 0; $etat.texte = 'Préparation'
    $titre.Text = 'Papote prépare ce PC'; $barre.Visible = $true; $bouton.Visible = $false
    $script:ps = [PowerShell]::Create().AddScript($Travail.ToString()).AddArgument($etat).AddArgument($Branche).AddArgument($Dossier)
    $null = $script:ps.BeginInvoke()
    $minuteur.Start()
}
$minuteur = New-Object Windows.Forms.Timer -Property @{ Interval = 300 }
$minuteur.Add_Tick({
    if ($etat.fini -and $Lien -cmatch '^papote-installer:\d{5}/[0-9a-f]{32}$') {
        # Papote Admin attend ce programme : la suite s'y affiche toute seule.
        $minuteur.Stop(); $barre.Visible = $false
        Start-Process powershell.exe "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$(Join-Path $Dossier 'Papote\installation\ouvrir-depuis-admin.ps1')`" $Lien"
        $titre.Text = 'Ce PC est prêt'
        $texte.Text = 'La suite est dans Papote Admin.'
        $bouton.Text = 'Continuer'; $bouton.Visible = $true
    } elseif ($etat.fini) {
        $minuteur.Stop(); $barre.Visible = $false
        $titre.Text = 'Ce PC est prêt'
        $texte.Text = "Dans Papote Admin : Stocks et envois, puis « J'installe une tablette »."
        $bouton.Text = 'Ouvrir Papote Admin'; $bouton.Visible = $true
    } elseif ($etat.erreur) {
        $minuteur.Stop(); $barre.Visible = $false
        $titre.Text = 'Pas encore prêt'
        $texte.Text = "$($etat.erreur)`nVérifie internet, puis réessaie."
        $bouton.Text = 'Réessayer'; $bouton.Visible = $true
    } else { $texte.Text = "$($etat.texte)`nQuelques minutes. Ne ferme pas cette fenêtre." }
})
$bouton.Add_Click({
    if ($etat.fini -and $Lien) { $f.Close() } elseif ($etat.fini) { Start-Process 'https://app.mapapote.fr/admin.html'; $f.Close() } else { Demarrer }
})
$f.Add_Shown({ $f.Activate(); Demarrer })
[void]$f.ShowDialog()
