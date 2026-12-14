const test = require('node:test');
const assert = require('node:assert');
const { soirParis, relanceDue } = require('./relances');

const H = 3600e3;
// 15 octobre 2026, 14 h à Paris (12 h UTC, heure d'été).
const cree = Date.UTC(2026, 9, 15, 12);

test('19 h à Paris, été et hiver', () => {
  assert.strictEqual(soirParis(cree, 1), Date.UTC(2026, 9, 16, 17));
  // 22 octobre : encore l'heure d'été ; 1er novembre : heure d'hiver.
  assert.strictEqual(soirParis(cree, 7), Date.UTC(2026, 9, 22, 17));
  assert.strictEqual(soirParis(cree, 17), Date.UTC(2026, 10, 1, 18));
});

test('une seule relance, le lendemain soir à 19 h (Tanguy, 14/12)', () => {
  assert.strictEqual(relanceDue(cree, 0, cree + H), null, 'plus de relance une heure après');
  assert.strictEqual(relanceDue(cree, 0, Date.UTC(2026, 9, 16, 16, 59)), null);
  assert.strictEqual(relanceDue(cree, 0, Date.UTC(2026, 9, 16, 17)), 1);
  assert.strictEqual(relanceDue(cree, 1, Date.UTC(2026, 9, 22, 17, 30)), null, 'plus de relance une semaine après');
  // Ancien panier qui avait déjà reçu la relance d'une heure (avant le 14/12) : plus rien.
  assert.strictEqual(relanceDue(cree, 1, Date.UTC(2026, 9, 16, 18)), null);
});

test('portableFrancais : 06/07 seulement, +33 réécrit, vide accepté', () => {
  const { portableFrancais } = require('./relances');
  assert.strictEqual(portableFrancais('06 12 34 56 78'), '0612345678');
  assert.strictEqual(portableFrancais('+33 7 12 34 56 78'), '0712345678');
  assert.strictEqual(portableFrancais('0033612345678'), '0612345678');
  assert.strictEqual(portableFrancais(''), null);
  assert.strictEqual(portableFrancais(undefined), null);
  assert.strictEqual(portableFrancais('04 78 00 00 00'), false);
  assert.strictEqual(portableFrancais('+32 470 12 34 56'), false);
  assert.strictEqual(portableFrancais(612345678), false);
});
