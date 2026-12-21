// Fausses fiches du compte (même forme que functions/fiche-chat.js resumeFamille) jointes aux questions posées
// « depuis l'appli ». Aucune vraie donnée.
'use strict';
const base = [
  'Personne qui écrit : responsable de la famille (a commandé et paie).',
  'Nom donné à la tablette : « Mamie Jeanne ».',
];
const fin = [
  'Commande : tablette reçue et installée le 2 décembre.',
  'Famille : 6 proches dans l’appli.',
  'Écran éteint la nuit : de 22 h à 7 h.',
];
const abo = 'Abonnement : actif, prochain prélèvement le 2 janvier.';
const sim = (mo) => `Carte SIM de la tablette : active, internet consommé depuis le début du forfait en cours : ${mo} Mo sur 1000 Mo, forfait renouvelé tout seul le 2 janvier.`;
const f = (...l) => l.join('\n');
module.exports = {
  enLigne: f(...base, 'Tablette : en ligne (dernier signe de vie il y a 2 min) ; sur la carte SIM (Orange, signal 3 sur 4) ; batterie 100 %, branchée ; quelqu’un vu devant l’écran il y a 25 min ; écran touché il y a 3 h ; version 2.99.145.', abo, sim(180), ...fin),
  horsLigne: f(...base, 'Tablette : hors ligne depuis 6 h (dernier signe de vie le lundi 21 décembre à 4 h 02) ; sur la carte SIM (Orange, signal 1 sur 4) ; batterie 0 %, débranchée depuis 2 j ; version 2.99.145.', abo, sim(240), ...fin),
  batterieFaible: f(...base, 'Tablette : en ligne (dernier signe de vie il y a 1 min) ; sur la carte SIM (Orange, signal 4 sur 4) ; batterie 14 %, débranchée depuis 5 h ; quelqu’un vu devant l’écran il y a 2 h ; version 2.99.145.', abo, sim(300), ...fin),
  forfaitMoitie: f(...base, 'Tablette : en ligne (dernier signe de vie il y a 3 min) ; sur la carte SIM (Orange, signal 3 sur 4) ; batterie 96 %, branchée ; version 2.99.145.', abo, sim(560), ...fin),
  membre: f('Personne qui écrit : proche (membre de la famille, pas responsable).', 'Nom donné à la tablette : « Papi Louis ».', 'Tablette : en ligne (dernier signe de vie il y a 4 min) ; sur la carte SIM (Orange, signal 3 sur 4) ; batterie 88 %, branchée ; version 2.99.145.', 'Abonnement : actif.', 'Famille : 4 proches dans l’appli.', 'Écran éteint la nuit : de 22 h à 7 h.'),
  impaye: f(...base, 'Tablette : en ligne (dernier signe de vie il y a 5 min) ; sur la carte SIM (Orange, signal 3 sur 4) ; batterie 100 %, branchée ; version 2.99.145.', 'Abonnement : paiement en retard, la tablette se mettra en pause le jeudi 24 décembre si rien n’est réglé.', sim(150), ...fin),
};
