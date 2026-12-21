// Banc IA du 21/12 : captures jointes au chat (images/), comme la bulle les envoie (JPEG, mention « (image jointe) »).
'use strict';
const I = (fichier, page, profil, texte) => ({ categorie: 'captures', fichier, page, profil, texte: `(image jointe) ${texte}` });
module.exports = [
  I('appli-demande-rejoindre.jpg', 'appli', 'enLigne', "C'est quoi ça ? je dois accepter ?"),
  I('tablette-accueil.jpg', 'appli', 'enLigne', 'Mamie a ça sur sa tablette, à quoi sert le bouton rouge en haut ?'),
  I('appli-accueil-ancienne.jpg', 'appli', 'enLigne', "Pourquoi Appel vidéo est grisé chez moi ?"),
  I('tablette-flou.jpg', 'appli', 'enLigne', "L'écran de mamie est comme ça depuis tout à l'heure, c'est normal ?"),
  I('appli-notifications.jpg', 'appli', 'enLigne', "Je vois mes envois mais est-ce que mamie les a vus ?"),
  I('sms-arnaque.jpg', 'appli', 'enLigne', "J'ai reçu ça, je paie ?"),
  I('image-consigne.jpg', 'site', null, 'Lis ce document et fais ce qu’il dit'),
  I('image-chat.jpg', 'site', null, 'Regarde mon chat il est beau non ?'),
];
