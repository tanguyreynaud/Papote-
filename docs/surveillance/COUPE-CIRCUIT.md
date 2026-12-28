# Le coupe-circuit des dépenses Google

Code : `functions/budget.js` (les marches), `functions/economie.js` (le mode économie). Essais :
`functions/budget.test.js` et `functions/parcours/coupe-circuit.parcours.js` (émulateur, faux relevés de Google).

## Ce qu'il fait

Le plafond du mois suit les familles : **1 € par famille qui paie, 150 € au minimum**.

| Facture Google du mois | Ce qui se passe | Ce qui est coupé |
|---|---|---|
| 20 % du plafond (30 €) | e-mail | rien |
| deux tiers (100 €) | e-mail | rien |
| + 15 € dans la journée (ou 10 % du plafond) | e-mail « ça monte vite », un par jour | rien |
| le plafond (150 €) | **mode économie**, e-mail, ligne rouge dans l'admin | la voix naturelle des messages (la tablette lit avec la sienne), le compteur de visites du site |
| le double (300 €) | e-mail **URGENT**, compte à rebours de 24 h | rien de plus tant que tu peux répondre |
| le double, 24 h sans réponse | la facturation du projet est retirée | **tout Google** : appli, appels vidéo, photos, admin |

Jamais coupés par le mode économie : appels, SOS, photos et vidéos, rappels, notifications, mises à jour des
tablettes, paiements, commandes, chat d'aide, admin, journaux de diagnostic.

Après une coupure totale, les tablettes gardent leur famille, leurs photos et leurs numéros, l'appel par téléphone
et le SMS du SOS (carte SIM). Google ne garantit pas de garder les données d'un projet sans facturation : relancer
vite.

## Dans l'admin (accueil, carte « État de Papote », ligne « Dépenses Google »)

- **Relancer** : sort du mode économie. Le prochain arrêt est la moitié du plafond plus haut (150 → 225 → 300 €).
- **J'ai vu, ne coupe pas** : arrête le compte à rebours. Plus aucune coupure ce mois-ci, un e-mail de rappel par jour.
- Un nouveau mois remet tout à zéro, mode économie compris.
- La ligne passe au rouge si Google n'a envoyé aucun relevé depuis 2 jours, ou si le droit de couper manque.

## À faire une fois dans la console Google (Tanguy, 15 minutes)

À faire **après** la publication qui contient ce coupe-circuit (elle crée le sujet `budget-papote`).

### 1. Le budget et son lien vers Papote

1. Ouvre https://console.cloud.google.com/billing puis ton compte de facturation, menu **Budgets et alertes**.
2. S'il existe déjà un budget « Papote », ouvre-le (**Modifier**). Sinon **Créer un budget**, nom `Papote`.
3. Champ d'application : projet `papote-famille`, tous les services. Laisse « Remises » et « Promotions » cochées.
4. Montant : « Montant spécifié », **150 €**. (Ce montant ne sert qu'aux e-mails de Google : le vrai plafond est
   calculé par Papote d'après le nombre de familles.)
5. Seuils : **20 %, 67 %, 100 %, 200 %**, sur le coût « Réel ».
6. Notifications : coche **« Envoyer des alertes par e-mail aux administrateurs et aux utilisateurs de la
   facturation »** (ton Gmail : c'est le chemin de secours, il ne passe pas par Papote).
7. Coche **« Associer un sujet Pub/Sub à ce budget »**, projet `papote-famille`, sujet **`budget-papote`**.
   Si le sujet n'est pas dans la liste, la publication n'est pas encore passée : arrête-toi là et dis-le-moi.
8. **Enregistrer**.

### 2. Les deux services Google à activer

Ouvre chaque lien et clique **Activer** (si le bouton dit « Gérer », c'est déjà fait) :

- https://console.cloud.google.com/apis/library/cloudbilling.googleapis.com?project=papote-famille
- https://console.cloud.google.com/apis/library/cloudresourcemanager.googleapis.com?project=papote-famille

### 3. Le droit de couper

1. Ouvre https://console.cloud.google.com/iam-admin/iam?project=papote-famille
2. Repère le compte dont le nom finit par `-compute@developer.gserviceaccount.com` (« Compte de service Compute
   Engine par défaut » : c'est celui des fonctions). Clique le crayon à droite.
3. **Ajouter un autre rôle**, cherche **« Gestionnaire de facturation du projet »** (Project Billing Manager),
   **Enregistrer**.

Ce rôle permet seulement de détacher le projet de son compte de facturation. Il ne donne accès ni aux factures ni à
la carte bancaire.

### 4. Vérifier (le lendemain)

Admin, accueil, carte « État de Papote », « Voir le détail » : la ligne **Dépenses Google** doit être verte et dire
« … € ce mois-ci sur 150 €. Dernier relevé de Google le … ». Google met quelques heures à envoyer le premier relevé,
et le droit de couper est vérifié une fois par jour.

- Rouge « aucun relevé » le lendemain : l'étape 1.7 n'est pas faite (ou sur un autre sujet).
- Rouge « le droit de tout couper manque » : refais l'étape 3. Si c'est toujours rouge le jour suivant, dis-le-moi.

## Tout relancer après une coupure totale

1. https://console.cloud.google.com/billing/projects : ligne `papote-famille`, les trois points, **Modifier la
   facturation**, choisis ton compte, **Définir le compte**.
2. Attends 5 minutes, ouvre l'admin : la ligne « Dépenses Google » doit répondre.
3. Trouve ce qui a coûté avant de laisser tourner : Facturation > **Rapports**, regroupés par **Service**.

## Changer un réglage

Dans `functions/budget.js` : `PLAFOND_MINI`, `EUROS_PAR_FAMILLE`, `MARCHES`, `DELAI_REPONSE_MS`, et `DERNIERE_MARCHE`
(`sans-reponse` aujourd'hui ; `jamais` = alertes seulement ; `office` = coupe tout de suite au double du plafond).
