# Installe la sauvegarde automatique de Papote : chaque dimanche à 3 h (rattrapée à l'allumage ou à midi si elle
# a plus de 6 jours), sauvegarder.bat --auto --vers <dossier>, journal dans %USERPROFILE%\.papote\sauvegarde-hebdo\journal.txt.
# Utilisation : .\installer-sauvegarde-hebdo.bat "G:\Mon Drive\PapoteSauvegardes"   (dossier par défaut : Documents\PapoteSauvegardes)
#               .\installer-sauvegarde-hebdo.bat -Retirer                 (supprime la tâche)
#               .\installer-sauvegarde-hebdo.bat "G:\Mon Drive\PapoteSauvegardes" -Copie "E:\Papote"
#                 (copie chiffrée en plus, HORS du compte Google : clé USB, disque, dossier d'un autre nuage ;
#                  phrase secrète dans %USERPROFILE%\.papote\phrase-sauvegarde.txt, ET sur papier au coffre)
#
# 27/11 : la tâche lance une COPIE des scripts, rangée dans %USERPROFILE%\.papote\sauvegarde-hebdo, et plus le dépôt.
# Avant, elle lançait le sauvegarder.bat du dossier où l'installeur avait été lancé (papote-deploiement) : quand ce
# dossier passait sur la branche de l'admin ou de la tablette pour publier, sauvegarder.bat n'y existait plus et
# chaque dimanche finissait sur « n'est pas reconnu en tant que commande » dans journal.txt, sans rien signaler.
# Pour prendre une nouvelle version des scripts : relancer cet installeur depuis main.
#
# 04/12 : la sauvegarde n'avait réussi qu'une fois (27/11, à l'installation) ; le dimanche 29/11 n'a rien donné.
# Trois réglages Windows l'en empêchaient sans rien écrire nulle part :
#   - PC portable sur batterie : par défaut, Windows NE LANCE PAS une tâche sur batterie et l'arrête si on débranche ;
#   - un seul déclencheur (dimanche 3 h) : PC éteint ou en veille, le rattrapage dépend de Windows et n'est pas sûr ;
#   - le journal était écrit sur G: (Google Drive) : si Drive n'est pas encore démarré, même l'erreur est perdue.
# Maintenant : permis sur batterie, trois déclencheurs (dimanche 3 h, chaque allumage de session + 10 min, chaque
# jour à 12 h) avec --si-plus-de 6 (rien à faire si la dernière réussie a moins de 6 jours : une seule sauvegarde par
# semaine, mais un dimanche manqué est rattrapé au prochain allumage), --attendre 15 (laisse Drive monter G:), et le
# journal sur le disque du PC : %USERPROFILE%\.papote\sauvegarde-hebdo\journal.txt. Tout échec est noté dans la base
# et le serveur envoie un e-mail à Papote dans l'heure (functions/surveillance.js).
param([string]$Dossier = "$env:USERPROFILE\Documents\PapoteSauvegardes", [string]$Copie = '', [switch]$Retirer)

$ErrorActionPreference = 'Stop'
$Nom = 'Papote - sauvegarde hebdomadaire'
if ($Retirer) {
    Unregister-ScheduledTask -TaskName $Nom -Confirm:$false -ErrorAction SilentlyContinue
    Write-Host "Tâche « $Nom » retirée." -ForegroundColor Green
    exit 0
}
$scripts = 'sauvegarder.bat', 'sauvegarder.js', 'base.js', 'sauvegarde-lib.js', 'chiffrement.js', 'package.json'
foreach ($f in $scripts) {
    if (-not (Test-Path (Join-Path $PSScriptRoot $f))) { Write-Host "$f introuvable à côté de ce script : lancer l'installeur depuis main." -ForegroundColor Red; exit 1 }
}
$node = Get-Command node -CommandType Application -ErrorAction SilentlyContinue
if (-not $node) { Write-Host "Node.js introuvable : installer Node 22 d'abord." -ForegroundColor Red; exit 1 }
$cle = Join-Path $env:USERPROFILE '.papote\cle-admin-firebase.json'
if (-not (Test-Path $cle)) { Write-Host "Clé d'administration introuvable : $cle" -ForegroundColor Red; exit 1 }
New-Item -ItemType Directory -Force -Path $Dossier | Out-Null

if ($Copie -and -not (Test-Path (Join-Path $env:USERPROFILE '.papote\phrase-sauvegarde.txt'))) {
    Write-Host "Phrase secrète introuvable : créer $env:USERPROFILE\.papote\phrase-sauvegarde.txt (une ligne, 5 mots au moins) et l'écrire aussi sur papier." -ForegroundColor Red; exit 1
}
# Dossier de la copie chiffrée : créé s'il manque, du moment que son lecteur est là (G: de Google Drive démarré,
# clé USB branchée). Sinon on le dit tout de suite plutôt qu'au premier essai.
if ($Copie) {
    $lecteur = Split-Path -Qualifier $Copie -ErrorAction SilentlyContinue
    if ($lecteur -and -not (Test-Path $lecteur)) {
        Write-Host "Lecteur $lecteur introuvable pour la copie chiffrée : démarrer Google Drive (ou brancher la clé USB), puis relancer." -ForegroundColor Red; exit 1
    }
    New-Item -ItemType Directory -Force -Path $Copie | Out-Null
}
# Copie des scripts dans un dossier qui ne bouge pas (voir l'en-tête), avec son propre firebase-admin.
$ici = Join-Path $env:USERPROFILE '.papote\sauvegarde-hebdo'
New-Item -ItemType Directory -Force -Path $ici | Out-Null
foreach ($f in $scripts) { Copy-Item -Force (Join-Path $PSScriptRoot $f) $ici }
Write-Host "Scripts copiés dans $ici. Installation de firebase-admin (une minute)..." -ForegroundColor Cyan
Push-Location $ici
& npm install --silent --no-audit --no-fund
$npm = $LASTEXITCODE
Pop-Location
if ($npm -ne 0 -or -not (Test-Path (Join-Path $ici 'node_modules\firebase-admin'))) {
    Write-Host "npm install a échoué dans $ici : vérifier Internet, puis relancer cet installeur." -ForegroundColor Red; exit 1
}
$bat = Join-Path $ici 'sauvegarder.bat'
$journal = Join-Path $ici 'journal.txt'
$copieArg = if ($Copie) { " --copie `"$Copie`"" } else { '' }
$commande = "/c `"`"$bat`" --auto --si-plus-de 6 --attendre 15 --vers `"$Dossier`"$copieArg >> `"$journal`" 2>&1`""
$action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument $commande -WorkingDirectory $ici
$dimanche = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Sunday -At 3:00
$allumage = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$allumage.Delay = 'PT10M'
$midi = New-ScheduledTaskTrigger -Daily -At 12:00
$reglages = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -ExecutionTimeLimit (New-TimeSpan -Hours 3) -MultipleInstances IgnoreNew -WakeToRun:$false
Register-ScheduledTask -TaskName $Nom -Action $action -Trigger $dimanche, $allumage, $midi -Settings $reglages -Force | Out-Null
Write-Host "Tâche « $Nom » installée : dimanche 3 h, et rattrapée à l'allumage ou à midi si la dernière a plus de 6 jours, vers $Dossier." -ForegroundColor Green
Write-Host "Journal : $journal. Vérifier une fois par mois, depuis outils\admin du dépôt : .\verifier-sauvegarde.bat `"$Dossier\papote-<date>`""
Write-Host "Premier essai maintenant (sauvegarde complète, sans attendre les 6 jours)..." -ForegroundColor Cyan
# Même forme que la commande de la tâche (/c ""bat" ... 2>&1"), passée telle quelle par Start-Process (relecture
# 04/12) : avec « & cmd.exe /c "..." », le résultat dépendait de la façon dont PowerShell remet les guillemets, et cmd
# retire le premier et le dernier guillemet de la ligne : le chemin « G:\Mon Drive\... » pouvait être coupé.
$essai = "/c `"`"$bat`" --auto --attendre 1 --vers `"$Dossier`"$copieArg >> `"$journal`" 2>&1`""
$p = Start-Process -FilePath 'cmd.exe' -ArgumentList $essai -WorkingDirectory $ici -Wait -PassThru -NoNewWindow
if ($p.ExitCode -eq 0) {
    Write-Host "Sauvegarde réussie. Détail : $journal" -ForegroundColor Green
} else {
    Write-Host "La sauvegarde a échoué : ouvrir $journal (dernières lignes) et le donner à Claude." -ForegroundColor Red
}
