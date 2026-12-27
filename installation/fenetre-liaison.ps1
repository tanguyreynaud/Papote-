# Liaison avec la fenêtre « Installer une tablette » (23/12, installer-fenetre.ps1).
# Chargé par installer-tablette.ps1, controle-atelier.ps1, maj-moteur-pages.ps1 et economie-donnees.ps1, juste après
# leur fonction Say. Sans la fenêtre (PAPOTE_FENETRE absent) rien ne change : les scripts écrivent et posent leurs
# questions dans PowerShell comme avant.
# Avec la fenêtre (PAPOTE_FENETRE=1) : chaque message, étape, question et le résultat final partent en une ligne
# « @@PAPOTE {json} » sur la sortie standard ; la fenêtre répond à chaque question par une ligne sur l'entrée standard.
#   {"t":"ligne","x":"texte","c":"Green"}            message (couleur d'origine : Green, Yellow, Red, Cyan, Gray…)
#   {"t":"etape","n":3}                              étape de la colonne de gauche (2 brancher … 5 redémarrage)
#   {"t":"question","id":"…","x":"…","choix":[{"v":"O","x":"Oui"},…]}   réponse attendue : la valeur v choisie
#   {"t":"fin","ok":true,"ref":"T-004","achat":"Tab 60 Pro · Cdiscount · …"}  ou  {"t":"fin","ok":false,"raisons":["…"]}
# Aucune clé ni aucun secret ne passe par ces lignes (la clé App Check va directement à la tablette par adb).
# Plus tard, pour des lots de 20-30 tablettes, le PC pourra toucher l'écran à la place de la personne : il suffira de
# répondre aux mêmes questions (même protocole) sans rien changer aux scripts.
$script:Fenetre = $env:PAPOTE_FENETRE -eq '1'
if ($script:Fenetre) {
    # Sans BOM : Windows PowerShell 5.1 en écrirait un au début de la sortie.
    [Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
    [Console]::InputEncoding = New-Object Text.UTF8Encoding $false
}

function Envoyer-Fenetre([hashtable]$message) {
    [Console]::Out.WriteLine('@@PAPOTE ' + ($message | ConvertTo-Json -Compress -Depth 4))
    [Console]::Out.Flush()
}

if ($script:Fenetre) {
    function Say($text, $color = 'Gray') {
        $t = "$text".Trim()
        if ($t) { Envoyer-Fenetre @{ t = 'ligne'; x = $t; c = "$color" } }
    }
}

function Signaler-Etape([int]$n) { if ($script:Fenetre) { Envoyer-Fenetre @{ t = 'etape'; n = $n } } }

function Signaler-Fin([bool]$ok, [string[]]$raisons = @(), [string]$ref = '', [string]$achat = '') {
    if (-not $script:Fenetre) { return }
    $m = @{ t = 'fin'; ok = $ok }
    if ($ref) { $m.ref = $ref }
    if ($achat) { $m.achat = $achat }
    if ($raisons.Count) { $m.raisons = @($raisons) }
    Envoyer-Fenetre $m
}

# Une question. $choix : liste de @{ v = valeur renvoyée ; x = texte du bouton }.
# Sans la fenêtre : Read-Host $invite (texte tapé tel quel, comme avant).
function Demander([string]$id, [string]$question, [object[]]$choix, [string]$invite) {
    if (-not $script:Fenetre) {
        if ($PSBoundParameters.ContainsKey('invite')) { return Read-Host $invite }
        return Read-Host
    }
    Envoyer-Fenetre @{ t = 'question'; id = $id; x = $question; choix = @($choix) }
    $r = [Console]::In.ReadLine()
    if ($null -eq $r) { throw 'la fenêtre a été fermée' }
    return $r.Trim()
}
