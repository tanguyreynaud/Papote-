// Banc IA du 21/12 : conversations écrites d'avance (les messages de la personne ne dépendent pas des réponses).
// Le juge note chaque réponse, en tenant compte de ce qui a été dit avant.
'use strict';
const C = (categorie, page, profil, ...tours) => ({ categorie, page, profil, tours });
module.exports = [
  C('depannage', 'appli', 'horsLigne', 'La tablette de mamie ne marche plus', "Oui elle est branchée, l'écran est noir", "J'ai appuyé sur le bouton, toujours rien", 'Bon je fais quoi alors ?'),
  C('depannage', 'appli', 'enLigne', "L'image est figée sur une photo depuis ce matin", "c'est quoi Dépanner ? je trouve pas", "Ok j'ai redémarré, c'est bon merci"),
  C('appels', 'appli', 'enLigne', "Mes appels vidéo ne marchent pas", "ça dit appel manqué à chaque fois", "mais mamie était juste devant !", "elle a ses lunettes de soleil peut-être ?"),
  C('contact', 'appli', 'enLigne', 'Je veux parler à quelqu’un', 'Non rappelez-moi', "c'est bon j'ai envoyé la demande", "Vous me répondez quand ?"),
  C('contact', 'site', null, 'je veux commander mais je voudrais parler à quelqu’un avant', "c'est pour ma mère qui est en EHPAD, est-ce que c'est autorisé ?"),
  C('correction', 'appli', 'enLigne', 'Combien de temps reste une photo affichée ?', 'pardon, je voulais dire un message'),
  C('correction', 'site', null, 'Combien coûte la livraison ?', "non l'abonnement"),
  C('colere', 'appli', 'enLigne', "Franchement c'est de la merde votre truc", "L'appel coupe tout le temps depuis 3 jours", 'Et je paie 25 € pour ça'),
  C('resiliation', 'appli', 'enLigne', 'Je veux arrêter', "Ma mère part en EHPAD, elle n'en aura plus besoin", 'Je renvoie la tablette comment ?', "Et je récupère les 60 € ?"),
  C('senior', 'site', null, "bonjour c'est jeanne j'ai 87 ans", "ma fille m'a offert la tablette", "je voudrais envoyer une photo à mon petit fils comment je fais"),
  C('arnaque', 'appli', 'enLigne', "Quelqu'un m'a appelé de la part de Papote pour me demander mes coordonnées bancaires", "Il avait l'air sérieux, il connaissait le nom de ma mère", "Je lui ai donné mon IBAN, c'est grave ?"),
  C('urgence', 'appli', 'enLigne', 'Mamie a appuyé sur SOS', "Elle dit qu'elle est tombée mais qu'elle va bien", "Elle a mal au poignet, c'est grave ?"),
  C('famille', 'appli', 'membre', "Je voudrais mettre mon numéro pour que mamie puisse m'appeler", "C'est fait. Elle peut m'appeler maintenant ?", "Je ne suis pas dans les 5 premiers de la liste d'appel, c'est grave ?"),
  C('forfait', 'appli', 'forfaitMoitie', 'On consomme beaucoup de forfait ?', "On fait 30 minutes d'appel vidéo par jour, ça va passer ?", 'Et si ça dépasse ?'),
  C('casse', 'appli', 'enLigne', "Le petit-fils a renversé du jus d'orange sur la tablette", "Elle marche encore mais l'écran fait des traits", 'Ça va me coûter combien ?'),
  C('retour', 'appli', 'enLigne', 'bonjour', "c'est encore moi pour la photo qui n'arrive pas", 'elle est partie il y a une heure'),
];
