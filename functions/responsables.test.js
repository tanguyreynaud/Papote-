// Qui prévenir dans une famille (responsables.js).
const test = require('node:test');
const assert = require('node:assert');
const { responsablesActifs, responsablesInscrits, encoreLa } = require('./responsables');

function base(fiches, { panne = false } = {}) {
  return {
    doc: (chemin) => ({ chemin }),
    getAll: async (...refs) => {
      if (panne) throw new Error('UNAVAILABLE');
      return refs.map((r) => {
        const f = fiches[r.chemin.split('/')[3]];
        return { exists: !!f, get: (c) => (f ? f[c] : undefined) };
      });
    },
  };
}
const muet = { warn() {} };

test('responsables : celui qui a installé + les responsables désignés, sans doublon', () => {
  assert.deepStrictEqual(responsablesInscrits({ createdBy: 'julie', admins: ['marc', 'julie', 'marc'] }), ['julie', 'marc']);
  assert.deepStrictEqual(responsablesInscrits({ createdBy: 'julie' }), ['julie']);
  assert.deepStrictEqual(responsablesInscrits({}), []);
  assert.deepStrictEqual(responsablesInscrits(undefined), []);
});

test('responsables : une liste abîmée (pas une liste, entrée vide, nombre, « / ») ne casse rien', () => {
  assert.deepStrictEqual(responsablesInscrits({ createdBy: 'julie', admins: 'marc' }), ['julie']);
  assert.deepStrictEqual(responsablesInscrits({ createdBy: 'julie', admins: [null, '', 7, 'a/b', { x: 1 }, 'marc'] }), ['julie', 'marc']);
  assert.deepStrictEqual(responsablesInscrits({ createdBy: 42, admins: ['marc'] }), ['marc']);
  assert.deepStrictEqual(responsablesInscrits({ createdBy: 'julie', admins: ['x'.repeat(129), 'y'.repeat(128)] }), ['julie', 'y'.repeat(128)], 'un identifiant Firebase fait 128 caractères au plus');
});

test('responsables : seul un proche actif compte (pas une fiche absente, en attente, ni une tablette)', () => {
  const fiche = (f) => ({ exists: !!f, get: (c) => (f ? f[c] : undefined) });
  assert.strictEqual(encoreLa(fiche({ role: 'famille' })), true, 'fiche d\'avant, sans statut');
  assert.strictEqual(encoreLa(fiche({ role: 'famille', status: 'active' })), true);
  assert.strictEqual(encoreLa(fiche({ role: 'famille', status: 'pending' })), false);
  assert.strictEqual(encoreLa(fiche({ role: 'tablette' })), false);
  assert.strictEqual(encoreLa(fiche(null)), false);
  assert.strictEqual(encoreLa(undefined), false);
});

test('responsables : un ancien responsable parti de la famille n\'est plus prévenu', async () => {
  const db = base({ julie: { role: 'famille' }, lea: { role: 'famille', status: 'pending' } });
  const r = await responsablesActifs(db, 'F1', { createdBy: 'julie', admins: ['marc-parti', 'lea'] }, { logger: muet });
  assert.deepStrictEqual(r, ['julie']);
});

test('responsables : celui qui a installé est parti lui aussi : il n\'est plus prévenu, les autres oui', async () => {
  const db = base({ marc: { role: 'famille', status: 'active' } });
  assert.deepStrictEqual(await responsablesActifs(db, 'F1', { createdBy: 'julie', admins: ['marc'] }, { logger: muet }), ['marc']);
});

test('responsables : « sauf » retire celui qui agit', async () => {
  const db = base({ julie: { role: 'famille' }, marc: { role: 'famille' } });
  assert.deepStrictEqual(await responsablesActifs(db, 'F1', { createdBy: 'julie', admins: ['marc'] }, { sauf: 'julie', logger: muet }), ['marc']);
  assert.deepStrictEqual(await responsablesActifs(db, 'F1', { createdBy: 'julie' }, { sauf: 'julie', logger: muet }), []);
});

test('responsables : fiches illisibles (panne) : on prévient la liste brute plutôt que personne', async () => {
  const db = base({}, { panne: true });
  const r = await responsablesActifs(db, 'F1', { createdBy: 'julie', admins: ['marc', 'a/b'] }, { logger: muet });
  assert.deepStrictEqual(r, ['julie', 'marc']);
});
