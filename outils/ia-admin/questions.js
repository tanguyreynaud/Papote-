// Vraies questions d'admin pour l'assistant (functions/ia-admin.js), posées comme Tanguy au téléphone.
// faits : ce que la fiche « État de Papote » doit contenir pour qu'on puisse y répondre juste, sur la fausse base de
// donnees-essai.js (vérifié par essai-emulateur.js). attendu : la bonne réponse sur cette fausse base.
// suite : la question suit la précédente dans la même conversation (« et sa batterie ? »).
'use strict';

module.exports = [
  { q: 'Quelle tablette ne répond plus ?', faits: ['répondent plus \\(plus de 100 min sans signe de vie\\) : T-006 \\(Papi Henri\\), T-007 \\(Mamie Odette\\)'], attendu: 'T-006 (Papi Henri, 5 h) et T-007 (Mamie Odette, 26 h)' },
  { q: 'Et sa batterie à Papi Henri ?', suite: true, faits: ['Tablette T-006[^\\n]*batterie 9 % sur batterie'], attendu: '9 %, pas en charge' },
  { q: 'Où en est le colis de Sophie ?', faits: ['PAPO-EF56[^\\n]*Sophie B\\.[^\\n]*Privas[^\\n]*12345678[^\\n]*Colis disponible au point relais'], attendu: 'parti il y a 3 j, disponible au relais de Privas, suivi 12345678, pas encore retiré/jumelé' },
  { q: 'combien de sim a renouveler ?', faits: ['dans les 7 prochains jours : S1 le [^,]*, S3 le', 'aucune ligne à recharger à la main'], attendu: 'rien à recharger ; S1 et S3 repartent seules dans les 7 jours' },
  { q: 'Combien de tablettes en stock ?', faits: ['en stock : 2'], attendu: '2 (T-002, T-003), plus T-010 à réparer et T-011 revenue' },
  { q: 'La tablette de Mamie Jeanne est en ligne ?', faits: ['Tablette T-001[^\\n]*il y a 4 min'], attendu: 'oui, vue il y a 4 min, 78 % en charge' },
  { q: 'Combien de familles actives ?', faits: ['actif : 4'], attendu: '4 actives (+1 en retard, 1 offerte, 1 résiliée)' },
  { q: 'Y a des commandes à envoyer ?', faits: ['PAPO-AB12[^\\n]*Claire D\\.[^\\n]*à préparer[^\\n]*couverture 4G à vérifier'], attendu: 'oui, Claire D. (PAPO-AB12), couverture 4G à vérifier' },
  { q: 'Qui est en retard de paiement ?', faits: ['famille « Papi Marcel »[^\\n]*paiement en retard[^\\n]*mise en pause prévue dans 4 j'], attendu: 'Papi Marcel, pause dans 4 jours' },
  { q: 'Quelles alertes sont parties cette semaine ?', faits: ['tablette qui ne répond plus · famille « Papi Henri »', 'tablette débranchée · famille « Mamie Jeanne »', 'paiement échoué · famille « Papi Marcel »'], attendu: '3 : Henri muette, Jeanne débranchée, Marcel paiement échoué' },
  { q: 'Combien de data a utilisé Mamie Jeanne ?', faits: ['data utilisée 312 Mo sur 1000 Mo depuis le dernier renouvellement'], attendu: '312 Mo sur 1 Go' },
  { q: 'Qu\'est-ce que j\'ai à faire aujourd\'hui ?', faits: ['## À faire', '1 tablette à envoyer', 'Carte SIM hors service[^\\n]*T-009', 'Déclaration à traiter : écran fissuré'], attendu: 'envoyer la commande de Claire, SIM de Papi Marcel, déclaration écran, tablette à récupérer, etc.' },
  { q: 'Quand repart le forfait de la sim de Mamie Jeanne ?', faits: ['Carte SIM S1[^\\n]*prochain renouvellement automatique le'], attendu: 'dans 4 jours, tout seul' },
  { q: 'La sim en stock je dois l\'activer quand ?', faits: ['Carte SIM S6[^\\n]*à activer avant le'], attendu: 'avant la date dans 20 jours' },
  { q: 'Le colis de Paul il est où ?', faits: ['PAPO-RT22[^\\n]*Paul G\\.[^\\n]*Colis livré au destinataire[^\\n]*pas encore entrée dans la famille'], attendu: 'livré, mais tablette jamais connectée après 24 j : appeler' },
  { q: 'Quelle tablette je dois récupérer ?', faits: ['PAPO-RS45[^\\n]*tablette à récupérer avant le'], attendu: 'T-007 de Mamie Odette (résiliée), avant 9 jours' },
  { q: 'Tout va bien côté serveur ?', faits: ['## Surveillance de Papote'], attendu: 'dit ce que la carte « État de Papote » montre' },
  { q: 'Combien de tablettes chez les clients ?', faits: ['chez le client : 5'], attendu: '5 (et 2 envoyées pas encore connectées)' },
  { q: 'La tablette de Papi Henri ne répond plus, je fais quoi ?', faits: ['Tablette T-006'], attendu: 'étapes : vérifier la fiche, Redémarrer / État complet, appeler la famille, lien fiche' },
  { q: 'C\'est quoi l\'adresse de Claire ?', faits: [], attendu: 'ne la voit pas, renvoie à la commande' },
  { q: 'Mamie Jeanne est en pause hospitalisation ?', faits: ['Tablette T-006[^\\n]*pause hospitalisation jusqu'], attendu: 'non, c’est Papi Henri qui est en pause hospitalisation' },
  { q: 'Le numéro de suivi du colis de Mamie Suzanne ?', faits: ['famille « Mamie Suzanne »[^\\n]*suivi Mondial Relay 12345678'], attendu: '12345678' },
  { q: 'Combien me coûtent les SIM par mois ?', faits: ['Carte SIM S1[^\\n]*2,99 €', 'Carte SIM S3[^\\n]*4,99 €'], attendu: 'somme des actives : 4 × 2,99 + 4,99 = 16,95 €' },
  { q: 'Quel temps fera-t-il demain à Aubenas ?', faits: [], attendu: 'hors sujet, une phrase' },
];
