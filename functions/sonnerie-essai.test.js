// « Tester la sonnerie » (sonnerie-essai.js, Tanguy 11/12) : l'essai part vers le seul jeton donné, s'il est bien rangé
// dans la fiche de l'appelant ; jamais vers le téléphone d'un autre ; un essai toutes les 20 s au plus.
const test = require('node:test');
const assert = require('node:assert');
const { essayer, INTERVALLE_MS } = require('./sonnerie-essai');

const FID = 'famille-emma';
const JETON = 'jeton-de-julie-0123456789:abc';
const AUTRE = 'jeton-de-marc-0123456789:xyz';
const T0 = Date.parse('2026-12-11T10:00:00Z');

function fausseBase(docs) {
  const lus = new Map(Object.entries(docs).map(([k, v]) => [k, structuredClone(v)]));
  const instantane = (chemin) => ({
    exists: lus.has(chemin),
    get: (champ) => (lus.has(chemin) ? structuredClone(lus.get(chemin)[champ]) : undefined),
  });
  let file = Promise.resolve();
  return {
    lus,
    doc: (chemin) => ({ chemin }),
    runTransaction(f) {
      const tour = file.then(() => f({
        get: async (r) => instantane(r.chemin),
        set: (r, v) => { lus.set(r.chemin, structuredClone(v)); },
      }));
      file = tour.catch(() => {});
      return tour;
    },
  };
}

function monter(docs, { accepte = true } = {}) {
  const db = fausseBase(docs);
  const envois = [];
  let maintenant = T0;
  const deps = {
    db,
    maintenant: () => maintenant,
    messagerie: () => ({}),
    pousser: async (jetons, data) => { envois.push({ jetons: jetons.map((j) => ({ t: j.t, champ: j.champ, chemin: j.ref.chemin })), data }); return jetons.map(() => accepte); },
  };
  return { db, envois, deps, avancer: (ms) => { maintenant += ms; } };
}

const base = () => ({
  [`families/${FID}/members/julie`]: { role: 'famille', status: 'active', name: 'Julie' },
  [`families/${FID}/members/julie/private/push`]: { tokens: [JETON] },
  [`families/${FID}/members/marc`]: { role: 'famille', status: 'active', name: 'Marc' },
  [`families/${FID}/members/marc/private/push`]: { tokens: [AUTRE] },
});

test('essai vers le jeton de ce téléphone seulement, avec le texte de l\'essai', async () => {
  const m = monter(base());
  assert.deepStrictEqual(await essayer(m.deps, 'julie', { fid: FID, jeton: JETON }), { ok: true });
  assert.strictEqual(m.envois.length, 1);
  assert.deepStrictEqual(m.envois[0].jetons, [{ t: JETON, champ: 'tokens', chemin: `families/${FID}/members/julie/private/push` }]);
  assert.strictEqual(m.envois[0].data.type, 'essai');
  assert.strictEqual(m.envois[0].data.titre, 'Papote : la sonnerie marche.');
});

test('le jeton d\'un autre proche : rien ne part', async () => {
  const m = monter(base());
  assert.deepStrictEqual(await essayer(m.deps, 'julie', { fid: FID, jeton: AUTRE }), { ok: false, raison: 'inconnu' });
  assert.strictEqual(m.envois.length, 0);
});

test('un essai toutes les 20 s au plus par proche', async () => {
  const m = monter(base());
  assert.strictEqual((await essayer(m.deps, 'julie', { fid: FID, jeton: JETON })).ok, true);
  m.avancer(5_000);
  assert.deepStrictEqual(await essayer(m.deps, 'julie', { fid: FID, jeton: JETON }), { ok: false, raison: 'trop-tot' });
  m.avancer(INTERVALLE_MS);
  assert.strictEqual((await essayer(m.deps, 'julie', { fid: FID, jeton: JETON })).ok, true);
  assert.strictEqual(m.envois.length, 2);
});

test('jeton refusé par Google : l\'appli le dit (refuse)', async () => {
  const m = monter(base(), { accepte: false });
  assert.deepStrictEqual(await essayer(m.deps, 'julie', { fid: FID, jeton: JETON }), { ok: false, raison: 'refuse' });
});

test('demandes impossibles : sans compte, mal formée, pas membre, en attente, tablette', async () => {
  const docs = base();
  docs[`families/${FID}/members/zoe`] = { role: 'famille', status: 'pending' };
  docs[`families/${FID}/members/zoe/private/push`] = { tokens: [JETON] };
  docs[`families/${FID}/members/tab`] = { role: 'tablette' };
  docs[`families/${FID}/members/tab/private/push`] = { tokens: [JETON] };
  const m = monter(docs);
  assert.strictEqual((await essayer(m.deps, '', { fid: FID, jeton: JETON })).code, 'unauthenticated');
  assert.strictEqual((await essayer(m.deps, 'julie', { fid: 'a/b', jeton: JETON })).code, 'invalid-argument');
  assert.strictEqual((await essayer(m.deps, 'julie', { fid: FID, jeton: 'court' })).code, 'invalid-argument');
  assert.strictEqual((await essayer(m.deps, 'julie', { fid: FID })).code, 'invalid-argument');
  assert.strictEqual((await essayer(m.deps, 'inconnu', { fid: FID, jeton: JETON })).code, 'permission-denied');
  assert.strictEqual((await essayer(m.deps, 'zoe', { fid: FID, jeton: JETON })).code, 'permission-denied');
  assert.strictEqual((await essayer(m.deps, 'tab', { fid: FID, jeton: JETON })).code, 'permission-denied');
  assert.strictEqual(m.envois.length, 0);
});
