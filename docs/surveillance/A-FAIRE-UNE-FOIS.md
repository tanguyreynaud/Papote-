# Être prévenu même quand tout est en panne (à faire une fois par Tanguy, 15 minutes)

Le serveur t'écrit déjà à contact@mapapote.fr dès que quelque chose casse (`functions/surveillance.js`). Mais ces
e-mails partent par Brevo, depuis les tâches du serveur. Si Brevo ou tout le serveur tombe, personne ne t'écrit.
Ces deux réglages Google t'écrivent **par Google**, sur ton **Gmail personnel**, sans passer par Papote.

Rien ne change pour les familles. Tu peux les retirer à tout moment.

## 1. La page santé (5 min), après la publication qui contient `sante`

1. Vérifie d'abord la page : https://europe-west1-papote-famille.cloudfunctions.net/sante doit afficher `ok`.
   (Si l'adresse est différente, la console Firebase > Functions affiche celle de `sante`.)
2. Ouvre https://console.cloud.google.com/monitoring/uptime?project=papote-famille puis « Créer une vérification ».
3. Protocole HTTPS, type « URL », nom d'hôte `europe-west1-papote-famille.cloudfunctions.net`, chemin `/sante`.
4. Fréquence : **5 minutes**. Régions : laisse celles proposées.
5. Vérification de la réponse : code **200** (par défaut). Laisse le reste.
6. Alerte : coche « Créer une alerte », durée **10 minutes**, canal = un e-mail vers ton **Gmail personnel**
   (« Gérer les canaux » pour l'ajouter, puis actualiser et cocher).
7. Nom : `Papote : page santé`. Enregistre. La console affiche le prix s'il y en a un : si le montant te surprend,
   n'enregistre pas et dis-le-moi (d'après Google, les vérifications sont gratuites à ce rythme).

Ce que ça couvre : tout le serveur arrêté, les tâches de chaque heure arrêtées, la surveillance des tablettes
arrêtée, les e-mails qui ne partent plus (Brevo en panne ou au quota). La page ne montre aucune donnée de famille.

## 2. Les erreurs des fonctions (10 min)

Le pas à pas existe déjà : `/mnt/project-files/audit/alertes-11-11/alerte-google-erreurs.md` (requête des erreurs,
alerte de journal, **1 heure** entre deux e-mails, ton Gmail personnel).

## 3. Le coupe-circuit des dépenses Google (15 min)

Le pas à pas est dans `docs/surveillance/COUPE-CIRCUIT.md` : budget relié au sujet `budget-papote`, deux services à
activer, le droit de couper.

## Ce que tu reçois ensuite, et quand

| Ce qui casse | Par qui | Quand |
|---|---|---|
| Une tablette ne répond plus | La famille (notification) | 1 h 10 |
| … depuis 24 h | Toi (e-mail Papote) | dans l'heure qui suit |
| Une alerte n'a atteint aucun téléphone | Toi (e-mail) + e-mail de secours aux responsables | dans l'heure |
| Prélèvement du mois refusé, puis pause | Toi (e-mail), une fois chacun | dans l'heure |
| E-mails qui ne partent plus | Toi par Google (page santé) | 10 à 15 min |
| Quota Brevo à 240 sur 300 | Toi (e-mail) | dans l'heure |
| Surveillance des tablettes arrêtée | Toi (e-mail) | dans l'heure |
| Tâches de chaque heure arrêtées, serveur arrêté | Toi par Google (page santé) | 2 h 30 au plus |
| Sauvegarde de la base en échec | Toi (e-mail) | dans l'heure |
| Pas de sauvegarde réussie depuis 8 jours | Toi (e-mail) | le matin à 9 h |
| Clé ou crédit Anthropic (chat) | Toi (e-mail) | tout de suite, 1 par 24 h |
| Anthropic en panne (chat « indisponible ») | Toi (e-mail) | au 3e échec dans l'heure, 1 par 24 h |
| OVH refuse les SMS de code | Toi (e-mail) | au 1er refus, 1 par 24 h |
| Une erreur dans une fonction | Toi par Google (alerte de journal) | 1 par heure au plus |
| Facture Google à 20 %, aux deux tiers, au plafond, au double | Toi (e-mail Papote) et Google (e-mail du budget) | quelques heures après |
| Le coupe-circuit ne reçoit plus de relevé de Google | Toi (e-mail) | 2 jours après le dernier |

Un même problème ne t'est écrit **qu'une fois** tant qu'il dure. La carte « État de Papote » de l'accueil de
l'admin dit où en est chaque chose.
