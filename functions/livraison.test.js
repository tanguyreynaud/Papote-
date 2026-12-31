const test = require('node:test');
const assert = require('node:assert');
const l = require('./livraison');

const JOUR = 24 * 60 * 60 * 1000;
const T0 = Date.UTC(2026, 9, 9);

test('point relais choisi sur le site', () => {
  const r = l.relaisDepuisRequete({ relais: '012345', rnom: ' Tabac  du Port ', radr: '2 rue Neuve', rcp: '64200', rville: 'Biarritz', rpays: 'fr' });
  assert.deepStrictEqual(r, { id: '012345', nom: 'Tabac du Port', adresse: '2 rue Neuve', cp: '64200', ville: 'Biarritz', pays: 'FR' });
  assert.strictEqual(l.relaisDepuisRequete({ relais: '012345', rnom: 'X', rcp: '1000', rville: 'Genève', rpays: 'CH' }), null);
  // France seulement depuis l'offre unique : la carte SIM est française.
  assert.strictEqual(l.relaisDepuisRequete({ relais: '012345', rnom: 'X', rcp: '1000', rville: 'Bruxelles', rpays: 'BE' }), null);
  assert.strictEqual(l.relaisDepuisRequete({ relais: '012345', rnom: 'X', rcp: '1009', rville: 'Luxembourg', rpays: 'LU' }), null);
  assert.strictEqual(l.relaisDepuisRequete({ relais: '01 2"', rnom: 'X', rcp: '1', rville: 'Y' }), null);
  assert.strictEqual(l.relaisDepuisRequete({}), null);
  const d = l.relaisDepuisRequete({ relais: '012345', rnom: 'Tabac', rcp: '64200', rville: 'Biarritz', rdest: ' Jeanne  Martin ' });
  assert.strictEqual(d.destinataire, 'Jeanne Martin');
  assert.strictEqual(l.relaisDepuisMeta(l.relaisVersMeta(d)).destinataire, 'Jeanne Martin');
});

test('aller-retour par les métadonnées Stripe', () => {
  const r = { id: '012345', nom: 'Tabac', adresse: '', cp: '64200', ville: 'Biarritz', pays: 'FR' };
  const m = l.relaisDepuisMeta(l.relaisVersMeta(r));
  assert.strictEqual(m.transporteur, 'mondial-relay');
  assert.strictEqual(m.id, '012345');
  assert.strictEqual(m.adresse, null);
  assert.strictEqual(l.relaisDepuisMeta({ formule: 'wifi' }), null);
});

test('numéro de suivi', () => {
  assert.strictEqual(l.normaliserSuivi(' 1234 5678 '), '12345678');
  assert.strictEqual(l.normaliserSuivi('12'), null);
  assert.strictEqual(l.normaliserSuivi('12<34567'), null);
  assert.strictEqual(l.lienSuivi('12345678', '64200'),
    'https://www.mondialrelay.fr/suivi-de-colis/?numeroExpedition=12345678&codePostal=64200');
});

test('rappels de jumelage à J+5 puis J+12', () => {
  assert.strictEqual(l.rappelDu(T0, 0, T0 + 4 * JOUR), null);
  assert.strictEqual(l.rappelDu(T0, 0, T0 + 5 * JOUR), 1);
  assert.strictEqual(l.rappelDu(T0, 1, T0 + 6 * JOUR), null);
  assert.strictEqual(l.rappelDu(T0, 1, T0 + 12 * JOUR), 2);
  assert.strictEqual(l.rappelDu(T0, 2, T0 + 40 * JOUR), null);
  assert.strictEqual(l.rappelDu(null, 0, T0), null);
  assert.strictEqual(l.alerteDue(T0, T0 + 20 * JOUR), true);
  assert.strictEqual(l.alerteDue(T0, T0 + 19 * JOUR), false);
});

// M0 (Tanguy 12/11) : la tablette dit « Papote est prévenu » ; l'alerte part 48 h après son arrivée, quelle qu'elle soit.
test('arrivée de la tablette : colis retiré, remise en main propre, colis sans suivi Sendcloud', () => {
  assert.deepStrictEqual(l.arriveeTablette({ preparation: { recuLe: T0 }, envoyeeLe: T0 - JOUR }), { le: T0, comment: 'retrait' });
  assert.deepStrictEqual(l.arriveeTablette({ remise: 'main-propre', preparation: { recuLe: { toMillis: () => T0 } } }), { le: T0, comment: 'main-propre' });
  // Étiquette Sendcloud, colis pas encore retiré : pas chez la personne.
  assert.strictEqual(l.arriveeTablette({ envoyeeLe: T0, etiquettes: { aller: { colis: 42 } } }), null);
  // N° de suivi tapé à la main : personne ne note le retrait, arrivée comptée à l'envoi + 3 jours ouvrés (09/12).
  const lundi = Date.parse('2026-12-07T14:00:00+01:00');
  assert.deepStrictEqual(l.arriveeTablette({ envoyeeLe: { toMillis: () => lundi } }), { le: lundi + 3 * JOUR, comment: 'estimee' });
  // Parti le mercredi 23 décembre : Noël et le week-end ne comptent pas, arrivée comptée le mardi 29.
  const noel = Date.parse('2026-12-23T14:00:00+01:00');
  assert.deepStrictEqual(l.arriveeTablette({ envoyeeLe: noel }), { le: noel + 6 * JOUR, comment: 'estimee' });
  assert.strictEqual(l.arriveeTablette({ expedition: 'a-preparer' }), null);
  assert.strictEqual(l.arriveeTablette(null), null);
});

test('alerte « pas encore connectée » : délai réglé à un seul endroit (48 h), texte selon l\'arrivée', () => {
  assert.strictEqual(l.ALERTE_CONNEXION_JOURS, 2);
  assert.strictEqual(l.delaiConnexion(), '48 h');
  assert.strictEqual(l.alerteConnexionDue(T0, T0 + 2 * JOUR - 1), false);
  assert.strictEqual(l.alerteConnexionDue(T0, T0 + 2 * JOUR), true);
  const c = { nom: 'Paul Martin', id: 'sub_1' };
  const retrait = l.alerteConnexion(c, 'retrait');
  assert.strictEqual(retrait.titre, 'Tablette non connectée, colis retiré il y a 48 h : Paul Martin');
  assert.match(retrait.detail.join(' '), /^Appelez le client.*Colis retiré il y a 48 h : .*près d'une fenêtre/);
  assert.strictEqual(retrait.aFaire, 'Tablette de Paul Martin pas encore connectée, colis retiré : appeler le client');
  const main = l.alerteConnexion(c, 'main-propre');
  assert.strictEqual(main.titre, 'Tablette non connectée, remise en main propre il y a 48 h : Paul Martin');
  assert.match(main.detail[1], /^Remise en main propre il y a 48 h : la tablette n'est toujours pas entrée/);
  const estimee = l.alerteConnexion({ email: 'p@x.fr', envoyeeLe: Date.parse('2026-12-01T10:00:00+01:00') }, 'estimee');
  assert.strictEqual(estimee.titre, 'Tablette non connectée, colis parti sans suivi le 1er décembre : p@x.fr');
  assert.match(estimee.detail[1], /^Colis parti le 1er décembre sans suivi Sendcloud \(compté arrivé 3 jours ouvrés après l'envoi\)/);
  assert.match(estimee.aFaire, /colis parti sans suivi : appeler le client/);
});

test('ouLivree : main propre, point relais ou adresse', () => {
  const { ouLivree } = require('./livraison');
  assert.equal(ouLivree({ remise: 'main-propre', livraison: { transporteur: 'mondial-relay' } }), 'main-propre');
  assert.equal(ouLivree({ livraison: { transporteur: 'mondial-relay' } }), 'relais');
  assert.equal(ouLivree({ livraison: { adresse: '12 rue des Lilas' } }), 'adresse');
  assert.equal(ouLivree(null), 'adresse');
});

test('rappel d\'installation : suit l\'étape du colis au point relais (Tanguy, 31/12)', () => {
  const { colisAuRappel } = require('./livraison');
  const J = 864e5; const T = Date.UTC(2027, 2, 20);
  const c = (etape, jours = 5, plus = {}) => ({ envoyeeLe: T - jours * J, livraison: { transporteur: 'mondial-relay', id: '1', nom: 'Tabac', adresse: '4 rue', cp: '69003', ville: 'Lyon' }, etiquettes: { aller: { colis: 7, etape, ...(plus.aller || {}) } }, ...plus.commande });
  assert.strictEqual(colisAuRappel(c('Awaiting customer pickup'), T), 'attend');
  assert.strictEqual(colisAuRappel(c('Parcel en route'), T), 'patienter', 'encore en route : pas de rappel');
  assert.strictEqual(colisAuRappel(c('Parcel en route', 12), T), null, 'suivi muet depuis 12 jours : le rappel part, sans rien affirmer');
  assert.strictEqual(colisAuRappel(c('Returned to sender', 13, { aller: { retourExpediteur: true } }), T), 'patienter', 'reparti vers Papote');
  assert.strictEqual(colisAuRappel(c(null), T), null, 'pas de suivi');
  assert.strictEqual(colisAuRappel(c('Awaiting customer pickup', 5, { commande: { preparation: { recuLe: T - J } } }), T), null, 'déjà retiré');
  const tard = { commande: { rappels: 1, dernierRappelLe: T - J } };
  assert.strictEqual(colisAuRappel(c('Awaiting customer pickup', 12, tard), T), 'patienter', 'pas deux e-mails deux jours de suite');
});
