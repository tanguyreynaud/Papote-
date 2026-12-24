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
  assert.deepStrictEqual(durees(5000), ['9 h', '10 h 30', '12 h 30']);
  assert.deepStrictEqual(durees(500), ['1 h', '1 h 30', '1 h 30']);
  assert.strictEqual(f.minutesVisio(0), null);
  assert.strictEqual(f.goTexte(5000), '5 Go');
  assert.strictEqual(f.goTexte(500), '500 Mo');
});

test('qualité des appels : le choix suit la taille de la carte, « Nette » au départ, 1 Go inchangé (24/12)', () => {
  const v = f.visioPourForfait;
  const k = (reception, envoi) => ({ reception, envoi });
  // 1 Go ou inconnu : rien au départ, choix gardés.
  assert.strictEqual(v(1000, null), null);
  assert.deepStrictEqual(v(1000, { mo: 1000, visio: k(400, 160) }), k(400, 160));
  assert.deepStrictEqual(v(1000, { visio: k(275, 120) }), k(275, 120));
  // 5 Go : « Nette » posée, choix gardés, rien ne bouge le lendemain.
  assert.deepStrictEqual(v(5000, null), k(500, 200));
  assert.deepStrictEqual(v(5000, { mo: 5000 }), k(500, 200));
  for (const x of [k(700, 250), k(500, 200), k(400, 160)]) assert.deepStrictEqual(v(5000, { mo: 5000, visio: x }), x);
  // 1 Go -> 5 Go -> 1 Go : même choix, image de la nouvelle taille.
  for (const [petit, grand] of [[k(400, 160), k(700, 250)], [undefined, k(500, 200)], [k(275, 120), k(400, 160)]]) {
    assert.deepStrictEqual(v(5000, { mo: 1000, visio: petit }), grand);
    assert.deepStrictEqual(v(1000, { mo: 5000, visio: grand }), petit || null);
  }
  // Réglage d'essai de Papote : jamais touché.
  assert.deepStrictEqual(v(5000, { mo: 1000, visio: k(350, 100) }), k(350, 100));
  assert.ok(f.grandForfait(0) && !f.grandForfait(4999) && !f.grandForfait(undefined));
});
