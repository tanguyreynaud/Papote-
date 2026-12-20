const test = require('node:test');
const assert = require('node:assert');
const { envoiVu, vusDuMatin, message, laNuit } = require('./vu-mamie');

// Base factice : fiches par chemin, collection vusEnAttente.
function base(docs) {
  const d = (chemin) => ({
    get: async () => ({ exists: chemin in docs, data: () => docs[chemin], get: (k) => (docs[chemin] || {})[k] }),
    set: async (v) => { docs[chemin] = v; },
  });
  return {
    docs,
    doc: d,
    collection: (nom) => ({
      get: async () => ({ docs: Object.keys(docs).filter((c) => c.startsWith(`${nom}/`)).map((c) => ({ id: c.slice(nom.length + 1), data: () => docs[c], ref: { delete: async () => { delete docs[c]; } } })) }),
    }),
  };
}
const JOUR = Date.parse('2026-12-19T13:32:00Z'); // 14 h 32 à Paris
const NUIT = Date.parse('2026-12-19T22:30:00Z'); // 23 h 30 à Paris
const cree = { toMillis: () => Date.parse('2026-12-19T09:05:00Z') };

test('textes : 5 photos, une photo, vidéo, message ; jamais une réponse de la tablette ni un envoi sans auteur', () => {
  assert.deepStrictEqual(message({ type: 'photo', authorUid: 'e', photos: [1, 2, 3, 4, 5], createdAt: cree }, 'Mamie Emma', JOUR),
    { titre: 'Mamie Emma a vu vos 5 photos', texte: 'Envoyées aujourd\'hui à 10 h 05', voir: 'photos' });
  assert.strictEqual(message({ type: 'photo', authorUid: 'e', createdAt: cree }, 'Mamie Emma', JOUR).titre, 'Mamie Emma a vu votre photo');
  assert.strictEqual(message({ type: 'video', authorUid: 'e', createdAt: cree }, 'Mamie Emma', JOUR).voir, 'videos');
  assert.strictEqual(message({ type: 'message', authorUid: 'e', createdAt: cree }, 'Mamie Emma', JOUR).texte, 'Envoyé aujourd\'hui à 10 h 05');
  assert.strictEqual(message({ type: 'photo', authorUid: 'e', createdAt: cree }, 'Mamie Emma', JOUR + 24 * 3600e3).texte, 'Envoyée hier à 10 h 05');
  assert.strictEqual(message({ type: 'reply', authorUid: 'tab' }, 'Mamie', JOUR), null);
  assert.strictEqual(message({ type: 'photo' }, 'Mamie', JOUR), null);
  assert.ok(laNuit(NUIT) && laNuit(Date.parse('2026-12-19T06:30:00Z')) && !laNuit(JOUR) && !laNuit(Date.parse('2026-12-19T07:00:00Z')));
});

test('vu le jour : une notification à l\'auteur seul, une seule fois ; vu la nuit : attend 8 h', async () => {
  const db = base({ 'families/F': { name: 'Mamie Emma' }, 'families/F/members/emmanuel': { status: 'active' }, 'families/F/posts/p': { type: 'photo', authorUid: 'emmanuel', photos: [1, 2], createdAt: cree } });
  const envois = [];
  const pousser = async (_db, fid, uids, data) => { envois.push({ fid, uids, data }); return 1; };
  const post = { type: 'photo', authorUid: 'emmanuel', photos: [1, 2], createdAt: cree };
  assert.strictEqual(await envoiVu({ db, fid: 'F', pid: 'p', avant: post, apres: { ...post, seenAt: 1 }, maintenant: JOUR, pousser }), 'envoye');
  assert.deepStrictEqual(envois[0].uids, ['emmanuel']);
  assert.strictEqual(envois[0].data.titre, 'Mamie Emma a vu vos 2 photos');
  assert.strictEqual(envois[0].data.groupe, 'vu');
  // Déjà vu avant (un bisou, une autre écriture) : rien de plus.
  assert.strictEqual(await envoiVu({ db, fid: 'F', pid: 'p', avant: { ...post, seenAt: 1 }, apres: { ...post, seenAt: 1, x: 1 }, maintenant: JOUR, pousser }), 'rien');
  assert.strictEqual(envois.length, 1);
  // La nuit : rien ne part, l'envoi attend ; à 8 h, il part et la file se vide.
  assert.strictEqual(await envoiVu({ db, fid: 'F', pid: 'p', avant: post, apres: { ...post, seenAt: 1 }, maintenant: NUIT, pousser }), 'attente');
  assert.strictEqual(envois.length, 1);
  assert.ok(db.docs['vusEnAttente/F_p']);
  assert.strictEqual(await vusDuMatin({ db, maintenant: Date.parse('2026-12-20T07:00:00Z'), pousser }), 1);
  assert.strictEqual(envois[1].data.texte, 'Envoyées hier à 10 h 05');
  assert.ok(!db.docs['vusEnAttente/F_p']);
});

test('auteur retiré de la famille : personne n\'est prévenu, ni le jour ni le matin', async () => {
  const post = { type: 'photo', authorUid: 'parti', createdAt: cree };
  const db = base({ 'families/F': { name: 'Mamie Emma' }, 'families/F/posts/p': post, 'vusEnAttente/F_p': { fid: 'F', pid: 'p', uid: 'parti' } });
  const envois = [];
  const pousser = async () => { envois.push(1); return 1; };
  assert.strictEqual(await envoiVu({ db, fid: 'F', pid: 'p', avant: post, apres: { ...post, seenAt: 1 }, maintenant: JOUR, pousser }), 'rien');
  assert.strictEqual(await vusDuMatin({ db, maintenant: JOUR, pousser }), 0);
  assert.strictEqual(envois.length, 0);
  assert.ok(!db.docs['vusEnAttente/F_p'], 'file vidée quand même');
});
