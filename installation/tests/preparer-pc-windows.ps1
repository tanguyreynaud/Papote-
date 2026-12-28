# Essai de « Préparer ce PC » sur un vrai Windows neuf (.github/workflows/preparer-pc.yml), sous Windows PowerShell 5.1 :
# vrais téléchargements, vraies signatures, puis la fenêtre d'installation lancée SANS git, node ni adb dans le PATH de Windows.
param([Parameter(Mandatory)][string]$Branche, [string]$Images = $env:TEMP)
$ErrorActionPreference = 'Stop'
function Verifier($ok, $quoi) { if (-not $ok) { throw "RATÉ : $quoi" }; Write-Host "  ok  $quoi" }
$script = Join-Path $PSScriptRoot '..\preparer-pc.ps1'
$dossier = Join-Path $env:LOCALAPPDATA 'Papote'
$powershell = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
$env:PATH = "$env:SystemRoot\System32;$env:SystemRoot;$env:SystemRoot\System32\WindowsPowerShell\v1.0"
Verifier (-not (Get-Command git, node, adb -ErrorAction SilentlyContinue)) 'PC neuf : ni git, ni node, ni adb'

foreach ($tour in 'première fois', 'relancé') {
    $debut = Get-Date
    & $powershell -NoProfile -ExecutionPolicy Bypass -File $script -Branche $Branche -SansFenetre
    Verifier ($LASTEXITCODE -eq 0) ("$tour : prêt en {0:N0} s" -f ((Get-Date) - $debut).TotalSeconds)
}
foreach ($p in 'git\cmd\git.exe', 'node\node.exe', 'platform-tools\adb.exe', 'Papote\installation\Papote.apk') { Verifier (Test-Path (Join-Path $dossier $p)) $p }
Verifier (-not (Test-Path (Join-Path $dossier 'Papote\outils\admin\node_modules'))) 'PC relié depuis Papote Admin : pas de module en plus'

# PC de Tanguy : il a la clé d'administration (ici une fausse), donc ses outils ont besoin de firebase-admin.
$fausseCle = Join-Path $env:USERPROFILE '.papote\cle-admin-firebase.json'
New-Item -ItemType Directory -Force -Path (Split-Path $fausseCle) | Out-Null
Set-Content $fausseCle '{}'
try {
    & $powershell -NoProfile -ExecutionPolicy Bypass -File $script -Branche $Branche -SansFenetre
    if ($LASTEXITCODE) { Get-Content (Join-Path $dossier 'preparer-erreur.txt') -Encoding UTF8; $global:LASTEXITCODE = 1 }
    Verifier ($LASTEXITCODE -eq 0) "PC avec la clé d'administration : prêt"
    Push-Location (Join-Path $dossier 'Papote\outils\gestion')
    & (Join-Path $dossier 'node\node.exe') -e "require('../admin/node_modules/firebase-admin'); require('../admin/node_modules/firebase-admin/lib/firestore')"
    $charge = $LASTEXITCODE; Pop-Location
    Verifier ($charge -eq 0) 'ses outils se chargent'
} finally { Remove-Item $fausseCle }
Verifier (-not (Test-Path (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Installer une tablette.lnk'))) 'aucune icône posée sur le bureau'
Verifier ((Get-Item 'HKCU:\Software\Classes\papote-installer\shell\open\command').GetValue('') -match 'AppData\\Local\\Papote\\Papote\\installation\\ouvrir-depuis-admin\.ps1') 'Papote Admin relié à ce dossier'

# La fenêtre d'installation, comme ouverte par Papote Admin. Le faux serveur dit « PC pas relié », « en attente », « qui est
# connecté ? », puis « relié » avec le laissez-passer.
$faux = Join-Path $env:TEMP 'faux-poste.js'
@'
let n = 0;
require('http').createServer((q, r) => { let t = ''; q.on('data', (x) => { t += x; }); q.on('end', () => {
  const { cle, passe } = JSON.parse(t).data; n += 1; r.setHeader('content-type', 'application/json');
  if (n === 1 || !/^[\w-]{43}$/.test(cle)) { r.statusCode = 403; r.end(JSON.stringify({ error: { status: 'PERMISSION_DENIED', message: 'pas relié' } })); }
  else r.end(JSON.stringify({ result: { lignes: [], code: 0, attente: n === 2, personne: passe === 'p'.repeat(43) ? 'ok' : 'absente' } })); }); }).listen(18099);
'@ | Set-Content -Path $faux -Encoding ASCII
$serveur = Start-Process (Join-Path $dossier 'node\node.exe') $faux -PassThru -WindowStyle Hidden
$env:PAPOTE_POSTE_URL = 'http://localhost:18099/'
Remove-Item (Join-Path $env:USERPROFILE '.papote\cle-pc.json') -ErrorAction SilentlyContinue
$jeton = 'a' * 32
$fenetre = Start-Process $powershell "-NoProfile -ExecutionPolicy Bypass -File `"$dossier\Papote\installation\ouvrir-depuis-admin.ps1`" papote-installer:23456/$jeton" -PassThru -WindowStyle Hidden
try {
    $entetes = @{ 'X-Papote' = $jeton }
    function Evenements { (Invoke-RestMethod -UseBasicParsing 'http://localhost:23456/api/evenements?depuis=0' -Headers $entetes).e }
    function Attendre($condition) {
        for ($i = 0; $i -lt 90; $i++) {
            $e = @(try { Evenements } catch { })
            $trouve = @($e | Where-Object $condition)
            if ($trouve.Count) { return $trouve[0] }
            Start-Sleep -Seconds 1
        }
        throw "RATÉ : rien vu en 90 s ($($e | ConvertTo-Json -Compress))"
    }
    $poste = Attendre { $_.t -eq 'poste' }
    Verifier (-not $poste.ok -and $poste.empreinte -match '^[0-9a-f]{64}$') 'PC pas encore relié : empreinte donnée à la page'
    $null = Attendre { $_.t -eq 'pc-pret' }
    $pc = @(Evenements | Where-Object { $_.t -eq 'pc' })
    Verifier (@($pc | Where-Object { $_.x -eq 'Papote à jour sur ce PC' }).Count -eq 1) 'Papote se met à jour tout seul'
    Verifier (-not @($pc | Where-Object { -not $_.ok }).Count) "rien ne manque ($($pc.x -join ' | '))"
    $null = Invoke-RestMethod -UseBasicParsing -Method Post 'http://localhost:23456/api/action' -Headers $entetes -Body '{"a":"verifier-poste"}'
    Verifier ((Attendre { $_.t -eq 'poste' -and $_.attente }).attente) 'le PC attend l''accord d''un responsable'
    $null = Invoke-RestMethod -UseBasicParsing -Method Post 'http://localhost:23456/api/action' -Headers $entetes -Body '{"a":"verifier-poste"}'
    Verifier ((Attendre { $_.t -eq 'poste' -and $_.qui }).qui) 'PC autorisé : il demande qui est connecté'
    $null = Invoke-RestMethod -UseBasicParsing -Method Post 'http://localhost:23456/api/action' -Headers $entetes -Body ('{"a":"passe","v":"' + ('p' * 43) + '"}')
    Verifier ((Attendre { $_.t -eq 'poste' -and $_.ok }).ok) 'personne connectée dans Papote Admin : le PC est ouvert'
    $null = Invoke-RestMethod -UseBasicParsing -Method Post 'http://localhost:23456/api/action' -Headers $entetes -Body '{"a":"fermer"}'
} finally {
    foreach ($p in $fenetre, $serveur) { if (-not $p.HasExited) { $p.Kill() } }
}

# La petite fenêtre « Papote prépare ce PC », photographiée en cours puis finie.
$p = Start-Process $powershell "-NoProfile -ExecutionPolicy Bypass -File `"$script`" -Branche $Branche -Lien papote-installer:23457/$jeton" -PassThru
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Start-Sleep -Seconds 3
foreach ($nom in 'en-cours', 'pret') {
    $e = [Windows.Forms.Screen]::PrimaryScreen.Bounds
    $b = New-Object Drawing.Bitmap $e.Width, $e.Height
    [Drawing.Graphics]::FromImage($b).CopyFromScreen(0, 0, 0, 0, $b.Size)
    $b.Save((Join-Path $Images "preparer-pc-$nom.png"))
    if ($nom -eq 'en-cours') { Start-Sleep -Seconds 25 }
}
$page = Invoke-WebRequest -UseBasicParsing "http://localhost:23457/?k=$jeton"
Verifier ($page.StatusCode -eq 200) 'la suite s''ouvre toute seule pour la page de Papote Admin qui attend'
$null = Invoke-RestMethod -UseBasicParsing -Method Post 'http://localhost:23457/api/action' -Headers @{ 'X-Papote' = $jeton } -Body '{"a":"fermer"}'
Verifier (-not $p.HasExited) 'la fenêtre reste ouverte jusqu''au bouton'
$p.Kill()
