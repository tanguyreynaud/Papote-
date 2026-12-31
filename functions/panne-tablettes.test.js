// Panne de Papote : beaucoup de tablettes muettes en même temps (panne-tablettes.js).
const test = require('node:test');
const assert = require('node:assert');
const { tombeesEnsemble, decider, messagePanne, famillesQuilFaut, ATTENTE_MS, APRES_MESSAGE_MS } = require('./panne-tablettes');
const MIN = 60_000;
const H = 60 * MIN;
const t0 = Date.parse('2026-12-25T10:00:00Z');
const muettes = (n, ecart = MIN / 10) => Array.from({ length: n }, (_, i) => ({ cle: `t${i}`, fid: `f${i}`, vue: t0 + i * ecart }));
const vivantes = (n) => Array.from({ length: n }, (_, i) => `v${i}`);
// n familles muettes ensemble sur un parc de `total` familles : combien sont retenues ?
const retenues = (n, total) => tombeesEnsemble(muettes(n), vivantes(total - n)).size;

test('seuils de Tanguy (29/12) : rien sous 10 familles, la moitié jusqu\'à 100, un quart jusqu\'à 500, 10 % au-delà', () => {
  for (const total of [1, 2, 3, 9]) assert.strictEqual(retenues(total, total), 0, `${total} familles, toutes muettes : alerte habituelle`);
  for (const [total, faut] of [[10, 5], [11, 6], [50, 25], [100, 50], [101, 26], [200, 50], [500, 125], [501, 51], [1000, 100]]) {
    assert.strictEqual(famillesQuilFaut(total), faut, `parc de ${total}`);
    assert.strictEqual(retenues(faut - 1, total), 0, `${faut - 1} sur ${total} : chacune chez soi`);
    assert.strictEqual(retenues(faut, total), faut, `${faut} sur ${total} : panne`);
  }
});

test('groupe : on compte des familles, pas des tablettes', () => {
  assert.strictEqual(tombeesEnsemble(muettes(6).map((m) => ({ ...m, fid: 'f' })), vivantes(9)).size, 0);
});

test('groupe : muettes à des moments différents (plus de 2 h d\'écart), rien de commun', () => {
  assert.strictEqual(tombeesEnsemble(muettes(10, 2.5 * H), []).size, 0);
  const avecVieille = [...muettes(6), { cle: 'vieille', fid: 'v', vue: t0 - 5 * H }];
  const groupe = tombeesEnsemble(avecVieille, vivantes(3));
  assert.deepStrictEqual([groupe.size, groupe.has('vieille')], [6, false]);
});

test('suite : retenue, puis la panne dite une fois au bout d\'une heure, puis l\'alerte habituelle si elle reste muette', () => {
  let r = decider({ enPanne: true, retenue: null, maintenant: t0 });
  assert.strictEqual(r.action, 'retenir');
  r = decider({ enPanne: true, retenue: r.retenue, maintenant: t0 + ATTENTE_MS });
  assert.strictEqual(r.action, 'panne');
  r = decider({ enPanne: true, retenue: r.retenue, maintenant: t0 + 2 * ATTENTE_MS });
  assert.strictEqual(r.action, 'retenir', 'dite une seule fois');
  assert.strictEqual(decider({ enPanne: false, retenue: r.retenue, maintenant: t0 + 2.5 * ATTENTE_MS }).action, 'retenir', 'les autres reviennent : elle a encore le temps');
  assert.strictEqual(decider({ enPanne: false, retenue: r.retenue, maintenant: t0 + 3 * ATTENTE_MS }).action, 'alerter');
  assert.strictEqual(decider({ enPanne: false, retenue: null, maintenant: t0 }).action, 'alerter');
});

test('le groupe reste muet : l\'alerte habituelle part 3 h après le message, jamais bloquée sans fin', () => {
  const quand = {};
  let retenue = null;
  for (let m = t0; !quand.alerter && m < t0 + 72 * H; m += 5 * MIN) {
    const r = decider({ enPanne: true, retenue, maintenant: m });
    quand[r.action] ??= m - t0;
    retenue = r.retenue;
  }
  assert.deepStrictEqual([quand.panne, quand.alerter], [ATTENTE_MS, ATTENTE_MS + APRES_MESSAGE_MS]);
});

test('retenue le soir, message pas encore envoyé : à 8 h la panne est dite d\'abord ; fiche d\'avant le 29/12 (sans diteLe)', () => {
  const soir = { le: t0, vueLe: t0, dite: false, diteLe: null };
  assert.strictEqual(decider({ enPanne: true, retenue: soir, maintenant: t0 + 12 * H }).action, 'panne');
  const ancienne = { le: t0, vueLe: t0 + 3.5 * H, dite: true, diteLe: null };
  assert.strictEqual(decider({ enPanne: true, retenue: ancienne, maintenant: t0 + 3.9 * H }).action, 'retenir');
  assert.strictEqual(decider({ enPanne: true, retenue: ancienne, maintenant: t0 + 4 * H }).action, 'alerter');
});

test('message : ne met pas la tablette ni Mamie en cause', () => {
  const m = messagePanne('Mamie');
  assert.doesNotMatch(m.titre + m.texte, /branchée|Wi-Fi|ne répond plus/);
  assert.match(m.texte, /sans doute de Papote/);
});
