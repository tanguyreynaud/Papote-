# Guide « Que faire si… » de l'admin Papote

Même texte que la page #aide de l'admin (web/admin.html, section « aide ») : 6 cas, 3 ou 4 étapes chacun.
Chaque lien entre parenthèses est un écran de l'admin (#…) ou un site extérieur. Garder les deux à jour ensemble.

## Tablette perdue ou volée

1. Déclarez-la perdue. Ouvrez la tablette dans le stock, menu ⋮ « Déclarer perdue » (il faut retaper son numéro). Elle se verrouille, efface les photos et sort de sa famille. Si elle est éteinte, cela se fait dès qu'elle se reconnecte : sa page dit quand c'est fait. Version de Papote avant la 2.99.155 (elle est sur sa page) : touchez d'abord « Verrouiller (perdue ou volée) », attendez que ce soit fait, puis « Déclarer perdue ». Seulement égarée, et vous pensez la retrouver vite : « Verrouiller (perdue ou volée) » dans ses actions à distance suffit ; les photos restent gardées, et « Déverrouiller » remet tout en marche. Lien : [Ouvrir les tablettes](#stock/tablettes)
2. Gardez sa carte SIM active tant que sa page ne dit pas « Verrouillage : fait » : sans elle, l'ordre n'arriverait peut-être jamais. Ensuite, résiliez-la chez l'opérateur.
3. Envoyez-en une autre. Sur la commande du client, menu ⋮ « Remplacer un élément du kit (cassé ou perdu)… », puis la tablette : la nouvelle part avec sa propre carte SIM. Prévenez la famille par téléphone. Perdue, ou volée sans plainte : raison « Perdue » (200 €, 160 € sur la box). Volée, et vous avez la photo du dépôt de plainte (Clients, Demandes) : raison « Volée, plainte reçue » (150 €, 140 € sur la box). Lien : [Ouvrir les commandes](#commandes)
4. Si elle réapparaît : sur sa page, menu ⋮ « Retrouvée ». Elle ne se déverrouille pas à distance : remettez-la à zéro et réinstallez-la.

## Paiement refusé (prélèvement SEPA ou carte)

1. Repérez la famille. L'accueil l'affiche dans « À faire » : « en retard de paiement », avec la date de mise en pause. Pendant 7 jours, tout marche encore ; ensuite la tablette affiche « Papote se repose un moment ». Lien : [Ouvrir l'accueil](#accueil)
2. Appelez la famille. Elle règle dans l'appli famille : Réglages, « Mon profil », partie « Abonnement », « Régler » (ou change de carte ou de compte dans « Factures et résiliation », « Changer de moyen de paiement »). Tout repart dès que le paiement passe. Son numéro est dans la liste des clients. Lien : [Ouvrir les clients](#clients/liste)
3. Toujours rien ? Regardez le paiement dans Stripe (refus, contestation). Après 30 jours de pause, l'accueil vous propose de demander le retour de la tablette (« Arrêter l'abonnement » sur la commande). Liens : [Ouvrir Stripe](https://dashboard.stripe.com), [Voir les factures](#compta/factures)

## Mamie à l'hôpital (absence longue)

1. Demandez un justificatif. Un bulletin d'hospitalisation, envoyé par la famille (e-mail ou photo).
2. Notez les dates. Sur la commande, menu ⋮ « Noter une hospitalisation… », puis les dates d'entrée et de sortie, passées ou non. Un mois qui compte plus de 2 semaines d'hospitalisation n'est pas dû (le premier et le dernier compris) : pas encore prélevé, il ne le sera pas ; déjà prélevé, il est remboursé. L'admin vous montre le résultat avant de noter. Plus d'alerte « ne répond plus » jusqu'à la sortie ; la famille reçoit un e-mail. La tablette continue de marcher. Lien : [Ouvrir les commandes](#commandes)
3. Au retour. À la date choisie, les prélèvements reprennent seuls. Retour plus tôt : menu ⋮ « Reprendre les prélèvements » sur la commande. Lien : [Ouvrir les commandes](#commandes)

## Panne Firebase ou Google (le service ne répond plus)

1. Vérifiez que la panne vient de Google. La page d'état de Firebase dit si un service est en panne et depuis quand. Si l'admin elle-même ne s'ouvre plus, c'est sans doute ça. Lien : [État de Firebase](https://status.firebase.google.com)
2. Ne touchez à rien. Pas de remise à zéro des tablettes pendant la panne. Si elle dure et que l'admin s'ouvre encore, prévenez toutes les familles d'un coup : Clients, « Prévenir » (un message dans l'appli et un e-mail). Il reste affiché jusqu'à « C'est réparé », et un e-mail vous le rappelle chaque matin. Si l'admin ne s'ouvre plus, cet envoi ne marche pas non plus : prévenez par téléphone ou depuis votre propre messagerie. Lien : [Prévenir les familles](#clients/prevenir)
3. Une fois revenu. Regardez l'accueil, puis la page de chaque tablette : « En ligne » doit redevenir récent. Une tablette toujours muette : « Redémarrer ». Liens : [Ouvrir l'accueil](#accueil), [Ouvrir les tablettes](#stock/tablettes)

## Carte SIM sans données ou forfait épuisé

1. Regardez la carte SIM. Sur sa page : « Utilisés depuis le … » dit si le Go du mois est épuisé, « Prochain renouvellement » dit quand il repart tout seul (forfait mensuel, rien à recharger). Une ligne « suspendue » se réactive chez l'opérateur. Lien : [Ouvrir les cartes SIM](#stock/sim)
2. Go épuisé avant la date ? Attendez le renouvellement, ou prenez des Go en plus dans l'espace client de l'opérateur. Forfait changé : notez les nouveaux Go sur la page de la carte. Lien : [Ouvrir les cartes SIM](#stock/sim)
3. Vérifiez la tablette. Sur sa page, « Actions », « Dépannage », puis « État complet maintenant » : la carte SIM et internet doivent revenir. Sinon, « Redémarrer ». Lien : [Ouvrir les tablettes](#stock/tablettes)

## Tablette cassée

1. Trouvez une tablette de rechange. Il en faut une « En stock » dans la liste des tablettes. Lien : [Ouvrir les tablettes](#stock/tablettes)
2. Remplacez-la. Sur la commande du client, menu ⋮ « Remplacer un élément du kit (cassé ou perdu)… », « la tablette », avec le motif (ex. écran cassé). L'étiquette d'envoi s'ouvre ; celle du retour part au client par e-mail. Sa carte SIM passe dans la nouvelle tablette. Vous pouvez aussi faire l'échange en main propre. Lien : [Ouvrir les commandes](#commandes)
3. Quand l'ancienne revient. L'accueil la suit (« remplacée, à récupérer »). Une fois revenue, sur sa page : menu ⋮ « Mettre à réparer », ou « Déclarer hors service » si elle est fichue. Lien : [Ouvrir les tablettes](#stock/tablettes)

## Autres écrans utiles

- Le guide lui-même : [Que faire si…](#aide)
- Une tablette précise : sa page #tablette/<id> (« En ligne », batterie, carte SIM, menu « Actions » : « Mettre à jour maintenant », « Canal des versions », « Redire Bonjour », « Redémarrer » ; « État complet maintenant », journal, écran figé et volumes sont dans « Dépannage » ; verrouiller, remettre à zéro et « tout couper » dans « Perdue ou volée »).
- Une carte SIM précise : sa page #sim/<id> (« Utilisés depuis le … », « Prochain renouvellement », jour où le forfait repart chaque mois).
- Une commande précise : sa page #commande/<id> (menu ⋮ : remplacer, pause hospitalisation, arrêter l'abonnement).
