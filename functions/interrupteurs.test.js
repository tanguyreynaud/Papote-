// Tâches coupées ou rallumées par Tanguy (interrupteurs.js) : ce qui est noté, ce qui est montré.
const test = require('node:test');
const assert = require('node:assert');
const i = require('./interrupteurs');
const { resultatANoter, securite } = i._test;

const T = Date.parse('2026-12-29T09:00:00Z');
const H = 3600e3;

test('résultat noté : une tâche de chaque heure qui ne fait rien n\'écrit qu\'une fois par jour', () => {
  assert.deepStrictEqual(resultatANoter(null, { n: 0 }, T), { le: T, erreur: null });
  assert.strictEqual(resultatANoter({ le: T - H, erreur: null }, { n: 0 }, T), null);
  assert.deepStrictEqual(resultatANoter({ le: T - 24 * H, erreur: null }, { n: 0 }, T), { le: T, erreur: null });
  assert.deepStrictEqual(resultatANoter({ le: T - H }, { n: 2 }, T), { le: T, erreur: null, dernier: { le: T, n: 2 } });
  // La même erreur chaque heure n'est notée qu'une fois.
  assert.strictEqual(resultatANoter({ le: T - H, erreur: 'Stripe' }, { erreur: 'Stripe' }, T), null);
  // L'erreur s'efface au premier passage réussi, même vide.
  assert.deepStrictEqual(resultatANoter({ le: T - H, erreur: 'Stripe' }, { n: 0 }, T), { le: T, erreur: null });
  assert.strictEqual(resultatANoter({}, { erreur: 'x'.repeat(900) }, T).erreur.length, 200);
});

test('« À faire » : seulement les tâches d\'argent coupées', () => {
  assert.deepStrictEqual(i.lignesAFaire({}), []);
  assert.deepStrictEqual(i.lignesAFaire({ factures: { le: T }, anniversaires: { le: T }, disparue: { le: T } }), ['Tâche coupée : Faire les factures et avoirs']);
});

test('sécurité : vert seulement si la tâche est passée quand elle devait', () => {
  const ts = (ms) => ({ toMillis: () => ms });
  const bien = {
    surveillance: { battements: { alertesTablettes: ts(T - 3 * 60e3), tachesHoraires: ts(T) }, taches: { faites: { alerteMatin: '2026-12-29' }, rates: {} } },
    automatique: { le: T - 6 * H, erreurs: [] }, sauvegarde: { derniereReussie: ts(T - 2 * 24 * H) }, maintenant: T,
  };
  const ok = (x) => Object.fromEntries(securite({ ...bien, ...x }).map((l) => [l.id, l.ok]));
  assert.ok(Object.values(ok({})).every(Boolean));
  assert.strictEqual(ok({ surveillance: { ...bien.surveillance, battements: { alertesTablettes: ts(T - H), tachesHoraires: ts(T) } } }).tablettes, false);
  assert.strictEqual(ok({ automatique: { le: T, erreurs: ['Suivi du colis de Paul : 500'] } }).colis, false);
  assert.strictEqual(ok({ automatique: { le: T, erreurs: ['Contrôle Stripe : 500'] } }).paiements, false);
  assert.strictEqual(ok({ sauvegarde: { derniereReussie: ts(T - 9 * 24 * H) } }).sauvegarde, false);
  assert.ok(Object.values(ok({ surveillance: null, automatique: null, sauvegarde: null })).every((x) => !x));
});

test('tâche inconnue : refusée, jamais lancée', async () => {
  await assert.rejects(i.avec(null, 'sos', async () => assert.fail('lancée')), /Tâche inconnue/);
  assert.strictEqual(i.existe('toString'), false);
});

test('courrier : heure et erreur viennent de son propre relevé, pas d\'écriture à vide', async () => {
  const ecrits = [];
  const db = { doc: () => ({ get: async () => ({ exists: false }), set: async (x) => { ecrits.push(x); } }) };
  assert.strictEqual((await i.avec(db, 'courrier', async () => ({ n: 0, erreur: 'mot de passe refusé' }), { maintenant: T })).erreur, 'mot de passe refusé');
  assert.deepStrictEqual(ecrits, []);
  await i.avec(db, 'courrier', async () => ({ n: 2 }), { maintenant: T });
  assert.deepStrictEqual(ecrits[0].resultats.courrier.dernier, { le: T, n: 2 });
  const vue = await i.pourAdmin(db, { courrier: { le: T, erreurs: ['mot de passe refusé'] }, maintenant: T });
  assert.deepStrictEqual(vue.taches.find((t) => t.id === 'courrier').resultat, { le: T, erreur: 'mot de passe refusé' });
});
