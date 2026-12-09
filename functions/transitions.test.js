// Passe « états de transition » (09/12) : ce qui ne doit plus partir quand la famille est en train de partir.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const alertes = require('./alertes');
const regles = require('./abonnement');
const fiche = require('./fiche-chat');

test('deuil ou tablette renvoyée avant la date d’arrêt : plus d’alerte de tablette ni de relance', () => {
  assert.strictEqual(alertes.finEnCours({ fid: 'f', motif: 'deces' }), true);
  assert.strictEqual(alertes.finEnCours({ fid: 'f', restitution: { statut: 'attendue', anticipe: true } }), true);
  assert.strictEqual(alertes.finEnCours({ fid: 'f' }), false);
  assert.strictEqual(alertes.finEnCours({ fid: 'f', motif: 'deces', reprise: true }), false, 'abonnement repris');
  assert.strictEqual(alertes.finEnCours({ fid: 'f', motif: 'deces', restitution: { statut: 'annulee' } }), false);
  assert.strictEqual(alertes.finEnCours({ motif: 'deces' }), false, 'sans famille');
});

test('famillesEnPause : hospitalisation, deuil, retour demandé', async () => {
  const jeux = {
    'pause.jusqua': [{ fid: 'f-hopital' }],
    motif: [{ fid: 'f-deuil', motif: 'deces' }, { fid: 'f-repris', motif: 'deces', reprise: true }],
    'restitution.statut': [{ fid: 'f-retour', restitution: { statut: 'attendue' } }],
  };
  const db = { collection: () => ({ where: (champ) => ({ get: async () => ({ docs: jeux[champ].map((c) => ({ data: () => c, get: (k) => c[k] })) }) }) }) };
  assert.deepStrictEqual([...(await alertes.famillesEnPause(db, Date.now()))].sort(), ['f-deuil', 'f-hopital', 'f-retour']);
});

test('arrêt demandé : plus de rappel d’installation ni de « première photo »', () => {
  assert.strictEqual(regles.finDemandee({ expedition: 'envoyee' }), false);
  assert.strictEqual(regles.finDemandee({ resiliationLe: null }), false);
  assert.strictEqual(regles.finDemandee({ resiliationLe: { toMillis: () => 1 } }), true);
  assert.strictEqual(regles.finDemandee({ motif: 'deces' }), true);
  assert.strictEqual(regles.finDemandee({ retractation: { le: 1 } }), true);
  assert.strictEqual(regles.finDemandee({ restitution: { statut: 'attendue' } }), true);
  assert.strictEqual(regles.finDemandee({ restitution: { statut: 'annulee' } }), false, 'abonnement repris');
});

test('chat : le retour de la tablette avec les vrais états', () => {
  const { lignesCommande } = fiche._test;
  const ligne = (restitution) => lignesCommande({ expedition: 'envoyee', recuLe: 1e12, restitution }, 2e12).find((l) => l.startsWith('Retour')) || null;
  assert.match(ligne({ statut: 'rendue' }), /bien reçue par Papote\.$/);
  assert.match(ligne({ statut: 'a-recuperer' }), /à rendre à Papote/);
  assert.match(ligne({ statut: 'attendue', qr: true }), /QR code de retour déjà créé.*Je renvoie la tablette/);
  assert.strictEqual(ligne({ statut: 'annulee' }), null);
});

test('« ne répond plus » : pas de Wi-Fi dans le texte pour une tablette sur carte SIM', () => {
  assert.match(alertes.message('silence', 'Mamie Emma', null, true).texte, /chargeur/);
  assert.match(alertes.message('silence', 'Mamie Emma', null, false).texte, /Wi-Fi/);
});
