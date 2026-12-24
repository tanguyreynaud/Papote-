# Mises à jour des tablettes : publier, surveiller, revenir en arrière

Le canal de mise à jour, en bref :

- `https://papote-maj.web.app/version.json` (toutes les tablettes) et `version-test.json` (tablettes installées avec
  `-Canal test`) disent quelle version installer, avec l'adresse de l'APK et son empreinte (sha256).
- L'APK lui-même est rangé dans ce dépôt GitHub (`installation/Papote.apk`, `installation/Papote-test.apk`), à
  l'adresse d'un **commit précis**. Les tablettes le téléchargent sans compte : **le dépôt doit rester public**.
- Chaque APK publié porte une **étiquette git** (`tag`) : `tablette-v<version>-<numéro>` pour toutes les tablettes,
  `tablette-test-v<version>-<numéro>` pour les tablettes de test. Sans étiquette, un ménage de branches pourrait
  faire disparaître le commit, et les tablettes éteintes à ce moment-là ne pourraient plus se mettre à jour.

## La mini-appli « Papote Charge » ne passe PAS par ce canal

`installation/Papote-charge.apk` (paquet `com.papote.charge`) relance la charge quand la tablette, bloquée à 70 % par
la protection Blackview, redescend à 60 %. Elle est installée **uniquement par câble**, par `installer-tablette.ps1`
(étape 3 bis), jamais par les mises à jour à distance.

- Tablette installée **avant** le 23/11/2026 : la rebrancher au PC et relancer `installer-tablette.ps1` (ou, à la main :
  `adb install -r -g --bypass-low-target-sdk-block installation\Papote-charge.apk`, puis
  `adb shell settings put system bv_charging_protection_mode 2` et `adb shell settings put system bv_custom_charging_max 70`),
  puis toucher une fois OK sur le message Android « conçue pour une ancienne version ».
- Sans la mini-appli, Papote garde son secours : un redémarrage sous 50 % fait repartir la charge.
- Si la mini-appli change un jour, il faut repasser par le câble sur chaque tablette.

## Publier

| Script | Rôle |
|---|---|
| `publier-mise-a-jour.ps1 -Test` | compile le code enregistré et le publie pour les tablettes de test |
| `promouvoir-mise-a-jour.ps1` | passe la version de test à toutes les tablettes, sans recompiler |
| `publier-mise-a-jour.ps1` | compile et publie pour toutes les tablettes |
| `publier-mise-a-jour.ps1 -Test -GitHub` (ou sans `-Test`) | même chose, mais avec l'APK compilé et signé par GitHub (Actions > « APK tablette ») au lieu de compiler sur ce PC : télécharger d'abord son .zip (« Artifacts ») dans Téléchargements, ou donner `-Fichier <chemin>`. Refusé si l'APK ne vient pas du commit de ce PC, n'a pas le même numéro ou une autre empreinte |
| `revenir-en-arriere.ps1` | republie une ancienne version (voir plus bas) |
| `verifier-canal-maj.ps1` | vérifie ce qui est en ligne (le même contrôle que GitHub fait chaque jour) |

Garde-fous de ces scripts (A37, audit du 11/11, RM7) :

1. **Rien ne part si les versions en ligne ne sont pas lues.** Chaque fichier de version est lu jusqu'à 3 fois ;
   s'il ne répond pas, est vide, n'est pas du JSON, ou a un champ faux (numéro, nom, adresse que la tablette
   refuserait, empreinte), le script s'arrête avec « Publication arrêtée, rien n'a été changé ». Avant, une
   lecture ratée donnait « version 0 » et la mise en ligne, qui remplace tout le site, **supprimait** `version.json`.
2. **Les deux fichiers sont toujours écrits complets.** Avant la mise en ligne, chacun est contrôlé ; un fichier
   incomplet arrête tout. Aucun des deux ne peut reculer (Android refuse une version plus ancienne : c'est le rôle
   du retour en arrière), et la version de test n'est jamais plus ancienne que celle de toutes les tablettes.
3. **Le numéro (versionCode) doit dépasser celui de toutes les versions étiquetées**, même jamais annoncées, et
   l'étiquette ne doit pas exister déjà.
4. **Étiquette** créée et envoyée sur GitHub avec chaque APK. Elle note le commit du code compilé
   (`source: …`), dont se sert le retour en arrière. Si son envoi échoue, la publication continue (la branche
   protège déjà le commit) mais le script affiche en rouge la commande à relancer.
5. **Vérification après publication** : les fichiers en ligne sont relus et doivent être ceux qui viennent d'être
   écrits ; chaque APK annoncé est téléchargé et son empreinte vérifiée. Juste après la mise en ligne, le serveur
   montre souvent l'ancienne version quelques minutes (cache) : le script relit toutes les 20 secondes, 10 minutes
   au plus, avec un message calme. Seulement après : « ATTENTION … » en rouge. Un APK qui se télécharge mais n'a
   pas la bonne empreinte arrête tout de suite (son adresse vise un commit, il n'y a pas de cache).

## Qui reçoit quoi : le canal de chaque tablette (08/12)

Une tablette est sur le canal **normal** (comme chez les clients, `version.json`) ou sur le canal **test**
(`version-test.json`). Le 08/12, la version 240 publiée avec `-Test` n'a été reçue par personne : T-003, remise à l'état
usine puis réinstallée sans `-Canal test`, était repassée sur le canal normal, et rien ne le disait. Depuis :

- `installer-tablette.ps1` écrit toujours le canal sur la tablette et le dit à la fin (sans `-Canal test` : normal) ;
- après chaque publication, le script dit **combien de tablettes vont recevoir la version, et lesquelles**, en rouge si
  une version de test ne sera reçue par aucune tablette ;
- la tablette remonte son canal, son numéro de version et où en est sa mise à jour (fiche de la tablette dans l'admin ;
  l'ordre « Mettre à jour maintenant » nomme toujours le canal) ;
- dans l'admin, page de la tablette, Actions, « Canal des versions » change le canal à distance (la tablette cherche
  aussitôt la version de son nouveau canal) ;
- le serveur regarde chaque heure : une tablette en ligne qui n'a pas la version de son canal 6 heures après la
  publication, ou une version de test que personne n'a prise, donne un e-mail à Papote avec la raison donnée par la
  tablette, et une ligne rouge « Mises à jour des tablettes » dans « État de Papote » (functions/maj-tablettes.js).

## Surveillance quotidienne (gratuite)

`.github/workflows/canal-maj.yml` (sur la branche `main`) lance `verifier-canal-maj.ps1` chaque matin. Il est rouge,
et GitHub t'envoie un e-mail « Run failed », si :

- un fichier de version ne répond pas ou a un contenu inattendu ;
- un APK annoncé ne se télécharge pas (dépôt passé en privé, commit effacé), a une taille anormale ou une
  empreinte différente ;
- un APK annoncé ne porte aucune étiquette `tablette-*` ;
- une version annoncée est plus ancienne que la dernière version étiquetée (fichier remplacé par erreur, ou
  publication interrompue entre l'étiquette et la mise en ligne).

Que faire : ouvrir l'exécution rouge (le message dit quoi), puis selon le cas republier, relancer
`git push origin refs/tags/<étiquette>`, ou revenir en arrière. GitHub coupe les tâches planifiées d'un dépôt
sans aucun envoi depuis 60 jours (il prévient par e-mail) : un envoi ou « Enable workflow » les relance.

## Revenir en arrière

Android **refuse d'installer un numéro plus petit** que celui de la tablette. Revenir en arrière, c'est donc
reprendre le code d'une version publiée qui marchait, lui donner un numéro **plus grand** que tout ce qui a été
publié, le compiler et le publier. `revenir-en-arriere.ps1` fait exactement cela :

```
git tag -l "tablette-*"                                     # versions publiées
powershell -ExecutionPolicy Bypass -File installation\revenir-en-arriere.ps1 -Depuis tablette-v2.99.64-171 -Essai
powershell -ExecutionPolicy Bypass -File installation\revenir-en-arriere.ps1 -Depuis tablette-v2.99.64-171 -Test
powershell -ExecutionPolicy Bypass -File installation\revenir-en-arriere.ps1 -Depuis tablette-v2.99.64-171
```

1. `-Essai` d'abord : lit les versions en ligne et les étiquettes, extrait le code de la version choisie, le
   renumérote, et affiche ce qui serait fait (nouvelle version `<ancienne>-retour`, nouveau numéro, étiquette).
   Rien n'est compilé, enregistré ni publié.
2. `-Test` : publie le retour pour la tablette de test (T-003). Attendre qu'elle l'installe et vérifier.
3. Sans option : publie le retour pour toutes les tablettes (et la tablette de test). Pas de question « 30 jours » :
   un retour en arrière est une urgence. Une confirmation O/N est demandée avant de compiler.

Garde-fous : l'étiquette doit être une étiquette de publication et exister ; la version choisie doit être plus
ancienne que celle en ligne pour ce canal ; le code repris doit porter le numéro de l'étiquette (sinon arrêt) ;
une étiquette ancienne sans ligne `source:` n'est acceptée que si son commit est une compilation
(« Publication de la version … », le code est alors celui du commit parent). Ensuite, mêmes garde-fous que
pour une publication (lectures, fichiers complets, vérification après publication).

**Pas de retour sous la 255 (« chez Papote », 24/12) tant qu'une tablette est en préparation ou en réparation.** Une
version plus ancienne ne connaît pas ce statut : reliée à sa famille, la tablette se croirait chez Mamie (photos en
grand, sonneries, « Mamie a vu »). Regarder d'abord dans l'admin qu'aucune commande ni aucune réparation n'est en cours.

Après un retour en arrière, la version suivante doit avoir un numéro plus grand que celui du retour : le script
de publication le rappelle de lui-même.

## Essais

`installation/tests/*.tests.ps1`, sans réseau, sans Firebase et sans Android SDK (lancés par
`.github/workflows/powershell.yml` sous PowerShell 7 et Windows PowerShell 5.1) :

```
pwsh installation/tests/canal-maj.tests.ps1
pwsh installation/tests/publication.tests.ps1
```
