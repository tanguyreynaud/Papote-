// Forfait lu pour chaque carte (Tanguy, 23/12) : 5 Go, 1 Go, inconnu, sans limite. Même tableau que
// tests/forfait.test.mjs de l'appli (dlattc) : les deux côtés disent la même durée.
const test = require('node:test');
const assert = require('node:assert');
const f = require('./forfait-sim');

test('taille du forfait : celle de la carte, 1 Go quand elle n\'est pas notée', () => {
  assert.strictEqual(f.moForfait({ go: 5 }), 5000);
  assert.strictEqual(f.moForfait({ go: 0.5 }), 500);
  assert.strictEqual(f.moForfait({ go: 0 }), 0);
  for (const l of [null, undefined, {}, { go: null }, { go: -1 }, { go: NaN }, { go: '5' }]) assert.strictEqual(f.moForfait(l), 1000);
});

test('durée d\'appel vidéo par mois : suit la taille, 1 Go inchangé, jamais arrondie au-dessus', () => {
  const durees = (mo) => ['tresNette', 'nette', 'econome'].map((q) => f.dureeTexte(f.minutesVisio(mo, q)));
  assert.deepStrictEqual(durees(1000), ['2 h 30', '3 h', '3 h 30']);
  assert.deepStrictEqual(durees(5000), ['12 h 30', '15 h', '17 h 30']);
  assert.deepStrictEqual(durees(500), ['1 h', '1 h 30', '1 h 30']);
  assert.strictEqual(f.minutesVisio(0), null);
  assert.strictEqual(f.goTexte(5000), '5 Go');
  assert.strictEqual(f.goTexte(500), '500 Mo');
});
