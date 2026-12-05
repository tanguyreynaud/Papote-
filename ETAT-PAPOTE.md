# État de Papote

À lire en premier par tout nouveau fil, avant d'ouvrir le code. Deux pages : ce qui existe, où c'est, comment on
teste et publie, et les règles à ne pas enfreindre. **À mettre à jour après chaque lot publié** (date en bas).

## Ce qui existe

| Partie | Pour qui | Où est le code | Branche qui fait foi |
| --- | --- | --- | --- |
| Tablette (Android, mode kiosque) | la personne âgée | `android/`, écran dans `android/app/src/main/assets/` (`tablette.js`, `appels.js`, `bienvenue.js`), `installation/` | `claude/project-thread-cmnwxy` |
| Appli des proches (web, installable) | la famille | `web/index.html`, `web/js/famille.js` et ses chapitres `web/js/famille/`, `web/css/famille.css` | `claude/project-thread-dlattc` |
| Admin | Papote | `web/admin.html`, `web/js/admin.js`, `web/js/gestion.js` et ses chapitres `web/js/gestion/` | `claude/project-thread-dlattc` |
| Règles de la base et du stockage | tous | `firestore.rules`, `storage-eu.rules` | `claude/project-thread-dlattc` |
| Serveur (fonctions Firebase) | tous | `functions/` (`index.js` et `paiements/`, `gestion.js` et `gestion/`, un fichier par sujet pour le reste) | `main` |
| Site et chat d'aide | visiteurs, clients | `vitrine/` (`chat-support.js`), `functions/support.js` | `main` |
| Appli Android des proches (enveloppe) | la famille | `telephone/` | `main` |
| Outils (sauvegarde, stock, publication, galerie d'écrans) | Papote | `outils/` | `main` |

**Piège** : chaque branche garde une vieille copie des dossiers des deux autres (par exemple `web/` sur `main`).
Ces copies ne sont pas publiées. Toujours modifier une partie sur la branche qui fait foi.

## Gros fichiers rangés par chapitres (04/12)

Les très gros fichiers sont coupés en un fichier par sujet. Le fichier d'origine ne contient plus que la liste de
ses chapitres, dans l'ordre de chargement : **ne pas changer cet ordre**.

| Fichier d'entrée | Chapitres | Branche |
| --- | --- | --- |
| `web/js/famille.js` (appli des proches) | `web/js/famille/` (34) | dlattc |
| `web/js/gestion.js` (admin) | `web/js/gestion/` (35) | dlattc |
| `functions/index.js` (paiements, commandes) | `functions/paiements/` (11) | main |
| `functions/gestion.js` (serveur de l'admin) | `functions/gestion/` (23) | main |
| `android/app/src/main/assets/tablette.js`, `appels.js` | `android/chapitres/` (30 et 13) | cmnwxy |

- **Appli et admin** : un chapitre n'importe directement que des chapitres de numéro plus petit. `etat.js` porte
  les variables que plusieurs chapitres modifient (on les change par `fixerXxx(valeur)`), `liens.js` ce qu'un
  chapitre utilise d'un chapitre chargé après lui. Tout nouveau fichier de l'appli va aussi dans `PRECACHE`
  (`web/sw.js`, sinon l'appli ne s'ouvre plus sans réseau) et dans les `modulepreload` de la page.
- **Serveur** : un chapitre lit les précédents par `require('./NN-…')._interne` ; seul `exports.xxx` est publié.
- **Tablette** : le code est d'un seul bloc (vieux Android). On modifie un chapitre puis
  `node android/chapitres/chapitres.mjs assembler` recolle le fichier installé ; un essai vérifie qu'ils disent
  la même chose.
- Outils du rangement : `outils/ranger/` (`decouper.mjs` pour web, `decouper-cjs.mjs` pour le serveur).

## Tester

| Quoi | Où | Commande |
| --- | --- | --- |
| Avant chaque push d'un fil | toutes | `outils/verifier-avant-pousser.sh` (`--complet` pour tout) |
| Appli des proches, vrai navigateur (Chromium et WebKit iPhone) | dlattc | `tests/app-famille` : `npm ci`, `npm test` ; CI « App famille » |
| Contrôles sans navigateur | dlattc | `node outils/web/verifier.mjs` ; `node --test tests/*.test.js` |
| Règles de la base | dlattc | `tests/regles` : `npm test` |
| Journée de la tablette | dlattc et cmnwxy | `tests/parcours-mamie`, `android/tests` |
| Serveur | main | `functions` : `npm test`, puis `npm run parcours` |
| Écrans au pixel, accessibilité, gestes | main | `outils/galerie/galerie.js` ; CI « Balayages » |

Les longs essais tournent sur GitHub, une seule fois par lot (pas branche par branche). Une CI rouge ne se relance
pas sans l'accord de Tanguy.

## Publier

- En ligne (fonctions, site, appli, admin, règles) : GitHub > Actions > « Publier » sur `main`, choix « tout », puis
  « Approve and deploy ». Il refuse de partir si la CI de `main` ou de l'appli n'est pas verte.
- Tablette : compilée et publiée depuis le PC (`installation/publier-mise-a-jour.ps1`, d'abord en canal test).
- Un seul lot par heure. Seul le fil « Gestion, app web et publication » fusionne dans `main`, dlattc et cmnwxy, sur
  un mot écrit de Tanguy dans ce fil.

## Règles permanentes

- Jamais `firebase deploy` sans `--only`. Aucune clé ni mot de passe dans le dépôt (il est public) ni dans un journal.
- Jamais « prêt à publier » avant que tout soit vert.
- Aucune commande sur le PC ou sur une tablette sans l'accord explicite de Tanguy.
- Un fil qui change un texte remet d'accord les essais et les parcours qui le citent.
- Les essais de date cassent le 1er du mois : le savoir avant de chercher un bogue.

## Règles d'interface

- Rien de stressant, aucun détail technique à l'écran. Jamais « refusé » : « non autorisé ».
- Tout toucher a un effet visible. Toute action qui attend une réponse a son échec prévu (message calme, « Réessayer »).
- Vérifier autorisations et disponibilité avant d'ouvrir caméra ou micro.
- Rien de brusque, jamais de bouton visible pendant un chargement, une croix ou « Retour » partout.
- Aucun élément standard du téléphone : fenêtres et listes sont celles de Papote.
- Boutons côte à côte de même taille (sauf « Raccrocher »). Erreurs sous leur champ.
- Le comportement suit le vrai navigateur : Samsung Internet, Chrome, Safari, Firefox, Edge, vieux et récents.
- La traduction automatique est bloquée sur l'appli (`translate="no"`).

## Décisions produit principales

- Envois vers la tablette : affichés en 1 à 5 min, rappels à +15 et +30 min. Alerte aux proches après 3 envois non
  vus ou 5 jours sans signe de vie.
- Une seule liste « Ordre d'appel » ; le SOS appelle les 5 premiers, un par un.
- Inviter est réservé aux responsables. Connexion par lien reçu par e-mail ; code à 6 chiffres pour l'appli
  installée sur iPhone.
- Appels : « Toujours là ? » toutes les 15 min sur carte SIM (45 min en Wi-Fi), sans réponse 1 min l'appel se
  termine. Forfait SIM : image réduite à 60 %, très réduite à 70 %, son seul dès 80 %.
- Veille de la tablette de 23 h à 5 h par défaut, réglable par la famille.
- Chat d'aide : « Être rappelé » n'est proposé que si l'utilisateur le demande ou si l'agent ne peut pas répondre.
- E-mails : renvoyer vers l'agent d'aide plutôt que vers le support direct.

_Dernière mise à jour : 05/12/2026 (lot k publié ; rangement par chapitres rejoué dessus : appli, admin, serveur, écran de la tablette)._
