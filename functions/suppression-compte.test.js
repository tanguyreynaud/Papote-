// « Supprimer mon compte » (suppression-compte.js) : refus si le proche paie un abonnement, sinon fiches et compte effacés.
const test = require('node:test');
const assert = require('node:assert');
const { refus, supprimer } = require('./suppression-compte');

test('suppression : refusée tant que le proche paie un abonnement en cours', () => {
  const f = (statut, payeur = 'julie@x.fr') => ({ fid: 'F1', nom: 'Mamie Jo', proprietaireEmail: payeur, abonnement: statut ? { statut } : null });
  for (const s of ['actif', 'impaye', 'suspendu']) assert.match(refus([f(s)], 'julie@x.fr'), /Résiliez-le d'abord/);
  assert.match(refus([f('actif', 'Julie@X.fr')], 'julie@x.fr'), /de Mamie Jo/);
  assert.strictEqual(refus([f('resilie')], 'julie@x.fr'), null);
  assert.strictEqual(refus([f('actif', 'marc@x.fr')], 'julie@x.fr'), null);
  assert.strictEqual(refus([f(null)], 'julie@x.fr'), null);
  assert.strictEqual(refus([f('actif')], ''), null); // compte sans adresse : jamais payeur
});

// Base imitée : familles et fiches.
function base(familles) {
  const efface = [];
  const fiche = (fid, uid) => {
    const ref = {
      id: uid,
      path: `families/${fid}/members/${uid}`,
      parent: { parent: { id: fid, get: async () => ({ id: fid, exists: !!familles[fid], data: () => familles[fid] }) } },
      delete: async () => { efface.push(ref.path); },
      collection: (c) => ({ doc: (n) => ({ delete: async () => { efface.push(`${ref.path}/${c}/${n}`); } }) }),
    };
    return { id: uid, ref };
  };
  return {
    efface,
    collectionGroup: (nom) => ({
      where: (champ, op, uid) => ({
        get: async () => ({ docs: nom === 'members' && champ === 'uid' ? Object.keys(familles).filter((fid) => familles[fid].membres.includes(uid)).map((fid) => fiche(fid, uid)) : [] }),
      }),
    }),
  };
}

test('suppression : fiches et jetons de chaque famille effacés, puis le compte ; les envois ne sont pas touchés', async () => {
  const db = base({ F1: { name: 'A', membres: ['u1', 'u2'] }, F2: { name: 'B', membres: ['u1'], proprietaireEmail: 'julie@x.fr', abonnement: { statut: 'resilie' } } });
  const supprimes = [];
  const r = await supprimer({ db, auth: { deleteUser: async (u) => supprimes.push(u) }, uid: 'u1', email: 'julie@x.fr', logger: { info() {} } });
  assert.deepStrictEqual(r, { familles: 2 });
  assert.deepStrictEqual(db.efface, [
    'families/F1/members/u1/private/push', 'families/F1/members/u1',
    'families/F2/members/u1/private/push', 'families/F2/members/u1',
  ]);
  assert.deepStrictEqual(supprimes, ['u1']);
});

test('suppression : payeur d\'un abonnement en cours : rien n\'est effacé', async () => {
  const db = base({ F1: { name: 'A', membres: ['u1'], proprietaireEmail: 'julie@x.fr', abonnement: { statut: 'actif' } } });
  let compte = false;
  const r = await supprimer({ db, auth: { deleteUser: async () => { compte = true; } }, uid: 'u1', email: 'Julie@x.fr', logger: { info() {} } });
  assert.match(r.refus, /Résiliez/);
  assert.deepStrictEqual(db.efface, []);
  assert.strictEqual(compte, false);
});

test('suppression : compte déjà effacé côté connexion : pas d\'erreur', async () => {
  const db = base({});
  const r = await supprimer({ db, auth: { deleteUser: async () => { const e = new Error('x'); e.code = 'auth/user-not-found'; throw e; } }, uid: 'u1', email: '', logger: { info() {} } });
  assert.deepStrictEqual(r, { familles: 0 });
});
