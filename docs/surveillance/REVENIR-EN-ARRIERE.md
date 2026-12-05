# Une publication casse quelque chose : revenir en arrière

Règle : **d'abord remettre ce qui marchait, ensuite chercher**. Rien ici n'efface de données : on remet seulement
l'ancien code en ligne. Les données des familles (photos, messages, fiches) ne bougent pas.

## Le plus rapide : par la console (2 minutes, sans attendre les essais)

**L'appli des familles ou l'admin cassée** (page blanche, bouton qui ne marche plus) :
1. https://console.firebase.google.com/project/papote-famille/hosting
2. « Historique des versions », sur la ligne d'avant la dernière : ⋮ > **Restaurer**.
3. Les familles ont l'ancienne appli au prochain chargement (fermer et rouvrir l'appli).

**Une fonction du serveur cassée** (paiement, invitation, appel, chat qui ne répond plus) :
1. https://console.cloud.google.com/run?project=papote-famille, puis le nom de la fonction (en minuscules).
2. Onglet « Révisions », « Gérer le trafic » : 100 % sur la révision d'avant. Enregistrer.
3. À refaire pour chaque fonction touchée. Le journal de la publication (GitHub > Actions > Publier) liste celles
   qui ont changé.

## Le plus complet : par le bouton Publier (30 à 60 minutes)

GitHub > Actions > **Publier** > Run workflow :
- « Que publier » : `tout` (ou seulement la partie cassée) ;
- « Quelle version » : **`la précédente (revenir en arrière)`** ;
- puis « Approve and deploy », comme d'habitude.

Il republie exactement ce qui était en ligne avant la dernière publication (étiquettes `publie/avant-main` et
`publie/avant-admin`, notées à chaque publication depuis le 04/12). Le relancer ne recule pas plus loin.

Limite : si la dernière publication a **ajouté** une fonction, Firebase refuse de la supprimer sans accord et la
publication s'arrête (c'est voulu : jamais de `--force`). Dans ce cas, garder la console (au-dessus) ou demander à
Gestion d'annuler le changement sur main et de republier « la dernière ».

## La tablette

La tablette prend ses mises à jour sur son canal. Android refuse d'installer une version plus ancienne : pour
revenir en arrière, le fil « tablette » reconstruit l'ancien code avec un numéro de version plus grand et le publie
sur le canal ; la tablette le reprend à sa prochaine vérification. Rien à faire chez Mamie.

## Ensuite

1. Dire à Claude ce qui a cassé (capture ou phrase), dans le fil Gestion.
2. Le correctif repasse par les essais et une publication normale (« la dernière »).
3. La carte « État de Papote » de l'admin doit redevenir verte.
