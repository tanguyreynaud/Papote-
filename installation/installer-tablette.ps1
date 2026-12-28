# Installe Papote sur une tablette Android branchée en USB (débogage USB activé).
# Utilisation : double-cliquer sur installer-tablette.bat, ou
#   powershell -ExecutionPolicy Bypass -File installer-tablette.ps1 -Code ABCD-2345
#   (-Code : code tablette, créé dans l'app famille, Réglages > Installer une tablette)
#   (-Serial XXXX pour choisir la tablette si plusieurs appareils sont branchés, -Oui pour ne rien demander)
# Tablettes Android 9 et plus.
#   -Wifi "Nom du réseau" -MotDePasse "..." pour connecter la tablette au wifi au passage.
#   -Ville "Lyon" pour la ville de la météo (sinon la famille la choisit depuis son appli).
# Câble débranché en cours de route : le script attend la tablette et reprend. Relancer le script sur une tablette
# déjà installée ne casse rien : ce qui est fait est revu, le reste est refait (10/12).
#   Refuse une tablette hors critères (vrai Android 13+, puce 4G récente) ; -Essai pour un simple test.
param(
    [string]$Code,
    [string]$Serial,
    [string]$Wifi,
    [string]$MotDePasse,
    # Numéros prévenus par SMS si la tablette (avec carte SIM) perd internet, séparés par des virgules
    [string]$Numeros,
    # -Canal test : tablette de test, qui reçoit les nouvelles versions avant les autres
    [string]$Canal,
    # Ville de la météo ; la famille peut la changer ensuite depuis son appli
    [string]$Ville,
    # -Essai : installe quand même une tablette hors critères (tests seulement, jamais pour un client)
    [switch]$Essai,
    # -SansControle : pas de contrôle atelier (son, micro, caméra, écran) ; jamais pour une tablette vendue
    [switch]$SansControle,
    # -Reprise <n° de série> : « Reprendre » dans Papote Admin (28/12). Rien n'est redemandé si c'est bien cette tablette
    [string]$Reprise,
    [switch]$Oui
)

$ErrorActionPreference = 'Stop'
$Package = 'com.papote.tablette'
$messageChargeReste = $false
# Version minimale d'une tablette de client (voir 10 ter). À monter quand une version devient indispensable à l'envoi.
$VersionMinClient = 255
$Apk = Join-Path $PSScriptRoot 'Papote.apk'

function Say($text, $color = 'Gray') { Write-Host $text -ForegroundColor $color }
# Fenêtre « Installer une tablette » (23/12) : sans elle, rien ne change (voir fenetre-liaison.ps1).
. (Join-Path $PSScriptRoot 'fenetre-liaison.ps1')
function Attendre-Fermeture { if (-not $Oui -and -not $script:Fenetre) { Read-Host "`nAppuyez sur Entrée pour fermer" | Out-Null } }
function Fail($text) {
    Say "`n$text" 'Red'
    Signaler-Fin $false @("$text".Trim())
    Attendre-Fermeture
    exit 1
}

# Erreur imprévue : un message et la fenêtre reste ouverte (sinon, lancée par double-clic, elle se fermait d'un coup
# sans rien dire, 10/12).
trap {
    # La personne a fermé la fenêtre : rien d'anormal, « Reprendre » l'attend dans Papote Admin.
    if ("$($_.Exception.Message)" -match 'la fenêtre a été fermée') { Signaler-Fin $false @('La fenêtre a été fermée.'); exit 1 }
    Say "`nL'installation s'est arrêtée sur une erreur imprévue : $($_.Exception.Message)" 'Red'
    Say 'Rien n''est abîmé. Vérifiez le câble, puis relancez installer-tablette.bat : ce qui est déjà fait est gardé.' 'Red'
    Signaler-Fin $false @("Arrêt sur une erreur imprévue : $($_.Exception.Message). Rien n'est abîmé : vérifiez le câble puis réessayez.")
    Attendre-Fermeture
    exit 1
}

function Find-Adb {
    $cmd = Get-Command adb -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($cmd -and $cmd.Path) { return $cmd.Path }
    $candidates = @(
        (Join-Path $PSScriptRoot 'platform-tools\adb.exe'),
        "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe",
        'C:\Android\Sdk\platform-tools\adb.exe',
        "$env:LOCALAPPDATA\Flutter\platform-tools\adb.exe"
    )
    foreach ($c in $candidates) { if (Test-Path $c) { return $c } }
    return $null
}

# La tablette a disparu d'adb (câble débranché, prise USB qui lâche, tablette qui redémarre).
function Debranchee($texte) {
    return "$texte" -match "(?m)^(adb: )?error: (no devices/emulators found|device '[^']*' not found|device offline|closed)"
}

# Exécute adb et renvoie la sortie texte sans faire échouer le script.
# Une fois la tablette trouvée ($script:Surveiller), une commande qui la trouve débranchée attend qu'elle revienne
# et est refaite (10/12 : avant, chaque réglage échouait en silence et la fin disait « Terminé ! »).
function Adb {
    for ($tour = 0; ; $tour++) {
        $old = $ErrorActionPreference
        $ErrorActionPreference = 'Continue'
        $out = & $script:AdbExe @args 2>&1 | ForEach-Object { "$_" }
        $script:AdbExit = $LASTEXITCODE
        $ErrorActionPreference = $old
        $texte = ($out -join "`n").Trim()
        if (-not $script:Surveiller -or $tour -ge 5 -or $args.Count -eq 0 -or $args[0] -notin @('shell', 'install') -or -not (Debranchee $texte)) {
            return $texte
        }
        Say "`nLa tablette ne répond plus : le câble USB est sans doute débranché. Rebranchez-la, l'installation reprend toute seule." 'Yellow'
        $ErrorActionPreference = 'Continue'
        & $script:AdbExe wait-for-device 2>&1 | Out-Null
        $ErrorActionPreference = $old
        Start-Sleep -Seconds 2
        Say 'Tablette retrouvée : on reprend.' 'Green'
    }
}

function KiosqueActif { return (Adb shell dpm list-owners) -match "$([regex]::Escape($Package)).*DeviceOwner" }

Say "=== Installation de Papote sur une tablette ===`n" 'Cyan'

if (-not (Test-Path $Apk)) { Fail "Fichier introuvable : $Apk" }
$script:AdbExe = Find-Adb
if (-not $script:AdbExe) {
    Fail ("ADB est introuvable. Téléchargez les « SDK Platform-Tools » sur developer.android.com, " +
          "puis copiez le dossier platform-tools à côté de ce script.")
}

# Un téléphone ? Petit écran (moins de 600 dp de large) et Android ne dit pas « tablet ». Dans le doute : non, et la
# question « Installer Papote sur … ? » reste posée. (28/12 : le téléphone de Tanguy, branché lui aussi.)
function Est-Telephone([string]$appareil) {
    if ((Adb -s $appareil shell getprop ro.build.characteristics) -match 'tablet') { return $false }
    $taille = [regex]::Matches((Adb -s $appareil shell wm size), 'size: (\d+)x(\d+)')
    $densite = [regex]::Matches((Adb -s $appareil shell wm density), 'density: (\d+)')
    if (-not $taille.Count -or -not $densite.Count) { return $false }
    # Dernière ligne = valeur en service (« Override … » après « Physical … »).
    $t = $taille[$taille.Count - 1]; $d = [int]$densite[$densite.Count - 1].Groups[1].Value
    if (-not $d) { return $false }
    return ([Math]::Min([int]$t.Groups[1].Value, [int]$t.Groups[2].Value) * 160 / $d) -lt 600
}

# 1. Tablette branchée et autorisée
Signaler-Etape 2
Adb start-server | Out-Null
if ($Serial) { $env:ANDROID_SERIAL = $Serial }
$attenteDite = ''
while ($true) {
    $lines = (Adb devices) -split "`n" | Select-Object -Skip 1 | Where-Object { $_.Trim() }
    if ($Serial) { $lines = @($lines | Where-Object { $_ -match "^$([regex]::Escape($Serial))\s" }) }
    $ready = @($lines | Where-Object { $_ -match "`tdevice$" })
    $unauthorized = @($lines | Where-Object { $_ -match 'unauthorized' })
    # Les téléphones branchés sont mis de côté : jamais installés, et ils n'empêchent pas d'installer la tablette.
    $telephones = @($ready | Where-Object { Est-Telephone ($_ -split '\s+')[0] })
    $ready = @($ready | Where-Object { $_ -notin $telephones })
    if ($ready.Count -eq 1) { break }
    if ($ready.Count -gt 1) { Fail 'Plusieurs appareils sont branchés. Ne laissez que la tablette à installer (ou utilisez -Serial).' }
    $attente = if ($telephones.Count -and -not $unauthorized.Count) {
        $nomTelephone = Adb -s ($telephones[0] -split '\s+')[0] shell getprop ro.product.model
        "Téléphone branché ($nomTelephone) : Papote ne s'installe pas dessus. Branchez la tablette."
    } elseif ($unauthorized.Count) {
        "Sur la tablette, acceptez la fenêtre « Autoriser le débogage USB ? » (cochez « Toujours autoriser »)."
    } else {
        'En attente de la tablette : branchez-la en USB, avec le débogage USB activé.'
    }
    # Dit une fois par changement (dans la fenêtre, la même phrase répétée toutes les 3 s remplissait le détail).
    if ($attente -ne $attenteDite -or -not $script:Fenetre) { Say $attente 'Yellow'; $attenteDite = $attente }
    Start-Sleep -Seconds 3
}
# La suite parle à CETTE tablette seulement : un autre appareil branché après coup n'est jamais installé par erreur.
if (-not $Serial) { $env:ANDROID_SERIAL = ($ready[0] -split '\s+')[0] }
$script:Surveiller = $true

$model = Adb shell getprop ro.product.model
$android = Adb shell getprop ro.build.version.release
$sdk = [int](Adb shell getprop ro.build.version.sdk)
Say "Appareil détecté : $model (Android $android)" 'Green'
$serie = (Adb shell getprop ro.serialno).Trim()
$memeTablette = $Reprise -and $serie -eq $Reprise
if ($Reprise -and -not $memeTablette -and -not $Oui) {
    $answer = Demander 'autre-tablette' "Ce n'est pas la tablette à reprendre. Installer celle-ci à la place ?" @(
        @{ v = 'N'; x = 'Arrêter' }, @{ v = 'O'; x = 'Installer celle-ci' }
    ) 'Ce n''est pas la tablette à reprendre. Installer celle-ci à la place ? (O/N)'
    if ($answer -notmatch '^[oOyY]') { Fail 'Ce n''est pas la tablette à reprendre. Branchez la bonne, puis réessayez.' }
}
# Tout se fait en Wi-Fi, la carte SIM ne sert qu'à la fin (07/12 : une remise à zéro sur la SIM = ~80 Mo du forfait).
if ($Wifi) {
    $res = if ($MotDePasse) { Adb shell cmd wifi connect-network "`"$Wifi`"" wpa2 "`"$MotDePasse`"" } else { Adb shell cmd wifi connect-network "`"$Wifi`"" open }
    Say "Wifi « $Wifi » : $res" 'DarkGray'
    Start-Sleep -Seconds 8
}
if ((Adb shell cmd wifi status) -notmatch 'connected to') {
    Say "La tablette n'est pas en Wi-Fi : tout ce qu'elle télécharge passerait par la carte SIM." 'Yellow'
    if (KiosqueActif) {
        # Deuxième lancement : en mode kiosque, l'écran Wi-Fi d'Android ne peut pas s'ouvrir par-dessus Papote (10/12 :
        # le script attendait devant un écran qui n'apparaissait jamais).
        Say ('Elle est déjà en mode kiosque : l''écran Wi-Fi ne peut pas s''ouvrir. Si besoin, relancez avec ' +
             '-Wifi "Nom du réseau" -MotDePasse "mot de passe". On continue.') 'Yellow'
    } elseif (-not $Oui) {
        Adb shell am start -a android.settings.WIFI_SETTINGS | Out-Null
        # Redemandé : dire pourquoi (28/12, la même question revenait sans explication).
        $demandeWifi = "Connectez la tablette au Wi-Fi de la maison, sur l'écran qui vient de s'ouvrir."
        do {
            $r = Demander 'wifi' $demandeWifi @(
                @{ v = ''; x = "C'est fait" }, @{ v = 'passer'; x = 'Continuer sans Wi-Fi' }
            ) "Connectez-la au Wi-Fi sur l'écran ouvert, puis appuyez sur Entrée (ou tapez « passer »)"
            $demandeWifi = "La tablette n'est pas encore en Wi-Fi. Choisissez le réseau et tapez son mot de passe, sur la tablette."
        } while ($r -ne 'passer' -and (Adb shell cmd wifi status) -notmatch 'connected to')
        if ($r -ne 'passer') { Say 'Tablette en Wi-Fi.' 'Green' }
    }
}
if ($sdk -lt 28) { Fail "Papote demande une tablette Android 9 ou plus récente (celle-ci : Android $android)." }

# Critères des tablettes vendues : vrai Android 13 ou plus (le niveau système ne se maquille pas,
# contrairement au numéro affiché) et une puce 4G récente. Hors critères : refusée, sauf -Essai.
$puce = (Adb shell getprop ro.board.platform).Trim().ToLower()
$niveaux = @{ 28 = '9'; 29 = '10'; 30 = '11'; 31 = '12'; 32 = '12L'; 33 = '13'; 34 = '14'; 35 = '15'; 36 = '16' }
$vrai = if ($niveaux.ContainsKey($sdk)) { $niveaux[$sdk] } else { "niveau $sdk" }
$refus = @()
if ($sdk -lt 33) { $refus += "Android trop ancien : affiche $android, en réalité Android $vrai (il faut 13 ou plus)." }
if ($puce -match 'sc7731|sc9832|sc7730|mt6580') { $refus += "Puce $puce : 3G seulement, pas de 4G." }
elseif ($puce -match 'sc9863|sp9863') { $refus += "Puce $puce : ancienne et lente pour la visio (prendre une Unisoc T606 ou plus récente)." }
if ($refus.Count) {
    foreach ($r in $refus) { Say $r 'Yellow' }
    if (-not $Essai) { Fail 'Tablette hors critères : installation refusée (ajoutez -Essai pour un simple test).' }
    Say 'Installation d''essai (-Essai) : cette tablette ne doit pas être envoyée à un client.' 'Yellow'
}
# Stock (espace admin) : la tablette n'y est notée « Préparée » qu'à la toute fin, quand tous les contrôles sont bons
# (relecture du 25/12 : notée avant, elle restait « Préparée », donc proposée à l'envoi, avec « Ne pas envoyer » à l'écran).
# Seulement sur un PC relié à Papote (outils\gestion\poste.js), ou qui a encore la clé d'administration.
$cleAdmin = Join-Path $env:USERPROFILE '.papote\cle-admin-firebase.json'
$outil = Join-Path $PSScriptRoot '..\outils\gestion\preparer-tablette.js'
$stockRelie = -not $refus.Count -and ((Test-Path $cleAdmin) -or (Test-Path (Join-Path $env:USERPROFILE '.papote\cle-pc.json')))
$modele = (Adb shell getprop ro.product.model).Trim()
# Ni mode kiosque ni Papote au départ : la tablette sort du carton ou d'une remise à zéro, rien d'une ancienne famille
# n'est dessus. C'est la preuve demandée pour une tablette revenue d'un client.
$preuve = @()
if (-not (KiosqueActif) -and (Adb shell dumpsys package $Package) -notmatch 'versionCode=[1-9]') { $preuve = @('--neuve') }

# Tablette d'essai : notée comme telle dans le stock, jamais proposée pour un client. Réinstallée normalement, elle le redevient.
$pourLeStock = @(if ($Canal -eq 'test') { '--essai' })

# Note la tablette « Préparée ». Renvoie '' si c'est fait (ou si le choix n'a pas été donné), sinon la raison.
function Noter-Stock {
    try {
        $sortie = (& node $outil --serie $serie --modele $modele @preuve @pourLeStock 2>&1 | ForEach-Object { "$_" }) -join "`n"
        if ($LASTEXITCODE -eq 4) {
            # Boîtes déjà numérotées à la réception du colis (Papote Admin) : le numéro écrit au feutre fait le lien.
            $boites = @($sortie -split "`n" | Where-Object { $_ -match "^NUMERO`t" } | ForEach-Object { $p = $_ -split "`t"; [pscustomobject]@{ Numero = $p[1]; Libelle = $p[2] } })
            if ($Oui) {
                Say "`nStock : quel numéro est écrit sur la boîte ? Tablette non notée (relancez sans -Oui pour répondre)." 'Yellow'
            } else {
                Say "`nBoîtes reçues qui attendent leur installation :" 'Cyan'
                foreach ($b in $boites) { Say "  $($b.Numero)  $($b.Libelle)" }
                $boutons = @($boites | ForEach-Object { @{ v = $_.Numero; x = $_.Numero } }) + @(@{ v = 'inconnu'; x = 'Je ne sais pas (la plus ancienne sera prise)' })
                $numero = $null
                while (-not $numero) {
                    $n = "$(Demander 'numero' 'Quel numéro est écrit sur la boîte ?' $boutons 'Quel numéro est écrit sur la boîte ? (T-005, ou Entrée si vous ne savez pas)')".Trim().ToUpper()
                    if (-not $n -or $n -eq 'INCONNU') { $numero = 'inconnu' }
                    elseif ($n -match '^T?-?0*(\d{1,5})$') { $lu = [int]$Matches[1]; $numero = @($boites | Where-Object { [int]($_.Numero -replace '\D') -eq $lu })[0].Numero }
                    if (-not $numero) { Say '  Ce numéro n''attend pas d''installation : regardez la boîte.' 'Yellow' }
                }
                $sortie = (& node $outil --serie $serie --modele $modele @preuve @pourLeStock --numero $numero 2>&1 | ForEach-Object { "$_" }) -join "`n"
            }
        }
        if ($LASTEXITCODE -eq 3) {
            # Plusieurs achats possibles : laquelle est la boîte en main (pour savoir quoi renvoyer en cas de souci).
            $choix = @($sortie -split "`n" | Where-Object { $_ -match "^CHOIX`t" } | ForEach-Object { $p = $_ -split "`t"; [pscustomobject]@{ Id = $p[1]; Libelle = $p[2] } })
            $achat = $null
            if ($Oui -or -not $choix.Count) {
                Say "`nStock : plusieurs achats possibles, tablette non notée (relancez sans -Oui pour choisir)." 'Yellow'
            } else {
                Say "`nPlusieurs commandes de ce modèle attendent leur installation :" 'Cyan'
                for ($i = 0; $i -lt $choix.Count; $i++) { Say ("  {0}) {1}" -f ($i + 1), $choix[$i].Libelle) }
                $boutons = @(for ($i = 0; $i -lt $choix.Count; $i++) { @{ v = "$($i + 1)"; x = $choix[$i].Libelle } })
                while (-not $achat) {
                    $n = Demander 'commande' 'Quelle commande correspond à la boîte que vous avez en main ?' $boutons 'Quelle commande correspond à la boîte que vous avez en main ? (numéro)'
                    if ($n -match '^\d+$' -and [int]$n -ge 1 -and [int]$n -le $choix.Count) { $achat = $choix[[int]$n - 1].Id }
                }
                $sortie = (& node $outil --serie $serie --modele $modele @preuve @pourLeStock --achat $achat 2>&1 | ForEach-Object { "$_" }) -join "`n"
            }
        }
        if ($LASTEXITCODE -in 3, 4) { return '' }  # pas de choix fait : déjà signalé
        if ($LASTEXITCODE -eq 5) { return "INCHANGE $sortie" }
        if ($LASTEXITCODE) { return $sortie }
        & {
            Say ''
            foreach ($ligne in ($sortie -split "`n")) {
                if ($ligne -match '>>>') { Write-Host " $ligne " -ForegroundColor Black -BackgroundColor Yellow } else { Say $ligne 'Green' }
            }
            # Le T-… est aussi gardé par la tablette : appui de 5 s sur l'heure pour le revoir (autocollant arraché).
            # La fenêtre dit à quel achat la tablette est reliée, en une ligne (« Tablette T-004 : Tab 60 Pro · Cdiscount · … »).
            $ligneAchat = @($sortie -split "`n" | Where-Object { $_ -match '^Tablette T-\d+ (: |ajoutée|réinstallée)|^Tablette déjà notée' }) | Select-Object -First 1
            if ($ligneAchat -match '^Tablette T-\d+ : (.+?)\.?$') { $script:AchatCarton = $Matches[1] }
            elseif ($ligneAchat -match 'ajoutée au stock') { $script:AchatCarton = 'aucun achat rattaché : ajoutez sa facture dans l''admin' }
            elseif ($ligneAchat) { $script:AchatCarton = 'déjà notée dans le stock' }
            if ($sortie -match '>>> .*?(T-\d{1,5})') {
                $script:RefCarton = $Matches[1]
                Adb shell am start -n "$Package/.MainActivity" --es ref $Matches[1] | Out-Null
            }
        }
    } catch {
        return $_.Exception.Message
    }
}

# Garde-fou : ne jamais installer le mode kiosque sur un téléphone branché par erreur.
if (-not $Oui -and -not $memeTablette) {
    $answer = Demander 'confirmer' "Installer Papote sur $model (Android $android) ?" @(
        @{ v = 'O'; x = 'Oui, installer' }, @{ v = 'N'; x = 'Non, annuler' }
    ) "Installer Papote sur cet appareil ? (O/N)"
    if ($answer -notmatch '^[oOyY]') { Fail 'Installation annulée.' }
}
# Une seule installation à la fois : fenêtre fermée puis rouverte, l'ancienne finit toute seule.
if ($script:Fenetre) {
    $script:Verrou = New-Object Threading.Mutex $false, 'PapoteInstallerTablette'
    $libre = try { $script:Verrou.WaitOne(0) } catch [Threading.AbandonedMutexException] { $true }
    if (-not $libre) { Fail 'Une installation est encore en cours sur ce PC. Attendez 5 minutes, puis réessayez.' }
}
# Déjà connue du stock et pas prête à être refaite (chez un client, revenue sans remise à zéro…) : dit AVANT de toucher
# à la tablette. Stock injoignable ici : on continue, la fin le redira.
if ($stockRelie) {
    $etatStock = try { (& node $outil --serie $serie --etat @preuve 2>$null | Where-Object { $_ -match "^BLOQUE`t" } | Select-Object -First 1) } catch { $null }
    if ($etatStock) {
        $raisonStock = ("$etatStock" -split "`t")[1]
        Say "`n$raisonStock" 'Yellow'
        if (-not $Oui) {
            $answer = Demander 'stock-etat' $raisonStock @(
                @{ v = 'N'; x = 'Arrêter' }, @{ v = 'O'; x = 'Continuer sans changer le stock' }
            ) 'Continuer quand même, sans changer le stock ? (O/N)'
            if ($answer -notmatch '^[oOyY]') { Fail $raisonStock }
        }
    }
}
Signaler-Tablette $serie $modele
Signaler-Etape 3

# 2. Code tablette
# Sans code (cas normal) : la tablette attend sur « On prépare votre tablette… ». Elle entre dans la famille de sa
# commande pendant « Préparer l'envoi », avec « Relier à la famille » (24/12). Rien à scanner, rien à taper.
# La fenêtre ne le demande pas : elle a son lien « J'ai un code de remplacement » (-Code).
if (-not $Code -and -not $Oui -and -not $script:Fenetre) {
    Say "`nCode tablette : appuyez sur Entrée sans rien taper (cas normal, vous la relierez à sa famille dans « Préparer l'envoi »)."
    $Code = Read-Host 'Code tablette'
}
$Code = ($Code.ToUpper() -replace '[^A-Z0-9]', '')
if ($Code -and $Code.Length -ne 8) { Fail "Le code tablette doit contenir 8 caractères (reçu : « $Code »)." }

# 3. Installation de la dernière version publiée (-g : caméra et micro accordés d'office pour les appels).
#    Les fichiers APK du dossier peuvent dater : la version en ligne du canal est téléchargée et
#    vérifiée (empreinte). Sans internet, l'APK du dossier sert, avec un avertissement.
$feedName = if ($Canal -eq 'test') { 'version-test.json' } else { 'version.json' }
$feed = $null
try { $feed = Invoke-RestMethod -Uri "https://papote-maj.web.app/$feedName" -Headers @{ 'Cache-Control' = 'no-cache' } -TimeoutSec 20 } catch {}
$attendu = 0
function Installed-VersionCode {
    $m = [regex]::Match((Adb shell dumpsys package $Package), 'versionCode=(\d+)')
    if ($m.Success) { return [int]$m.Groups[1].Value } else { return 0 }
}
$avant = Installed-VersionCode
# Dit tout de suite, pas après le contrôle et le redémarrage (28/12) : aucune version assez récente n'est encore publiée
# pour les clients, la tablette serait refusée à la fin (voir 10 ter).
if ($Canal -ne 'test' -and $feed -and [int]$feed.versionCode -and [Math]::Max([int]$feed.versionCode, $avant) -lt $VersionMinClient) {
    Fail "Pas encore possible pour un client : la version publiée pour toutes les tablettes ($($feed.versionName)) est trop ancienne. Pour un essai, cochez « Tablette d'essai »."
}
if ($feed -and [int]$feed.versionCode -and $avant -ge [int]$feed.versionCode) {
    # Déjà sur la tablette : rien à télécharger (28/12, 12 Mo pour rien à chaque reprise).
    $attendu = [int]$feed.versionCode
} elseif ($feed -and $feed.url -and $feed.sha256) {
    $telecharge = Join-Path $env:TEMP "Papote-$($feed.versionCode).apk"
    try {
        if (-not (Test-Path $telecharge) -or (Get-FileHash $telecharge -Algorithm SHA256).Hash.ToLower() -ne $feed.sha256) {
            Say "Téléchargement de la dernière version ($($feed.versionName))…"
            Invoke-WebRequest -UseBasicParsing $feed.url -OutFile $telecharge -TimeoutSec 300
        }
        if ((Get-FileHash $telecharge -Algorithm SHA256).Hash.ToLower() -ne $feed.sha256) { throw 'empreinte différente' }
        $Apk = $telecharge
        $attendu = [int]$feed.versionCode
    } catch {
        Say "Dernière version pas téléchargée ($($_.Exception.Message)) : APK du dossier utilisé." 'Yellow'
    }
} else {
    Say 'Pas d''internet : APK du dossier utilisé, peut-être pas le plus récent.' 'Yellow'
}
if ($Canal -eq 'test' -and -not $attendu) { $Apk = Join-Path $PSScriptRoot 'Papote-test.apk' }

if ($attendu -and $avant -ge $attendu) {
    # Déjà à jour (ou plus récente) : Android refuserait de revenir en arrière, et rien n'est effacé.
    Say "App déjà installée en version à jour ($avant)." 'Green'
} else {
    Say "`nInstallation de l'app…"
    $res = Adb install -r -g $Apk
    if ($res -notmatch 'Success') { Fail "L'installation a échoué :`n$res" }
    if ($attendu -and (Installed-VersionCode) -ne $attendu) { Fail "Version installée inattendue ($(Installed-VersionCode) au lieu de $attendu)." }
    Say "App installée$(if ($attendu) { " (version $($feed.versionName))" })." 'Green'
}

# 3 bis. Mini-appli « Papote Charge » : elle seule a le droit de réécrire la limite de charge Blackview, ce qui
#         relance la charge sans redémarrer la tablette (prouvé sur T-003 le 22/11). Seul le PC peut l'installer :
#         -g évite l'écran « vérifiez les autorisations » que le mode kiosque bloquerait, et
#         --bypass-low-target-sdk-block est exigé par Android 14 et plus pour une appli déclarée « ancienne ».
$ChargeApk = Join-Path $PSScriptRoot 'Papote-charge.apk'
$chargeInstallee = $false
# Déjà ouverte une fois sur cette tablette (notLaunched=false) : son message Android est passé, ni pose ni attente (28/12).
if ((Adb shell dumpsys package com.papote.charge) -match 'User 0:[^\n]*notLaunched=false') {
    Say 'Mini-appli de charge déjà installée.' 'Green'
} elseif (Test-Path $ChargeApk) {
    $res = Adb install -r -g --bypass-low-target-sdk-block $ChargeApk
    if ($res -notmatch 'Success') { $res = Adb install -r -g $ChargeApk }
    if ($res -match 'Success') {
        $chargeInstallee = $true
        Say 'Mini-appli de charge installée.' 'Green'
    } else {
        Say "Mini-appli de charge pas installée ($res) : la charge sera relancée par un redémarrage automatique." 'Yellow'
    }
} else {
    Say 'Papote-charge.apk absent du dossier : la charge sera relancée par un redémarrage automatique.' 'Yellow'
}

# 4. Réglages : date et heure automatiques (indispensable pour les connexions sécurisées),
#    écran allumé tant que la tablette est branchée
Adb shell settings put global auto_time 1 | Out-Null
Adb shell settings put global auto_time_zone 1 | Out-Null
Adb shell settings put global stay_on_while_plugged_in 7 | Out-Null
# Barre de navigation du bas masquée pour de bon (réglage des tablettes UNISOC, sans effet ailleurs)
Adb shell settings put system show_navigationbar 0 | Out-Null
# Données : seul Papote utilise internet (Économiseur de données, applis inutiles désactivées).
# Limite de charge à 70 % sur les tablettes Blackview (Tanguy, 23/11 : durée de vie de la batterie ; 70 est le
# minimum du réglage). Sans effet ailleurs : le réglage n'existe pas. Papote relance la charge à 60 % (Charge.java).
# Une Blackview qui sort de remise à l'état usine n'a pas encore la clé (« null », 05/12, Tab 60 Pro Android 15) :
# sur une Blackview, le mode « personnalisé » (2) et le maximum 70 sont donc toujours écrits, puis relus.
$marque = "$(Adb shell getprop ro.product.brand) $(Adb shell getprop ro.product.manufacturer)"
$limiteCharge = "$(Adb shell settings get system bv_custom_charging_max)".Trim()
if ($marque -match 'blackview' -or $limiteCharge -match '^\d+$') {
    Adb shell settings put system bv_charging_protection_mode 2 | Out-Null
    Adb shell settings put system bv_custom_charging_max 70 | Out-Null
    $modeLu = "$(Adb shell settings get system bv_charging_protection_mode)".Trim()
    $maxLu = "$(Adb shell settings get system bv_custom_charging_max)".Trim()
    if ($modeLu -eq '2' -and $maxLu -eq '70') {
        Say 'Limite de charge de la batterie : 70 %.' 'Green'
    } else {
        Say "Limite de charge pas confirmée (relu : mode $modeLu, maximum $maxLu) : à régler à la main (Paramètres > Batterie)." 'Yellow'
    }
    # Nettoyage automatique de la mémoire de Blackview coupé (Tanguy, 12/12, T-003 à 7 h 40 : fenêtre « Nettoyer
    # automatiquement la mémoire… liste blanche » par-dessus l'accueil de Papote au réveil de l'écran). Le gestionnaire
    # système de Blackview (com.blackview.systemmanager, autoclean) vide les applis à l'extinction de l'écran quand
    # bv_task_clean_auto vaut 1, et demande alors s'il doit épargner l'appli. Sans effet ailleurs.
    Adb shell settings put system bv_task_clean_auto 0 | Out-Null
    $nettoyageLu = "$(Adb shell settings get system bv_task_clean_auto)".Trim()
    if ($nettoyageLu -eq '0') {
        Say 'Nettoyage automatique de la mémoire (Blackview) : coupé.' 'Green'
    } else {
        Say "Nettoyage automatique de la mémoire pas coupé (relu : $nettoyageLu) : une fenêtre Blackview peut s'afficher sur Papote." 'Yellow'
    }
}
# Moteur des pages (WebView) : posé depuis la copie de ce PC, sans question ni compte Google (28/12).
& (Join-Path $PSScriptRoot 'maj-moteur-pages.ps1')
& (Join-Path $PSScriptRoot 'economie-donnees.ps1')
# Tablette en français, clavier AZERTY : Papote change la langue au démarrage grâce à ces droits
Adb shell pm grant $Package android.permission.CHANGE_CONFIGURATION | Out-Null
Adb shell appops set $Package WRITE_SETTINGS allow | Out-Null

# 5. Mode kiosque (propriétaire de l'appareil) : la tablette reste sur Papote
#    et les mises à jour s'installent toutes seules.
# dpm list-owners : dumpsys device_policy cite le paquet ailleurs (« Device Owner Type: -1 » suivi
# d'une liste d'applis) et faisait croire au kiosque actif sur une tablette neuve.
$owner = Adb shell dpm list-owners
if ($owner -match "$([regex]::Escape($Package)).*DeviceOwner") {
    Say 'Mode kiosque déjà actif.' 'Green'
} else {
    $res = Adb shell dpm set-device-owner "$Package/.AdminReceiver"
    if ($res -match 'Success') {
        Say 'Mode kiosque activé : la tablette reste sur Papote.' 'Green'
    } else {
        Say "`nLe mode kiosque n'a pas pu être activé." 'Yellow'
        if ($res -match 'account') {
            Say ("Android l'exige sur une tablette sans compte (Google, Samsung…). " +
                 "Supprimez les comptes dans Paramètres > Comptes, ou réinitialisez la tablette " +
                 "sans ajouter de compte, puis relancez ce script.") 'Yellow'
        } else {
            Say $res 'DarkGray'
        }
        Say "En attendant, Papote devient l'écran d'accueil (sans mises à jour automatiques)." 'Yellow'
        Adb shell cmd package set-home-activity "$Package/.MainActivity" | Out-Null
    }
}

# Carte SIM : numéro ICCID noté pour la page « Forfaits SIM »
$sim = Adb shell content query --uri content://telephony/siminfo --projection icc_id:display_name
$iccids = @([regex]::Matches("$sim", 'icc_id=(\d{10,22})') | ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique)
if (-not $iccids.Count) {
    # Seconde lecture sans --projection (une colonne demandée peut faire échouer la requête sur un Android récent).
    $sim = Adb shell content query --uri content://telephony/siminfo
    $iccids = @([regex]::Matches("$sim", 'icc_id=(\d{10,22})') | ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique)
}
$simState = "$(Adb shell getprop gsm.sim.state)"
# SIM présente même si l'ICCID est illisible (05/12 : « Pas de carte SIM. » sur une Tab 60 Pro Android 15, Orange,
# internet par le réseau mobile, gsm.sim.state = « LOADED,ABSENT » : un état par emplacement, séparés par des
# virgules). Présente si un emplacement est READY ou LOADED, ou si un réseau mobile est connecté (dumpsys connectivity).
$slotsPrets = @($simState -split ',' | Where-Object { $_.Trim() -match '^(READY|LOADED)$' })
$simPresente = ($slotsPrets.Count -gt 0) -or
    [bool]((Adb shell dumpsys connectivity) -match 'ni\{(MOBILE|CELLULAR)(\[[^\]]*\])? CONNECTED')
$simBloquee = $simState -match 'PIN_REQUIRED|PUK_REQUIRED|NETWORK_LOCKED'
if ($simBloquee) {
    # Le client ne connaît pas ce code : la tablette resterait bloquée sur la demande au démarrage.
    # Depuis le 13/11, c'est la tablette qui retire le code PIN, le jour de l'envoi (admin, « Installer la carte SIM ») ;
    # les Paramètres d'Android ne s'ouvrent plus en mode kiosque (10/12).
    Say "`nATTENTION : la carte SIM demande un code PIN." 'Red'
    Say 'Retirez la carte et relancez cette installation. La carte se met le jour de l''envoi : la tablette retire alors elle-même le code PIN (admin, « Installer la carte SIM »).' 'Red'
} elseif ($simPresente -and $iccids.Count) {
    Say "Carte SIM : ICCID $($iccids -join ', ')" 'Green'
    Say 'Un code PIN sur la carte ? La tablette le retire elle-même le jour de l''envoi (admin, « Installer la carte SIM »).' 'DarkGray'
} elseif ($simPresente) {
    Say 'Carte SIM présente, numéro de carte (ICCID) illisible : à noter à la main (Paramètres > À propos > État de la SIM, ou sur la carte).' 'Yellow'
    Say 'Un code PIN sur la carte ? La tablette le retire elle-même le jour de l''envoi (admin, « Installer la carte SIM »).' 'DarkGray'
} else {
    Say 'Pas de carte SIM.' 'DarkGray'
}

# 6. Appels de la carte SIM : Papote est l'application Téléphone (écran d'appel Papote, appels de Mamie
#    par la ligne) et filtre les appels entrants (seulement les numéros de la famille) ; applis inutiles désactivées
Adb shell cmd role add-role-holder android.app.role.DIALER $Package | Out-Null
Adb shell cmd role add-role-holder android.app.role.CALL_SCREENING $Package | Out-Null
Adb shell pm grant $Package android.permission.CALL_PHONE | Out-Null
Adb shell pm grant $Package android.permission.READ_PHONE_NUMBERS | Out-Null
$useless = Get-Content (Join-Path $PSScriptRoot 'applis-inutiles.txt') | Where-Object { $_ -and $_ -notmatch '^#' }
foreach ($p in $useless) { Adb shell pm disable-user --user 0 $p.Trim() | Out-Null }
Say "Papote est l'application Téléphone (appels de la famille seulement), applis inutiles désactivées." 'Green'

# 7. Lancement relié à la famille
$pinArgs = @()
if ($Numeros) { $pinArgs += @('--es', 'numeros', ($Numeros -replace '[^0-9+,]', '')) }
# Le canal est TOUJOURS écrit sur la tablette, et dit à la fin (08/12 : T-003, réinstallée sans « -Canal test », était
# passée sur le canal normal sans que rien ne le dise, et n'a pas reçu la version publiée pour les tablettes de test).
$canalChoisi = if ($Canal -eq 'test') { 'test' } else { 'stable' }
$pinArgs += @('--es', 'canal', $canalChoisi)
if ($Ville) { $pinArgs += @('--es', 'ville', "`"$($Ville.Trim())`"") }
if ($Code) {
    Adb shell am start -n "$Package/.MainActivity" --es code $Code @pinArgs --ez lock true | Out-Null
} else {
    Adb shell am start -n "$Package/.MainActivity" @pinArgs --ez lock true | Out-Null
    Say "`nLa tablette affiche « On prépare votre tablette… » : reliez-la à sa famille dans « Préparer l'envoi », le jour où vous préparez le colis." 'Cyan'
}

# 7 bis. À sa première ouverture, la mini-appli de charge fait afficher par Android, une seule fois, « Cette appli a
#        été conçue pour une ancienne version d'Android » avec un bouton OK. Papote provoque cette ouverture dans la
#        minute qui suit son lancement : on valide le message ici, pour que le client ne le voie jamais.
if ($chargeInstallee) {
    Say "`nMini-appli de charge : attente du message Android à valider (1 minute au plus)…" 'DarkGray'
    $vu = $false
    $finAttente = (Get-Date).AddSeconds(75)
    while ((Get-Date) -lt $finAttente) {
        Start-Sleep -Seconds 3
        if ("$(Adb shell dumpsys window)" -match 'mCurrentFocus=.*DeprecatedTargetSdkVersionDialog') { $vu = $true; break }
    }
    if ($vu) {
        # Touche Tabulation puis Entrée : le bouton OK est le seul de la fenêtre.
        Adb shell input keyevent 61 | Out-Null
        Adb shell input keyevent 66 | Out-Null
        Start-Sleep -Seconds 2
        $essais = 0
        while ("$(Adb shell dumpsys window)" -match 'mCurrentFocus=.*DeprecatedTargetSdkVersionDialog') {
            if ($Oui -or $essais -ge 20) { break }
            Say 'Touchez « OK » sur le message affiché par la tablette (« conçue pour une ancienne version d''Android »).' 'Yellow'
            Start-Sleep -Seconds 6
            $essais++
        }
        if ("$(Adb shell dumpsys window)" -match 'mCurrentFocus=.*DeprecatedTargetSdkVersionDialog') {
            $messageChargeReste = $true
            Say 'Le message Android est encore affiché : touchez « OK » sur la tablette avant de l''envoyer.' 'Red'
        } else {
            Say 'Message Android validé : le client ne le verra pas.' 'Green'
        }
    } else {
        Say 'Aucun message Android à valider.' 'DarkGray'
    }
}

# 8. Clé App Check de la tablette (preuve pour Firebase que c'est une vraie tablette Papote).
#    Créée par outils\admin\cle-tablette.js, envoyée à la tablette, jamais écrite dans un fichier ni affichée.
#    Sans l'outil ou sans la clé d'administration, la tablette marche quand même (rien n'est encore exigé).
$outilCle = Join-Path $PSScriptRoot '..\outils\admin\cle-tablette.js'
if (Test-Path $outilCle) {
    $serieCle = (Adb shell getprop ro.serialno).Trim()
    # Les messages de l'outil passent par stderr : avec 'Stop', PowerShell 5 les prendrait pour une erreur.
    $oldPref = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $ligne = (& node $outilCle --serie $serieCle 2>$null | Where-Object { $_ -match '^CLE=' } | Select-Object -First 1)
        if ($ligne -and $ligne -match '^CLE=([A-Za-z0-9_-]{20,100})$') {
            # Commande passée par l'entrée standard : certaines tablettes notent dans leur journal
            # système les commandes « adb shell … » reçues en arguments (la clé y apparaîtrait).
            "am start -n $Package/.MainActivity --es appCheckKey $($Matches[1])`nexit`n" | & $script:AdbExe shell 2>$null | Out-Null
            $Matches = $null
            Say 'Clé App Check posée sur la tablette.' 'Green'
        } else {
            Say 'Clé App Check : pas pu la créer (la tablette marche quand même).' 'Yellow'
        }
    } catch {
        Say "Clé App Check : pas pu la créer ($($_.Exception.Message))." 'Yellow'
    } finally {
        $ErrorActionPreference = $oldPref
    }
}

# 9. Contrôle atelier du matériel (controle-atelier.ps1) : questions O/N ; avec -Oui, la version
#    rapide sans question (photo, voix, vidéo, son et micro, caméra, internet : ~40 s).
#    Raté : on peut le refaire tout de suite, sans recommencer l'installation.
$controleRates = @()
Signaler-Etape 4
if ($SansControle) {
    Say "`nContrôle atelier non fait : à faire avant l'envoi (controle-atelier.ps1)." 'Yellow'
} else {
    try { while ($true) {
        $global:PapoteControleRates = @()
        if ($Oui) { & (Join-Path $PSScriptRoot 'controle-atelier.ps1') -Rapide } else { & (Join-Path $PSScriptRoot 'controle-atelier.ps1') -Reprendre }
        if ($LASTEXITCODE -eq 0) { $controleRates = @(); break }
        $controleRates = @($global:PapoteControleRates)
        if (-not $controleRates.Count) { $controleRates = @('arrêté avant la fin') }
        if ($Oui) { break }
        $answer = Demander 'controle-refaire' "Contrôle raté : $($controleRates -join ', '). Le refaire ?" @(
            @{ v = 'O'; x = 'Refaire le contrôle' }, @{ v = 'N'; x = 'Continuer' }
        ) "Contrôle raté : $($controleRates -join ', '). Le refaire ? (O/N)"
        if ($answer -notmatch '^[oOyY]') { break }
    } } catch {
        # Fenêtre fermée en plein contrôle : la tablette ne reste pas sur « Contrôle du son » (28/12), elle revient à Papote.
        Adb shell am start -n "$Package/.ControleActivity" --es etape fin | Out-Null
        throw
    }
}

# 10. Contrôle final, comme chez le client : la tablette redémarre et doit revenir seule sur Papote,
#     verrouillée, en moins d'une minute. Sinon elle ne part pas (la Blackview Tab 60 Pro restait
#     1 à 2 min sur son bureau, et le kiosque passait pour actif alors qu'il ne l'était pas).
Signaler-Etape 5
Say "`nContrôle final : redémarrage de la tablette. Ne débranchez pas le câble avant la fin."
$problemes = @()
if (-not (KiosqueActif)) { $problemes += 'mode kiosque absent' }
# Réglages relus (10/12) : un câble qui a lâché en route, ou Android qui a dit non, ne passe plus pour « Terminé ».
if ("$(Adb shell settings get global auto_time)".Trim() -ne '1') { $problemes += 'heure automatique pas réglée' }
if ($sdk -ge 29 -and (Adb shell cmd role get-role-holders android.app.role.DIALER) -notmatch [regex]::Escape($Package)) {
    $problemes += 'Papote n''est pas l''application Téléphone'
}
if ($simBloquee) { $problemes += 'la carte SIM demande un code PIN : retirez-la (voir plus haut)' }
# Câble qui a lâché pendant l'économie de données : elle est refaite une fois, puis relue.
if ((Adb shell cmd netpolicy get restrict-background) -notmatch 'enabled') { & (Join-Path $PSScriptRoot 'economie-donnees.ps1') }
if ((Adb shell cmd netpolicy get restrict-background) -notmatch 'enabled') { $problemes += 'économie de données pas réglée' }
$moteur = [regex]::Match((Adb shell dumpsys package com.google.android.webview), 'versionName=(\d+)').Groups[1].Value
if ($moteur -and [int]$moteur -lt 150) {
    Say "Moteur des pages en version $moteur, pas mis à jour : la tablette marche, mais il vaut mieux le mettre à jour avant l'envoi." 'Yellow'
}
Adb reboot | Out-Null
Start-Sleep -Seconds 5
Adb wait-for-device | Out-Null
$debut = Get-Date
$limite = $debut.AddMinutes(4)
$ok = $false
while ((Get-Date) -lt $limite) {
    Start-Sleep -Seconds 2
    if ((Adb shell getprop sys.boot_completed) -ne '1') { $debut = Get-Date; continue }
    $etat = Adb shell dumpsys activity activities
    if ($etat -match "topResumedActivity=\S+ \S+ $([regex]::Escape($Package))/" -and $etat -match 'mLockTaskModeState=LOCKED') { $ok = $true; break }
    if (((Get-Date) - $debut).TotalSeconds -gt 60) { break }
}
if (-not $ok) { $problemes += 'Papote ne revient pas seule et verrouillée après un redémarrage' }
# 10 bis. Réglages relus APRÈS le redémarrage (3e passe, 10/12) : chez le client, la tablette redémarre (coupure de
#         courant, mise à jour, carte SIM). Avant, ils n'étaient relus qu'avant le redémarrage : un réglage qui ne
#         tient pas ne se serait vu que chez Mamie.
if ($ok) {
    $perdus = @()
    if ("$(Adb shell settings get global auto_time)".Trim() -ne '1') { $perdus += 'heure automatique' }
    if ("$(Adb shell settings get global stay_on_while_plugged_in)".Trim() -ne '7') { $perdus += 'écran allumé sur le chargeur' }
    if ($sdk -ge 29 -and (Adb shell cmd role get-role-holders android.app.role.DIALER) -notmatch [regex]::Escape($Package)) { $perdus += 'Papote application Téléphone' }
    if ((Adb shell cmd netpolicy get restrict-background) -notmatch 'enabled') { $perdus += 'économie de données' }
    if ($maxLu -eq '70' -and "$(Adb shell settings get system bv_custom_charging_max)".Trim() -ne '70') { $perdus += 'limite de charge à 70 %' }
    if ($nettoyageLu -eq '0' -and "$(Adb shell settings get system bv_task_clean_auto)".Trim() -ne '0') { $perdus += 'nettoyage automatique Blackview coupé' }
    if ($perdus.Count) { $problemes += "réglages perdus au redémarrage : $($perdus -join ', ')" }
}
# 10 ter. Version de Papote (3e passe, 10/12) : sans internet, ou si la dernière version n'est publiée que pour les
#         tablettes de test, le script installait l'APK du dossier (2.99.133) ou une version ancienne, en vert.
#         Une tablette de client doit avoir au moins la 255 : elle connaît le statut « chez Papote » (24/12). Plus
#         ancienne, reliée à sa famille pendant la préparation, elle afficherait les photos et sonnerait ici, et la
#         famille lirait « Mamie a vu ». Même numéro que VERSION_CHEZ_PAPOTE (functions/famille-preparee.js).
#         ($VersionMinClient, en haut du script.)
$vcFinale = Installed-VersionCode
if ($canalChoisi -ne 'test' -and $vcFinale -lt $VersionMinClient) {
    $problemes += "Papote en version $vcFinale, trop ancienne pour un client (il faut $VersionMinClient ou plus) : publiez d'abord la dernière version pour toutes les tablettes (publier-mise-a-jour.ps1 puis promouvoir-mise-a-jour.ps1), puis relancez avec internet"
}
if ($controleRates.Count) { $problemes += "contrôle atelier raté : $($controleRates -join ', ')" }
if ($messageChargeReste -and "$(Adb shell dumpsys window)" -match 'mCurrentFocus=.*DeprecatedTargetSdkVersionDialog') { $problemes += 'message Android « ancienne version » encore affiché (touchez OK)' }
if ($problemes.Count) {
    Say "`n!!! NE PAS ENVOYER CETTE TABLETTE : $($problemes -join ' ; ')." 'Red'
    Say 'Relancez installer-tablette.bat (ce qui est fait est gardé). Si ça revient : diagnostic.bat, et prévenez Claude.' 'Red'
    # Déjà « Préparée » par une installation d'avant : elle ne doit plus être proposée à l'envoi.
    if ($stockRelie) {
        $sortie = try { (& node $outil --serie $serie --echec 2>&1 | ForEach-Object { "$_" }) -join ' ' } catch { $global:LASTEXITCODE = 1; $_.Exception.Message }
        if ($LASTEXITCODE) { $problemes += "le stock n'a pas pu être corrigé : ne la choisissez pas dans « Préparer l'envoi » ($sortie)" }
        elseif ($sortie) { Say $sortie 'Yellow' }
    }
    Signaler-Fin $false $problemes
    Attendre-Fermeture
    exit 1
}
Say ("Redémarrage contrôlé : Papote revient seule, verrouillée, en {0:N0} s." -f ((Get-Date) - $debut).TotalSeconds) 'Green'

# 11. Stock : tout est bon, la tablette est notée « Préparée » (n° de série), avec son numéro à écrire sur le carton.
$avertissements = @()
if ($refus.Count) {
    Say "`nTablette d'essai : elle n'est pas notée dans le stock." 'DarkGray'
} elseif ($stockRelie) {
    while ($true) {
        $souci = "$(Noter-Stock)".Trim()
        if (-not $souci) { break }
        if ($souci -match '^INCHANGE (.+)') { Say $Matches[1] 'Yellow'; $avertissements += $Matches[1]; break }
        Say "`nStock : la tablette n'a pas pu être notée ($souci)" 'Yellow'
        $answer = if ($Oui) { 'N' } else {
            Demander 'stock' "La tablette est bonne, mais le stock n'a pas répondu. Internet marche sur ce PC ?" @(
                @{ v = 'O'; x = 'Réessayer' }, @{ v = 'N'; x = 'Finir sans la noter' }
            ) 'Réessayer de la noter dans le stock ? (O/N)'
        }
        if ($answer -match '^[oOyY]') { continue }
        $avertissements += "La tablette est bonne, mais elle n'est pas notée dans le stock : refaites l'installation avec internet. ($souci)"
        break
    }
}

Remove-Item (Join-Path $env:TEMP "controle-reussis-$serie.txt") -ErrorAction SilentlyContinue
# 12. Réussie : la tablette le dit, puis s'éteint pour de bon (Tanguy, 28/12 : elle tournait sur « On prépare votre
#     tablette… » et vidait sa batterie). Elle garde le Wi-Fi : rallumée pour préparer le colis, elle retrouve sa famille.
#     Extinction impossible : rien de grave, la fin dit comment l'éteindre à la main.
$eteinte = $false
if (-not $avertissements.Count) {
    Adb shell am start -n "$Package/.ControleActivity" --es etape bilan --ez finie true | Out-Null
    Start-Sleep -Seconds 5
    $script:Surveiller = $false # elle va disparaître du câble : c'est voulu
    Adb shell reboot -p | Out-Null
    for ($i = 0; $i -lt 20 -and -not $eteinte; $i++) {
        Start-Sleep -Seconds 2
        $eteinte = (Adb devices) -notmatch "(?m)^$([regex]::Escape($env:ANDROID_SERIAL))\s+device"
    }
}
Say "`n=== Terminé ! $(if ($eteinte) { 'La tablette est éteinte.' } else { 'La tablette affiche Papote.' }) ===" 'Cyan'
if ($canalChoisi -eq 'test') {
    Say 'Canal des versions : TEST. Elle reçoit les versions publiées avec « publier-mise-a-jour.ps1 -Test ». Ne pas l''envoyer à un client ainsi.' 'Yellow'
} else {
    Say 'Canal des versions : normal, comme chez les clients. Elle ne reçoit PAS les versions de test (pour cela : relancer avec -Canal test).'
}
if ($eteinte) { Say 'Vous pouvez débrancher le câble USB et la ranger. Pour la rallumer : appui long sur le bouton marche/arrêt.' } else {
    Say 'Vous pouvez débrancher le câble USB (laissez la tablette sur son chargeur).'
    # Une tablette en kiosque ne s'éteint pas au bouton marche/arrêt : il faut le geste de Papote (06/12).
    Say 'Pour l''éteindre et la ranger : appuyez 5 secondes sur le logo Papote (en haut à gauche), « Éteindre pour le colis », puis suivez ce qu''elle dit. Elle oublie alors le Wi-Fi : il faudra le remettre pour préparer le colis (ou elle passe par sa carte SIM).'
}
# Une tablette de test, ou d'essai hors critères, ne part jamais chez un client : la fenêtre le dit : « Prête pour tes essais ».
# Réussie quand même (28/12 : « Ne pas envoyer » et « Réessayer » se lisaient comme un échec).
$pourEssai = $canalChoisi -eq 'test' -or $refus.Count -gt 0
if ($avertissements.Count) { Signaler-Fin $false $avertissements $script:RefCarton $script:AchatCarton $true $pourEssai } else { Signaler-Fin $true @() $script:RefCarton $script:AchatCarton $true $pourEssai $eteinte }
Attendre-Fermeture
