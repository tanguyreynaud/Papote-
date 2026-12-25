// Panne de Papote : beaucoup de tablettes muettes en même temps (panne-tablettes.js).
const test = require('node:test');
const assert = require('node:assert');
const { tombeesEnsemble, decider, messagePanne, ATTENTE_MS } = require('./panne-tablettes');
const MIN = 60_000;
const t0 = Date.parse('2026-12-25T10:00:00Z');
const muettes = (n, ecart = 10 * MIN) => Array.from({ length: n }, (_, i) => ({ cle: `t${i}`, fid: `f${i}`, vue: t0 + i * ecart }));

test('groupe : 3 familles et 10 % du parc, ou la moitié d\'un petit parc ; jamais une famille seule', () => {
  assert.strictEqual(tombeesEnsemble(muettes(3), 20).size, 3);
  assert.strictEqual(tombeesEnsemble(muettes(3), 100).size, 0, '3 sur 100 : chacune chez soi');
  assert.strictEqual(tombeesEnsemble(muettes(2), 3).size, 2);
  assert.strictEqual(tombeesEnsemble(muettes(2), 20).size, 0);
  assert.strictEqual(tombeesEnsemble(muettes(1), 1).size, 0);
  assert.strictEqual(tombeesEnsemble(muettes(3).map((m) => ({ ...m, fid: 'f' })), 3).size, 0, 'trois tablettes de la même famille');
});

test('groupe : muettes à des moments différents (plus de 2 h d\'écart), rien de commun', () => {
  assert.strictEqual(tombeesEnsemble(muettes(3, 5 * 3600_000), 3).size, 0);
  const avecVieille = [...muettes(3), { cle: 'vieille', fid: 'v', vue: t0 - 5 * 3600_000 }];
  assert.deepStrictEqual([...tombeesEnsemble(avecVieille, 6)].sort(), ['t0', 't1', 't2']);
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

test('message : ne met pas la tablette ni Mamie en cause', () => {
  const m = messagePanne('Mamie');
  assert.doesNotMatch(m.titre + m.texte, /branchée|Wi-Fi|ne répond plus/);
  assert.match(m.texte, /sans doute de Papote/);
});
