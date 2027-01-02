# L'app famille sous WebKit (Safari d'iPhone)

Toute la suite tourne trois fois en CI (`.github/workflows/app-famille.yml`, matrice `moteur` × `appareil`) :

- **chromium** : Chrome d'Android (390 × 844, agent Android), comme avant ;
- **webkit, iPhone 15** et **webkit, iPhone SE (3rd gen)** : Safari d'iPhone, `PAPOTE_MOTEUR=webkit` et
  `PAPOTE_APPAREIL` (un appareil de Playwright, « iPhone 15 » par défaut) : taille de la page dans Safari (393 × 659,
  375 × 667 pour l'iPhone SE), agent Safari d'iOS, doigt (touch), écran ×3 ou ×2. L'admin (largeur > 600) s'ouvre dans
  Safari sur Mac.

En local : `PAPOTE_MOTEUR=webkit npm test`, ou `PAPOTE_MOTEUR=webkit PAPOTE_APPAREIL="iPhone SE (3rd gen)" npm test`
(il faut `npx playwright install webkit chromium` : la tablette y reste dans Chromium, voir plus bas). `PAPOTE_JOURNAL=1` écrit la fin de la console de chaque téléphone dans le
compte rendu (la CI WebKit le fait).

## Ce qui change sous WebKit, sans rien sauter

| Sous Chromium | Sous WebKit |
| --- | --- |
| Caméra et micro simulés (`--use-fake-device-for-media-stream`, `--use-fake-ui-for-media-stream`) | Caméra et micro simulés du WebKit de Playwright, permis par `context.grantPermissions(['camera', 'microphone'])` |
| Appui long, doigt posé puis levé ou glissé (CDP `Input.dispatchTouchEvent`) | Les événements qu'envoie Safari d'iPhone, dans son ordre (`pointerdown` puis `touchstart`, `pointerup`/`pointercancel`…) sur l'élément sous le doigt (`gestes.doigt`) |
| Liens `intent://` vus par CDP (`Page.frameRequestedNavigation`) | Vus par l'événement `navigate` de la page (Navigation API), adresse entière avec son `#Intent;…;end` (`gestes.espionnerNavigation`) |
| Clavier ouvert : 844 → 510 px | 260 px de moins (iPhone 15 : 659 → 399 px), ce qui reste de Safari au-dessus du clavier et de sa barre |
| Téléphone tourné : 844 × 390 | La taille du téléphone, couchée (iPhone 15 : 659 × 393) |
| Double appui | Le même, et en plus : l'écran ne doit jamais rester zoomé (`visualViewport.scale`, vérifié à la fin de chaque essai), Safari zoomant au double appui |
| Réseau coupé : `context.setOffline` | Le même ; messages de WebKit tolérés comme ceux de Chromium (`Failed to load resource: WebKit encountered an internal error`, `Beacon API cannot load …TYPE=terminate`). Sauf `horsligne` (photos choisies sans réseau) : le `setOffline` du WebKit de Playwright coupe aussi les adresses `blob:` (la photo choisie ne s'ouvre plus), ce que Safari ne fait pas ; `gestes.reseau` y coupe chaque requête http(s) (« internet déconnecté »), avec `navigator.onLine` à `false` et les événements `offline` / `online` |
| Appel vidéo, téléphone debout : plein écran, écran verrouillé à l'horizontale, image entière sur fond flouté | Pas de plein écran ni de verrou sur iPhone : l'écran d'appel est tourné d'un quart de tour (`force-landscape`) ; l'image le remplit si elle y perd au plus 25 % (iPhone 15), sinon entière sur le fond flouté (iPhone SE) |
| Plein écran d'un élément (`requestFullscreen`) | Retiré sur iPhone, comme dans Safari d'iPhone (seule une vidéo a son plein écran, `webkitEnterFullscreen`) : l'app prend le chemin d'un iPhone |
| Invitations de l'accueil : glissement des tuiles jugé au pas d'une image (≤ 40 px) et au nombre d'images (≥ 3) | Jugé à la vitesse (pas ramené à 1/60 s, ≤ 40 px) et à la durée (≥ 150 ms) : le WebKit de Playwright sans écran laisse parfois 230 ms entre deux images pendant que la carte suivante se met en place |

Appli fermée puis rouverte (`gestes.fermerAppli`) : un onglet vide est ouvert avant de fermer celui de Papote. Le 07/12,
4 ratés sur 23 de « Appli fermée pendant Envoi… d'une photo » : la mémoire entière du téléphone simulé (localStorage,
IndexedDB, connexion) a été trouvée vide après la réouverture, ce que l'appli ne sait pas effacer. Cause dans le WebKit
de Playwright probable, non établie ; raté non revu ensuite (0 sur 88, avec ou sans ce geste). La mémoire est relevée
avant la fermeture et tout au début de la page rouverte : si elle y est vide, l'essai échoue avec « mémoire du
téléphone simulé vide dès l'ouverture … : moteur d'essai, pas l'appli ». Côté appli, la question se ferme sur un vrai
iPhone.

La tablette filme en 640 × 480 (comme sa caméra) dans les deux moteurs.

La tablette simulée des appels (`tablette.js`) s'ouvre toujours dans Chromium, même sous WebKit : la vraie tablette
est une tablette Android (WebView, donc Chromium). Dans le WebKit des iPhone, quand elle appelait, son `connectionState`
restait parfois à « connecting » pour toujours alors qu'ICE et DTLS étaient connectés (vérifications du proche arrivées
avant sa réponse) : un défaut de moteur que la vraie tablette n'a pas (`audit/tests-instables-18-11.md`, point 7).
Le téléphone du proche, lui, reste un iPhone (WebKit) dans tous les essais d'appel.

Messages de Safari tolérés (et seulement sous WebKit, voir `banc.js`) :

- `Viewport argument key "interactive-widget" not recognized and ignored` : la balise viewport sert à Chrome
  d'Android ; Safari l'ignore et le dit.
- `Fetch API cannot load http://…/google.firestore.v1.Firestore/(Listen|Write)/channel?… due to access control checks`
  (erreur « non rattrapée ») : le SDK Firestore abandonne ses longues requêtes (fin d'écoute, changement de base, page
  qui part) et WebKit note chaque abandon vers une autre origine ainsi. Rien de visible pour le proche ; seulement ces
  deux canaux, mot pour mot.
- Nom d'un fichier téléchargé : le WebKit de Playwright remplace les espaces par « _ » (`Mamie_Emma.vcf`).

- Petit cadre où l'on se voit pendant un appel vidéo (`#call-local`) : le WebKit de Playwright ne lui donne aucune
  image (largeur 0) alors que la tablette reçoit bien l'image envoyée. On y vérifie seulement que le lecteur tourne
  (il restait en pause avant le 04/12) ; l'image elle-même se regarde sur un vrai iPhone.

## Non couvert sous WebKit

Chaque saut est écrit dans le code par `banc.nonCouvert('webkit', '<raison>')` : sous WebKit, l'essai (ou la partie)
est sauté avec cette raison dans le compte rendu (`# SKIP` / `# NON COUVERT`), jamais en silence. L'essai
`scenarios/webkit-liste.test.js` vérifie que chaque raison est ici, mot pour mot.

### envois (8 essais sur 11)

- `Vidéo : préparée dans le téléphone, envoyée dans Storage, lue dans la visionneuse`
- `Vidéo debout : aperçu à sa forme, lecture, plein écran qui reste ouvert, Galerie, téléphone tourné`
- `Vidéo couchée : aperçu à sa forme, lecture, plein écran qui reste ouvert, Galerie, téléphone tourné`
- `Filmer sur Android : l'appareil photo du téléphone, rien dans Papote, la vidéo filmée part`
- `Filmer sur iPhone : l'appareil photo du téléphone, rien dans Papote, la vidéo filmée part`

Raison : MediaRecorder absent du WebKit de Playwright (Linux), alors que Safari d'iPhone l'a depuis iOS 14.3 : la
vidéo préparée dans le téléphone ne peut pas y tourner comme sur un iPhone

(La préparation d'une vidéo, filmée avec l'appareil photo du téléphone ou choisie dans la galerie, réencode dans le
navigateur avec MediaRecorder.)

- `Filmer sur Android, appareil photo pas ouvert par le téléphone : un mot dit où l'autoriser ; revenu sans vidéo : rien`
- `Filmer sur Android, Papote rechargé par le téléphone pendant qu'on filme : la feuille revient et renvoie vers la Galerie`

Raison : Android seulement : l'appareil photo du téléphone que le téléphone n'ouvre pas au navigateur, et Papote
rechargé pendant qu'on filme, sont des cas d'Android ; sur iPhone, l'appareil photo resté noir a ses propres essais
(autorisations)

Partie : la fin de `Vidéo illisible : un encadré dit le fait et quoi faire, puis s'efface` (une bonne vidéo choisie
ensuite efface l'encadré), même raison. Le fichier abîmé et l'encadré tournent sous WebKit, avec un MediaRecorder de
façade jamais appelé (la lecture échoue avant tout réencodage).

- `Vidéo : la croix pendant la préparation annule tout ; plein écran avec « Fermer »`

Raison : MediaRecorder de la vidéo d'essai absent du WebKit de Playwright (la croix pendant « Votre vidéo se prépare »
demande une vraie préparation en cours ; accord de Tanguy le 11/12, à refaire sur un vrai iPhone)

### interruptions (1 essai sur 12)

- `Appli fermée pendant l'envoi d'une vidéo : elle part à la réouverture, une seule fois`

Raison : MediaRecorder absent du WebKit de Playwright (Linux), alors que Safari d'iPhone l'a depuis iOS 14.3 : la
vidéo préparée dans le téléphone ne peut pas y tourner comme sur un iPhone

(Les mêmes essais avec une photo, trois photos et un message tournent sous WebKit.)

### forfait (1 essai sur 4)

- `Forfait à 95 % sur la carte SIM : la vidéo envoyée est annoncée avec le jour où Mamie la verra, pas « pas vu »`

Raison : MediaRecorder absent du WebKit de Playwright (Linux), alors que Safari d'iPhone l'a depuis iOS 14.3 : la
vidéo préparée dans le téléphone et « Filmer dans Papote » ne peuvent pas y tourner comme sur un iPhone

(L'essai envoie une vidéo, préparée avec MediaRecorder. Les textes du forfait à 80 et 95 % à l'accueil tournent sous WebKit.)

### partage (5 essais sur 5)

- `Une photo partagée depuis WhatsApp avec un texte joint : « Envoyer » s'ouvre prêt, légende vide, un appui et elle part`
- `Trois photos partagées depuis la Galerie : un seul envoi de trois photos, double appui sur Envoyer compris`
- `Une vidéo partagée depuis l'appareil photo : la page Vidéos s'ouvre avec l'aperçu, et elle part`
- `Partage sans photo ni vidéo (un simple lien) : l'accueil s'ouvre normalement, aucune erreur`
- `Retour d'Android sur la fenêtre d'envoi ouverte par un partage : elle se ferme, rien ne part`

Raison : « Partager » vers Papote passe par l'app Android (cible de partage, puis le service worker) : Safari d'iPhone
n'a pas de cible de partage web et l'app Android n'existe pas sur iPhone

### photos-4e-passe (1 essai)

- `photo mise de côté, puis une autre partagée depuis la galerie : aucune des deux n'est perdue`

Raison : la même que « partage », juste au-dessus.

### sepa (une vérification ; le reste de l'essai tourne)

- `« Passer au prélèvement » : double appui et appui long, une seule page Stripe…` : que l'appui long ouvre la page.

Raison : appui long : le WebKit de Playwright n'a pas de vrai doigt (pas de CDP) ; le doigt simulé (pointer/touch)
n'engendre aucun clic, donc « au plus une page » est vérifié mais pas « la page s'ouvre »

### premiere-visite (4 essais sur 4)

- `une seule visite, puis plus de réseau : l'appli se rouvre quand même (rien ne manque dans la copie gardée)`
- `première connexion avec le service worker actif : « Envoyer une photo » marche du premier coup ; appli rouverte sans réseau : l'accueil est là`
- `première ouverture après une publication, réseau lent : ancienne page et scripts neufs, l'appli s'ouvre`
- `première ouverture après une grosse publication, réseau lent : la page d'avant laisse la place à la nouvelle`

Raison : service worker : le WebKit de Playwright ne laisse pas le banc servir Firebase aux requêtes du service worker (elles partiraient sur internet) ; la copie hors ligne est donc jouée dans Chromium seulement, et contrôlée sans navigateur par tests/copie-hors-ligne.test.js

- `première ouverture après une grosse publication, réseau lent : la page d'avant laisse la place à la nouvelle`

Raison : service worker : voir le premier essai

### lancement-sans-reseau (4 essais sur 4)

- `4G et Wi-Fi coupés : l'accueil s'ouvre tout de suite sur ce que le téléphone a gardé, le bandeau le dit, tout repart seul`
- `Le téléphone se croit en ligne mais rien ne répond (VPN) : l'accueil s'ouvre, le bandeau le dit, les photos ne parlent plus de lenteur, tout repart seul`
- `Internet disparaît pendant que l'appli est ouverte, le téléphone se croyant en ligne : le bandeau arrive, puis repart`
- `Réseau lent, nouvelle version publiée : la copie s'ouvre d'un bloc (jamais une vieille page avec des scripts neufs), puis se met à jour derrière`

Raison : service worker : le WebKit de Playwright ne laisse pas le banc servir Firebase aux requêtes du service worker (voir premiere-visite.test.js)

### appels (2 essais sur 9)

- `Appel vidéo, appli passée derrière puis revenue (iPhone) : caméra et micro rallumés, Mamie revoit et réentend`
- `Appel de Mamie passé en vidéo, appli passée derrière puis revenue (iPhone) : micro et caméra rallumés`

Raison : caméra et micro coupés puis rouverts : le WebKit de Playwright (Linux, fausse caméra) plante ou coupe lui-même la capture à ce moment, une fois sur deux ; joué dans Chromium seulement, et à refaire sur un vrai iPhone (essais du vendredi, partie A)

### appels (une vérification ; le reste des deux essais tourne)

- `Appel vidéo vers la tablette…` et `Mamie appelle Julie…` : que l'image reçue par la tablette soit en VP8.

Raison : codec vidéo reçu pendant un appel : l'encodeur VP8 du WebKit de Linux (GStreamer, absent des iPhone) lâche quand l'image change de taille, et le moteur passe seul au VP9 ou au H264 ; l'ordre des codecs proposé par l'appli (VP8 en premier) reste vérifié ici, le codec reçu l'est dans Chromium

## Pièges du moteur (24/12) : les essais qui rataient au hasard

Les essais ratés puis verts sans changement de code venaient surtout du WebKit de Playwright 1.63 (WebKit 26.6 pour
Linux), pas de l'appli. Reproduits sur des pages d'essai sans Papote :

- **Appel vidéo : page plantée, image figée ou absente (PAS RÉPARÉ, défaut du moteur).** Pour envoyer l'image, ce
  moteur la convertit avec un outil partagé par deux fils d'exécution (`GStreamerVideoFrameConverter`, absent des
  iPhone) qui se marchent dessus : la conversion attend 400 ms pour rien et l'encodeur s'arrête (image figée, ou autre
  codec). Il lui arrive aussi de lire une image de 960 × 540 après la fin de sa mémoire : la page plante (« Page
  crashed », « Target closed »). Plus la machine est chargée, plus c'est fréquent. L'essai reste rouge, et le
  journal porte la ligne « page plantée » même quand il échoue sur autre chose (« image figée… son absent »). Sans
  cette ligne, chercher un vrai défaut. Essayé le 24/12, sans succès, à ne pas refaire :
  - Playwright 1.65 et 1.66 : le convertisseur a son verrou, mais leur WebKit se bloque pour toujours quand on
    raccroche (2 et 3 fois sur 16 sur la page d'essai, jamais avec 1.63 ni 1.64). À réessayer avec une version suivante ;
  - peindre tout le canevas avant chaque image, réglages de la mémoire du navigateur, un seul cœur : plante encore ;
  - ne proposer que le VP8 dans l'appli : l'image se fige au lieu de changer de codec.
- **Appli fermée pendant un envoi : mémoire du téléphone vide, page qui ne charge pas.** Fermer un onglet pendant que
  Playwright retient une de ses requêtes faisait planter le processus réseau. Pour retenir une requête dans un essai
  où l'onglet se ferme, toujours passer par `banc.retenue()`, jamais par un `page.route` laissé sans réponse.
- **Toucher à côté d'une feuille qui monte encore.** Sa place mesurée pendant le glissement est fausse à l'arrivée :
  utiliser `gestes.immobile()`, qui attend la fin du mouvement, et non `boundingBox()`.

## Défauts trouvés par WebKit et corrigés dans l'app

- **Double appui sur un bouton qui ouvre une fenêtre** (`web/js/ui.js`) : sur l'écran d'un iPhone 15 dans Safari
  (393 × 659), le 2e toucher d'un double appui sur « Résilier l'abonnement » tombait sur « Garder Papote » de la
  fenêtre « Avant de partir » à peine ouverte : elle se refermait aussitôt (rien ne semble s'ouvrir, « Merci de
  rester »). Ailleurs, ce 2e toucher pouvait tomber sur le fond gris ou sur un autre bouton, choisi sans avoir lu.
  Une fenêtre ouverte pendant un clic ignore maintenant tout toucher (fond, boutons, croix) arrivé moins de 500 ms
  après ce clic et à moins de 40 px. Le même défaut se voit dans Chromium à cette taille ; à 390 × 844, le 2e toucher
  tombait par chance sur le texte de la fenêtre.

### retourner-camera (2 essais sur 4, accord de Tanguy le 13/12)

- `Retourner pendant un appel vidéo : caméra du dos puis de face, Mamie voit et entend toujours`
- `Retourner : caméra du dos indisponible, un mot calme et l'image de face continue`

Raison : la même fausse caméra arrêtée puis rouverte tout de suite : le WebKit de Playwright (Linux) plante, comme pour appels.test.js « appli passée derrière » ; joué dans Chromium, à refaire sur un vrai iPhone

### petits-defauts-photos (2 essais sur 4)

- `Appui long puis le doigt qui glisse : la page ne bouge plus, la copie reste sur la carte`

Raison : appui long puis doigt qui glisse : le WebKit de Playwright n'a pas de vrai doigt (pas de CDP), aucun défilement de la page à empêcher ; à refaire sur un vrai iPhone

- `Réglages touché pendant que la liste des photos défile encore : ouvert au premier toucher, une fois`

Raison : toucher qui arrête une liste lancée : le WebKit de Playwright n'a pas de vrai doigt (pas de CDP), la liste ne se lance pas ; à refaire sur un vrai iPhone

### fichiers-appli-android (3 essais sur 3), video-appli-android (1 essai sur 1)

- `appli Android à jour : la photo et le numéro de la tablette sont vraiment rangés dans le téléphone`
- `appli Android d'avant : la photo s'ouvre dans le navigateur, jamais « Enregistré » pour rien`
- `fichiers donnés par l'appli Android : le service worker les laisse passer`
- `appli Android : fenêtre refermée pendant la préparation, la vidéo est là au retour, même appli fermée`

Raison : Fichiers de l'appli Android (WebView) : cette appli n'existe pas sur iPhone, qui a la sienne (Telechargements.swift)

### videos-ecran (4 essais sur 5)

- `Vidéo prête : « Envoyer » à l'écran, debout et couché ; vidéo lente à s'ouvrir ou à se charger : dit`
- `En grand : supprimer ferme la vidéo ; retirée par un autre pendant la question ; un appel la fait taire`
- `Plein écran : un appel ou un SOS le quitte et fait taire la vidéo ; retirée par un autre proche : pas d'écran noir`
- `Vidéo préparée : arrêtée par le téléphone elle repart ; sans image elle n'est pas acceptée ; l'aperçu se tait`

Raison : MediaRecorder absent du WebKit de Playwright (Linux)
