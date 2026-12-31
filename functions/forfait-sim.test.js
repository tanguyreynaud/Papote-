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
  const durees = (mo, belles) => ['tresNette', 'nette', 'econome'].map((q) => f.dureeTexte(f.minutesVisio(mo, q, belles)));
  assert.deepStrictEqual(durees(1000), ['2 h 30', '3 h', '3 h 30']);
  assert.deepStrictEqual(durees(5000, true), ['9 h', '10 h 30', '12 h 30']);
  assert.deepStrictEqual(durees(5000), ['12 h 30', '15 h', '17 h 30'], 'images d\'aujourd\'hui');
  assert.deepStrictEqual(durees(500), ['1 h', '1 h 30', '1 h 30']);
  assert.strictEqual(f.minutesVisio(0), null);
  assert.strictEqual(f.goTexte(5000), '5 Go');
  assert.strictEqual(f.goTexte(500), '500 Mo');
});

test('qualité des appels : le choix suit la taille de la carte, « Nette » au départ, 1 Go inchangé (24/12)', () => {
  const v = f.visioPourForfait;
  const k = (reception, envoi) => ({ reception, envoi });
  // Petites images : rien au départ, choix gardés.
  assert.strictEqual(v(false, null), null);
  assert.deepStrictEqual(v(false, { mo: 1000, visio: k(400, 160) }), k(400, 160));
  assert.deepStrictEqual(v(false, { visio: k(275, 120) }), k(275, 120));
  // Belles images : « Nette » posée, choix gardés, rien ne bouge le lendemain.
  assert.deepStrictEqual(v(true, null), k(500, 200));
  assert.deepStrictEqual(v(true, { mo: 5000, belles: true }), k(500, 200));
  for (const x of [k(700, 250), k(500, 200), k(400, 160)]) assert.deepStrictEqual(v(true, { mo: 5000, belles: true, visio: x }), x);
  // 1 Go -> 5 Go -> 1 Go : même choix, image de la nouvelle taille.
  for (const [petit, grand] of [[k(400, 160), k(700, 250)], [undefined, k(500, 200)], [k(275, 120), k(400, 160)]]) {
    assert.deepStrictEqual(v(true, { mo: 1000, visio: petit }), grand);
    assert.deepStrictEqual(v(false, { mo: 5000, belles: true, visio: grand }), petit || null);
  }
  // Réglage d'essai de Papote : jamais touché.
  assert.deepStrictEqual(v(true, { mo: 1000, visio: k(350, 100) }), k(350, 100));
  assert.ok(f.grandForfait(0) && !f.grandForfait(4999) && !f.grandForfait(undefined));
});

test('belles images : seulement la famille d\'essai, avec 5 Go et plus (31/12)', () => {
  for (const mo of [5000, 20000, 0]) assert.ok(f.bellesImages(mo, 'essai-t-004'));
  assert.ok(!f.bellesImages(1000, 'essai-t-004'));
  for (const mo of [5000, 20000, 0]) assert.ok(!f.bellesImages(mo, 'uneVraieFamille'));
});
