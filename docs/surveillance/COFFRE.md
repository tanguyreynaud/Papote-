# Copie de secours : le coffre, et comment tout remettre

Chaque nuit à 3 h 30, `functions/coffre.js` dépose la base, les comptes, les photos et les vidéos dans un **coffre** :
un espace de stockage Google ouvert sur un **autre compte Google** que celui de Papote. Papote peut seulement y
déposer. Il ne peut ni lire, ni remplacer, ni effacer ce qui y est.

Tant que `BUCKET_COFFRE` n'est pas écrit dans `functions/.env`, rien n'est copié.

## Quoi utiliser, selon ce qui est arrivé

| Ce qui est arrivé | Ce qu'on utilise | Perte au pire |
|---|---|---|
| Une fiche, une famille ou toute la base abîmée depuis moins de 7 jours | Le retour en arrière de Google (7 jours, à la minute près) | quelques minutes |
| Pareil, et le retour en arrière ne marche pas | La copie quotidienne de Google (7 gardées) | 1 jour |
| Une photo effacée depuis moins de 7 jours | `outils/admin/RESTAURER-UN-FICHIER.md` | rien |
| Une photo effacée ou un dégât vu plus tard | Le coffre (35 jours pour la base, 2 à 3 mois pour les photos) | 1 jour |
| Le projet ou le compte Google de Papote perdu | Google peut rétablir un projet supprimé pendant 30 jours : essayer d'abord. Sinon le coffre | 1 jour |

**Règle : ne jamais restaurer par-dessus la vraie base en premier.** On restaure dans une base à part, on regarde, puis
on bascule ou on recopie seulement ce qui manque.

## A. Retour en arrière de Google (à faire en premier)

Console Google Cloud > Firestore > Bases de données. Avec Claude :

1. Créer une base à part, dans la même région (`eur3`), à partir de l'heure voulue (`gcloud firestore databases clone`)
   ou de la dernière copie quotidienne (`gcloud firestore databases restore`). La vraie base n'est pas touchée.
2. Regarder dans la base à part que ce qui manquait y est.
3. Une fiche ou une famille : la recopier dans la vraie base. Toute la base : passer à la partie C.

## B. Reprendre une copie du coffre

1. Tanguy, avec le compte du coffre : le coffre > Autorisations > Accorder l'accès, à l'adresse du compte de service qui
   sert à restaurer (écrite dans la clé d'administration, `client_email`), rôle « Lecteur des objets Storage ».
2. `node outils/admin/coffre-recuperer.js --coffre <nom>` liste les copies.
3. `node outils/admin/coffre-recuperer.js --coffre <nom> --copie papote-<date>` la télécharge et la contrôle
   (nombre de lignes, empreinte de chaque fichier). La phrase secrète des sauvegardes est nécessaire pour les accès des
   tablettes : ils ne sont jamais écrits en clair sur le disque.
4. `node outils/admin/restaurer.js recuperation/papote-<date> --base <base à part> --autre-base --comptes --photos` montre ce
   qui serait fait ; ajouter `--oui` pour le faire. La base à part doit exister avant.
5. **Retirer le droit de lecture** donné au point 1, puis effacer le dossier `recuperation` du disque.

Pendant une restauration, les e-mails, notifications et paiements automatiques se taisent d'eux-mêmes.

## C. Mettre une base à part à la place de la vraie

À faire avec Claude, au calme, dans cet ordre :

1. Règles de sécurité et index sur la nouvelle base (`firebase.json` nomme la base).
2. `BASE_FIRESTORE` dans `functions/.env`, le nom de la base dans l'appli des proches et l'admin, puis publication.
3. `config/base` (`database`) dans la base `(default)` : les tablettes le relisent toutes les 5 minutes et changent
   de base toutes seules.
4. Rebrancher sur la nouvelle base : copie quotidienne, retour en arrière 7 jours, protection contre la suppression.
   Ces réglages ne suivent pas.
5. Stripe fait foi pour l'argent : comparer chaque abonnement et chaque commande depuis la date de la copie, et corriger
   la base d'après Stripe, jamais l'inverse.
6. Contrôler : une tablette d'essai reçoit une photo, un appel passe, un proche se connecte, l'admin compte le bon nombre
   de familles, « État de Papote » est vert.

## D. Le projet Google entier est perdu

C'est le pire cas, plusieurs jours de travail avec Claude :

- nouveau projet Firebase, puis partie B avec `--autre-projet` en plus ;
- les adresses des photos écrites dans la base contiennent le nom de l'ancien stockage : à remplacer ;
- les tablettes et l'appli connaissent l'ancien projet : nouvelle version de chacune, signée avec les clés de la clé USB ;
- toutes les clés des services sont à refaire (liste ci-dessous).

Jamais essayé en entier.

## Ce que le coffre ne contient PAS

- Les clés des services (Stripe, OVH, Postmark, Sendcloud, Anthropic, Cloudflare) : à recréer chez chacun.
- Les clés de signature des tablettes et de l'appli : sur la clé USB de Tanguy.
- Le code : sur GitHub.
- La phrase secrète des sauvegardes : à garder hors du PC.
- L'argent : chez Stripe.

## Réglages du coffre

- Accès public bloqué, contrôle d'accès uniforme, conservation obligatoire 30 jours.
- Effacement automatique : `base/` après 35 jours, `medias/` après 90 jours, `compta/` après 3 700 jours.
- Droit de Papote : « Créateur des objets Storage » **seulement**, donné au compte de service des fonctions. Jamais
  « Administrateur » ni « Utilisateur des objets Storage » : ils permettent d'effacer.
- Le compte du coffre peut encore lever la conservation de 30 jours. La **verrouiller** l'interdit à tout le monde, pour
  toujours. À décider par Tanguy après un mois de copies réussies.

Contenu sensible : la copie contient les données des familles, et de quoi vérifier les mots de passe des comptes d'appel
des tablettes (tirés au hasard par la machine). Personne d'autre que Tanguy ne doit avoir accès au compte du coffre.

## Surveillance

« État de Papote » a une ligne « Copie de secours » dès la première nuit. Une nuit ratée : orange, elle réessaie la nuit
suivante. Plus de 48 h sans copie : rouge et un e-mail. La durée est surveillée aussi : au-delà de 20 minutes (vers 200
à 300 familles pleines), changer de méthode pour la base (export natif de Firestore).

## Essai de chaque année (janvier, une heure, avec Claude)

1. Récupérer la dernière copie (partie B, points 1 à 3).
2. La restaurer dans une base à part nommée `essai`, sans `--comptes` ni `--photos`.
3. Comparer le nombre de documents et ouvrir une famille.
4. Effacer la base `essai` et le dossier, retirer le droit de lecture.
5. Noter la date ici : premier essai à faire dans la semaine qui suit l'ouverture du coffre.
