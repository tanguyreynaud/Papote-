# État de Papote

À lire en premier par tout nouveau fil, avant d'ouvrir le code. Ce qui existe, où c'est, comment on teste et
publie, les pièges. **À remettre à jour après chaque lot publié** (date en bas). Le même fichier est à la racine
de `main`, de `claude/project-thread-dlattc` et de `claude/project-thread-cmnwxy`.

## Les trois branches qui font foi

| Branche | Ce qu'elle porte | Dossiers clés |
| --- | --- | --- |
| `main` | serveur (fonctions Firebase), site vitrine et chat d'aide, appli Android et iPhone des proches (enveloppes stores), outils, publication | `functions/` (un fichier par sujet, `index.js` = commandes et paiements, `gestion.js` = serveur de l'admin, `support.js` = chat), `vitrine/`, `telephone/` (Android), `ios/`, `outils/`, `.github/workflows/publier.yml` |
| `claude/project-thread-dlattc` | appli web des proches et admin, règles de la base et du stockage, relais vidéo | `web/index.html` + `web/js/famille.js` (appli), `web/admin.html` + `web/js/admin.js`, `gestion.js` (admin), `web/sw.js` (hors ligne), `firestore.rules`, `storage-eu.rules`, `turn-worker/` (relais Cloudflare), `tests/` |
| `claude/project-thread-cmnwxy` | tablette de Mamie (Android, mode kiosque) | `android/app/src/main/assets/` (`tablette.js`, `appels.js`, `jeux.js`, `bienvenue.js`), `android/app/src/main/java/` (`Sync.java`…), `installation/` (scripts PowerShell du PC, APK) |

**Piège n° 1** : chaque branche garde de vieilles copies des dossiers des deux autres (`web/` et `android/` sur
`main`, `functions/` et `vitrine/` sur cmnwxy…). Elles ne sont pas publiées. Toujours modifier une partie sur sa
branche qui fait foi. Exception connue : `outils/galerie` et le banc de `main` lisent `web/` et `android/` depuis les
autres branches, pas la copie locale.

Le découpage des gros fichiers en chapitres (branche `claude/project-thread-r0v088`, 04-05/12) n'est **pas
fusionné** : `famille.js`, `gestion.js` et `functions/index.js` sont encore d'un seul bloc.

## Tester

| Quoi | Branche | Commande |
| --- | --- | --- |
| Avant chaque push d'un fil | main, dlattc | `outils/verifier-avant-pousser.sh` (`--complet` = comme la CI, ~10 min) |
| Serveur | main | `cd functions && npm test`, puis `npm run parcours` (émulateurs) |
| Appli des proches, vrai navigateur (Chromium et WebKit iPhone) | dlattc | `cd tests/app-famille && npm ci && npm test` |
| Contrôles sans navigateur | dlattc | `node --test tests/*.test.js tests/*.test.mjs` |
| Règles de la base | dlattc | `cd tests/regles && npm test` |
| Journée de la tablette | dlattc, cmnwxy | `tests/parcours-mamie`, `android/tests` |
| Écrans au pixel, accessibilité, « rien de brusque » | main | `outils/galerie/galerie.js` ; CI « Balayages » |

- Les longs essais tournent sur GitHub, **une seule CI par lot**, lancée par Gestion (pas branche par branche).
- Un rouge dû à GitHub ou à l'infrastructure se relance seul, nuit comprise ; un vrai rouge se corrige. Seul « Approve and
  deploy » de la publication revient à Tanguy (règle du 11/12).
- Sauter un essai WebKit demande l'accord de Tanguy.
- **Minutes GitHub (21/12)** : la batterie complète tourne sur les troncs, les lots `claude/lot-*` et à la main
  (« Run workflow », choix « tout »), jamais deux fois sur le même commit (un lot vérifié en entier puis avancé tel quel
  n'est pas rejoué). Après un correctif sur un lot : `outils/ci/relancer-rouges.sh <run rouge>` (sur main) ne relance que
  les morceaux rouges, puis une seule batterie complète à la fin. Les runs titrés « [partiel] » ne comptent jamais pour
  « Publier ». Branche de travail : tablette = scénarios et APK (parcours si le code change, balayages au lot) ;
  Parcours de Mamie sauté si seule l'admin change.

## Publier

- **Qui** : seul le fil « Gestion » fusionne dans `main`, dlattc et cmnwxy, et seulement sur un mot de Tanguy écrit
  dans le fil Gestion. Les autres fils livrent une branche ou un patch à Gestion.
- **En ligne** (fonctions, site, appli, admin, règles) : GitHub > Actions > « Publier » (`publier.yml`) sur `main`,
  choix « tout », puis « Approve and deploy ». Refuse de partir si la CI de `main` ou de l'appli n'est pas verte.
  « La précédente » = revenir en arrière (`docs/surveillance/REVENIR-EN-ARRIERE.md`).
- **Tablette** : tout sur GitHub, ni fichier à télécharger ni PC (Tanguy, 28/12). Actions > « APK tablette » (compile et
  signe), puis « Publier la tablette » (`publier-tablette.yml`) : canal `test`, essai sur une tablette de test, puis
  canal `toutes` (la même version, sans recompiler) seulement après le oui écrit de Tanguy. Case « essai » = tous les
  contrôles sans rien publier. Les scripts du PC restent en secours (`installation\publier-mise-a-jour.ps1`).
  Version ratée : « Revenir en arrière (tablette) » (`revenir-tablette.yml`) republie d'un seul lancement le code d'une
  version que toutes les tablettes ont déjà eue ; pour `toutes`, même règle, le oui écrit de Tanguy d'abord.
- Un seul lot par heure. Même contenu poussé deux fois : lancer à la main (`workflow_dispatch`).

## Où on en est

- **Lot z publié le 13/12** (dlattc 1b1608da, cmnwxy 34656890, tablette 2.99.137 / 244), puis **lot 14-12a** (14/12 :
  arrivée par lien d'invitation, « Retourner » en petit rond, délais des e-mails automatiques) et **lot 14-12b**
  (14/12 : image d'appel qui ne se fige plus, son de Mamie allégé sur la SIM, photo du proche à côté de son message,
  menu « Actions » de l'admin rangé, corrections avant la vraie clé Stripe ; tablette 2.99.138 / 245).
- Mamie a sa tablette depuis le 13/12 (T-003). Stripe encore en clé de test, commandes fermées.
- Branches en attente du oui de Tanguy : fiche de passation du fil Gestion
  (`/mnt/project-files/gestion-passation-14-12.md`) et mémoire `inventaire-branches-14-12`. **Ne pas fusionner**
  `pqjedc` ni `v5qhi3` avant le Kbis (SIREN vide).
- Avant chaque publication, Gestion vérifie que tout ce qui lui a été remis est bien dans les trois branches.

## Pièges connus

- Le job « Secrets » (gitleaks) lit **toutes** les branches : un secret sur n'importe quelle branche la rend rouge
  partout. Le dépôt est public : aucune clé, aucun mot de passe, ni dans le code ni dans un journal.
- Les balayages de dlattc et de la tablette lisent la galerie sur `main` : quand la galerie change, pousser `main`
  d'abord.
- Les essais de date cassent le 1er du mois : le savoir avant de chasser un bogue.
- Un fil qui change un texte remet d'accord les essais et les parcours qui le citent.
- Tout nouveau fichier `web/js` de l'appli va aussi dans `PRECACHE` (`web/sw.js`), sinon l'appli ne s'ouvre plus
  sans réseau.
- Avant de pousser une fusion : chercher les marqueurs de conflit (`<<<<<<<`, `=======`, `>>>>>>>`).
- Les scénarios de l'appli tous dans un seul émulateur donnent un faux rouge (premier contact) : les lancer par
  morceaux (`node morceaux.js lancer K`).

## Règles permanentes

- Jamais `firebase deploy` sans `--only`. Jamais « prêt à publier » avant que tout soit vert.
- Aucune commande ni Remote Control sur le PC de Tanguy, ni rien sur une tablette (`adb`, APK, remise à zéro,
  réglage), sans son accord explicite.
- Interface : rien de stressant ni de technique à l'écran ; jamais « refusé » mais « non autorisé » ; tout toucher a
  un effet visible ; toute attente a son échec prévu (message calme + « Réessayer ») ; vérifier caméra/micro avant
  de les ouvrir ; aucun clavier qui s'ouvre tout seul ; croix ou « Retour » partout, qui ramène au bon endroit ;
  aucun élément standard du téléphone ; un lien ouvert pendant autre chose part dans un nouvel onglet.
- Le comportement suit le vrai navigateur (Samsung Internet, Chrome, Safari, Firefox, Edge, vieux et récents).

_Dernière mise à jour : 14/12/2026 (lots 14-12a et 14-12b)._
