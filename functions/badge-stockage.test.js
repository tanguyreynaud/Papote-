const test = require('node:test');
const assert = require('node:assert');
const { calculer, appliquer, abonnementOk } = require('./badge-stockage');
const { fichiersAEffacer } = require('./menage-fichiers');

// Base factice : familles { fid: { data, membres: { uid: fiche } } }.
function base(familles) {
  const famRef = (fid) => ({
    id: fid, parent: { id: 'families' },
    get: async () => ({ exists: !!familles[fid], data: () => familles[fid] && familles[fid].data }),
  });
  return {
    collectionGroup: (nom) => ({ where: (champ, op, val) => ({ get: async () => {
      assert.strictEqual(nom, 'members');
      const docs = [];
      for (const [fid, f] of Object.entries(familles)) {
        for (const [id, fiche] of Object.entries(f.membres || {})) {
          if (fiche[champ] === val) docs.push({ ref: { id, parent: { parent: famRef(fid) } }, data: () => fiche });
        }
      }
      return { docs };
    } }) }),
  };
}

function auth(claims) {
  const etat = { claims, ecrit: 0 };
  return {
    etat,
    getUser: async () => ({ customClaims: etat.claims }),
    setCustomUserClaims: async (uid, c) => { etat.claims = c; etat.ecrit++; },
  };
}

test('abonnementOk : mêmes cas que les règles', () => {
  assert.strictEqual(abonnementOk({}), true);
  assert.strictEqual(abonnementOk({ abonnement: { statut: 'actif' } }), true);
  assert.strictEqual(abonnementOk({ abonnement: { statut: 'impaye' } }), true);
  assert.strictEqual(abonnementOk({ abonnement: { statut: 'resilie' } }), false);
  assert.strictEqual(abonnementOk({ abonnement: { statut: 'suspendu' } }), false);
  assert.strictEqual(abonnementOk({ abonnement: { statut: 'attente' }, installation: { etape: 'nom' } }), true);
  assert.strictEqual(abonnementOk({ abonnement: { statut: 'aucun' }, installation: { etape: 'nom' } }), false);
  assert.strictEqual(abonnementOk({ abonnement: { statut: 'attente' } }), false);
});

test('badge : membre actif, dépôt seulement si abonnement en cours, responsable, demande en attente exclue', async () => {
  const db = base({
    A: { data: { createdBy: 'u1', abonnement: { statut: 'actif' } }, membres: { u1: { uid: 'u1' }, u2: { uid: 'u2' } } },
    B: { data: { createdBy: 'x', admins: ['u1'], abonnement: { statut: 'resilie' } }, membres: { u1: { uid: 'u1', status: 'active' } } },
    C: { data: { createdBy: 'x' }, membres: { u1: { uid: 'u1', status: 'pending' } } },
  });
  assert.deepStrictEqual(await calculer(db, 'u1'), { m: ['A', 'B'], e: ['A'], r: ['A', 'B'] });
  assert.deepStrictEqual(await calculer(db, 'u2'), { m: ['A'], e: ['A'], r: [] });
  assert.deepStrictEqual(await calculer(db, 'u9'), { m: [], e: [], r: [] });
});

test('appliquer : garde le badge admin, n\'écrit que si ça change, retire le badge vide', async () => {
  const a = auth({ admin: true });
  assert.strictEqual(await appliquer(a, 'u1', { m: ['A'], e: ['A'], r: [] }), true);
  assert.deepStrictEqual(a.etat.claims, { admin: true, stk: { m: ['A'], e: ['A'], r: [] } });
  assert.strictEqual(await appliquer(a, 'u1', { m: ['A'], e: ['A'], r: [] }), false);
  assert.strictEqual(a.etat.ecrit, 1);
  assert.strictEqual(await appliquer(a, 'u1', { m: [], e: [], r: [] }), true);
  assert.deepStrictEqual(a.etat.claims, { admin: true });
  assert.strictEqual(await appliquer(a, 'u1', { m: [], e: [], r: [] }), false);
});

test('appliquer : compte effacé, rien à faire', async () => {
  const a = { getUser: async () => { const e = new Error('x'); e.code = 'auth/user-not-found'; throw e; } };
  assert.strictEqual(await appliquer(a, 'u1', { m: ['A'], e: [], r: [] }), false);
});

test('ménage : fichiers de l\'envoi et copies légères de CETTE famille seulement', () => {
  const post = {
    storagePath: 'families/F/media/a.jpg', legerPath: 'families/F/media/a-leger.jpg',
    photos: [{ storagePath: 'families/F/media/a.jpg' }, { storagePath: 'families/F/media/b.jpg', legerPath: 'families/F/media/b-leger.jpg' },
      { storagePath: 'families/AUTRE/media/c.jpg' }],
  };
  assert.deepStrictEqual(fichiersAEffacer(post, 'F').sort(),
    ['families/F/media/a-leger.jpg', 'families/F/media/a.jpg', 'families/F/media/b-leger.jpg', 'families/F/media/b.jpg']);
  assert.deepStrictEqual(fichiersAEffacer({ type: 'message' }, 'F'), []);
  assert.deepStrictEqual(fichiersAEffacer(null, 'F'), []);
});
