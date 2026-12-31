// « Plus que 2 tablettes disponibles » (Tanguy, 29/12) : quand l'annoncer (stock.js) et la phrase (vitrine/stock-restant.js).
const test = require('node:test');
const assert = require('node:assert');
const { phraseStock } = require('../vitrine/stock-restant.js');
const { detail, resteAAnnoncer } = require('./stock');

const annonce = (n, repere, plus) => resteAAnnoncer({ n, enPaiement: 0, pasEnVente: 0, ...plus }, repere);
// Le plus grand nombre restant qui déclenche la phrase, pour un réassort donné (0 : jamais).
const seuil = (repere) => { let k = 0; while (annonce(k + 1, repere)) k++; return k; };

test('moins de 10 % sous 50 tablettes, moins de 5 % sous 100, moins de 2 % ensuite, comptés sur le dernier réassort', () => {
  const attendu = { 1: 0, 5: 0, 10: 0, 11: 1, 20: 1, 21: 2, 30: 2, 49: 4, 50: 2, 80: 3, 99: 4, 100: 1, 150: 2, 200: 3, 500: 9 };
  for (const [repere, k] of Object.entries(attendu)) assert.strictEqual(seuil(Number(repere)), k, `réassort de ${repere}`);
});

test('jamais une fausse rareté', () => {
  assert.strictEqual(annonce(2, 30), 2);
  assert.strictEqual(annonce(0, 30), null, 'plus rien : « Être prévenu » prend le relais');
  assert.strictEqual(annonce(2, undefined), null, 'aucun réassort noté');
  assert.strictEqual(annonce(1, 30, { enPaiement: 1 }), 1, 'encore peu même si le paiement échoue');
  assert.strictEqual(annonce(1, 30, { enPaiement: 2 }), null, 'il en resterait 3 si les paiements échouaient');
  assert.strictEqual(annonce(1, 30, { pasEnVente: 5 }), null, 'cinq autres sont là, pas encore mises en vente');
});

test('le détail du stock : paiements en cours et tablettes pas encore en vente comptés à part', () => {
  const stock = [{ etat: 'preparee' }, { etat: 'en-stock', enVente: true }, { etat: 'en-stock', enVente: false }, { etat: 'preparee', enVente: false, essai: true },
    { etat: 'preparee', enVente: false, fid: 'F' }, { etat: 'preparee', enVente: false, commande: 'a' }];
  assert.deepStrictEqual(detail({ stock, commandes: [{ id: 'a', expedition: 'a-preparer' }], reservations: [{ expireLe: 2 }, { expireLe: 2, bloque: false }], maintenant: 1 }),
    { n: 1, enPaiement: 1, pasEnVente: 1 });
});

test('la phrase', () => {
  assert.strictEqual(phraseStock({ disponible: true, reste: 4, bientot: false }), 'Plus que 4 tablettes disponibles.');
  assert.strictEqual(phraseStock({ disponible: true, reste: 2, bientot: true }), 'Plus que 2 tablettes disponibles. Les suivantes arrivent bientôt.');
  assert.strictEqual(phraseStock({ disponible: true, reste: 1 }), 'Dernière tablette disponible.');
  for (const d of [null, {}, { disponible: true }, { disponible: false, reste: 0 }, { disponible: true, sienne: true, reste: 1 }]) assert.strictEqual(phraseStock(d), '');
});
