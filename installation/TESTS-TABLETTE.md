# Tests de la tablette avant envoi

Une tablette ne part chez un client que si **tout** est coché. 🤖 = vérifié par
`installer-tablette.ps1` (il s'arrête en rouge sinon) ; 👤 = à faire à la main.
Les autres listes (commandes, stock, app famille) viendront à côté de celle-ci.

## A. Matériel, sur chaque tablette (le fabricant peut en avoir raté une)

- 🤖 Android 13 ou plus en vrai, puce 4G récente (T606 ou mieux)
- 🤖 Redémarrage : Papote revient seule, verrouillée (couvre aussi la batterie vide)
- 👤 Appui long sur marche/arrêt : aucun menu, pas de barre du haut, pas de bureau du fabricant
- 👤 Gestes et boutons de navigation sans effet (accueil, récents, retour)
- 👤 Haut-parleur : voix du guide (🔊), sonnerie, radio, vidéo audibles à 2 m
- 👤 Prise jack : brancher un casque ou une enceinte, le son y passe ; débrancher, le haut-parleur reprend
- 👤 Micro : rien (mousse, coque, support) ne le couvre ; pendant l'appel test, le son coupe si on bouche son trou
- 👤 Appel vidéo de 5 min : pas d'écho chez le proche, Mamie entend bien
- 👤 Caméra : Mamie cadrée assise à 50 cm, réponse automatique quand elle est vue
- 👤 Écran tactile : toucher les quatre coins et le centre, tout répond
- 👤 Nouveau modèle seulement : noter ses particularités dans la mémoire du projet

## B. Chaque tablette, à l'installation (script)

- 🤖 Tablette autorisée en USB, une seule branchée
- 👤🤖 Tout en Wi-Fi, la carte SIM seulement à la fin (07/12 : une remise à zéro ou une installation sur la SIM mange ~80 Mo du forfait) ; le script ouvre l'écran Wi-Fi si besoin
- 🤖 Moteur des pages (Android System WebView) posé SANS compte Google par `maj-moteur-pages.ps1` depuis la copie de la tablette d'atelier (`moteur-pages-atelier.ps1`, à refaire tous les 2-3 mois sur une tablette d'atelier SANS carte SIM ; moteur ET sa bibliothèque) ; sans copie, l'installation continue sans rien demander
- 👤🤖 Seulement s'il n'y a pas de copie : mis à jour en Wi-Fi par le Play Store, carte SIM RETIRÉE (le script refuse sinon), se connecter avec un compte Google, « Mettre à jour », puis retirer le compte (le script vérifie qu'il n'en reste aucun) et remettre la SIM
- 👤 Après chaque installation : sur myaccount.google.com/phone du compte utilisé, aucun numéro de tablette (sinon le supprimer : un appel vidéo vers la tablette ferait sonner ce compte, 17/12)
- 🤖 Dernière version publiée téléchargée, empreinte vérifiée, version installée contrôlée
- 🤖 Mode kiosque (propriétaire de l'appareil) réellement actif
- 🤖 Redémarrage : Papote revient seule et verrouillée en moins d'une minute
- 🤖 Carte SIM sans code PIN (sinon avertissement rouge)
- 👤 (Info) Numéro de la nouvelle carte SIM cherché dans WhatsApp sur votre téléphone : un profil = ancien titulaire encore sur WhatsApp. Pas besoin de changer de carte (appels et SMS arrivent bien à la tablette) (17/12)
- 🤖 Tablette notée au stock, numéro T-xxx affiché
- 👤 Écrire le numéro T-xxx sur le carton

## C. Chaque tablette, parcours client (avant mise en carton)

- 👤 Écran « Bienvenue » affiché, étape 1 sur 3
- 👤 Choisir un Wi-Fi, mot de passe faux puis bon
- 👤 Code et QR affichés ; scanner avec l'app famille : la tablette se relie
- 👤 Envoyer une photo, une vidéo, un message écrit depuis l'app famille : reçus, « vue » remontée
- 👤 « Écouter » lit le message à voix haute
- 👤 Appeler la tablette depuis l'app famille, puis appeler depuis la tablette
- 👤 SOS (si activé) : toute la famille sonne, « Annuler » marche
- 👤 SOS avec la carte SIM : le SMS d'alerte arrive, et la ligne « SMS de SOS : parti à 1 sur 1 » est dans le journal de la tablette (18/12)
- 👤 Répondeur coupé : appeler le numéro de la tablette depuis un téléphone qui N'EST PAS de la famille (numéro masqué ou inconnu). Attendu : occupé ou coupé, jamais la messagerie de l'opérateur. Messagerie entendue : refaire « Installer la carte SIM » (18/12)
- 👤 Bluetooth et accès aux fichiers depuis un PC bloqués : dans les Paramètres, le Bluetooth est grisé ; branchée à un PC, aucun dossier de la tablette n'apparaît (le câble charge et adb marche toujours) (18/12)
- 👤 Couper le wifi 2 min : carte « Pas d'internet », puis retour seul
- 👤 Débrancher le chargeur : la famille est prévenue
- 👤 Remettre sur « Bienvenue » (`--ez bienvenue true`) avant la mise en carton
- 👤 Batterie : `adb shell settings get system bv_custom_charging_max` répond 70 ; branchée, elle s'arrête de charger à 70 % (normal)
- 👤 Mini-appli « Papote Charge » installée (`adb shell pm list packages com.papote.charge`), message Android « ancienne version » validé une fois par OK, écran propre
- 👤 Si possible, laisser descendre à 60 % branchée : la charge repart seule (ligne « CHARGE : » dans le journal de la tablette)
- 👤 Chargée autour de 70 % (limite voulue), câble et chargeur dans le carton

## D. Chaque nouvelle version, sur les tablettes de test avant tout le monde

- 👤 Publier avec `publier-mise-a-jour.ps1 -Test`, vérifier que T-002 et T-003 se mettent à jour seules
- 👤 Refaire A et C sur une tablette de test
- 👤 Seulement ensuite : `promouvoir-mise-a-jour.ps1`

## E. Appels avec l'app du téléphone (chaque nouvelle version de l'app famille ou de l'app Android)

Sur un téléphone Android avec l'app Papote installée, connecté à la famille de la tablette de test.

- 👤 Écran du téléphone éteint, la tablette appelle : le téléphone s'allume tout seul sur « Mamie vous appelle » (Répondre / Refuser)
- 👤 La tablette raccroche sans réponse : notification « Appel manqué de Mamie, touchez pour la rappeler »
- 👤 Téléphone allumé, la tablette appelle : bandeau avec Répondre / Refuser
- 👤 Répondre : appel audio, la tablette affiche « En ligne avec … » ; bouton « Vidéo » : image dans les deux sens
- 👤 Première fois sur un téléphone neuf : Chrome demande la caméra et le micro, et l'appel continue après « Autoriser »
- 👤 Image de la tablette sur le téléphone couché ou debout : entière, jamais déformée ; fond flouté à la place des bandes noires (ou plein écran si les formes sont proches) ; bouton Raccrocher visible
- 👤 Raccrocher depuis la tablette puis depuis le téléphone : les deux reviennent à l'accueil
- 👤 Le téléphone appelle la tablette (« Appel vidéo ») : la tablette décroche toute seule quand Mamie est vue
