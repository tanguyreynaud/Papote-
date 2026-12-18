const test = require('node:test');
const assert = require('node:assert');
const { photosDe, ajuster } = require('./compteur-photos');

// Base factice : les envois d'une famille et le document du compteur.
function base(envois, compteur = null) {
  const etat = { compteur };
  const db = {
    etat,
    collection: () => ({ where: (champ, op, val) => ({ select: () => ({ get: async () => {
      const docs = envois.filter((e) => e[champ] === val).map((e) => ({ data: () => e }));
      return { docs, size: docs.length };
    } }) }) }),
    doc: () => ({}),
    runTransaction: async (f) => f({
      get: async () => ({ exists: !!etat.compteur, get: (k) => etat.compteur[k] }),
      set: (_, v) => { etat.compteur = { ...v }; },
      update: (_, v) => { etat.compteur = { ...etat.compteur, ...v }; },
    }),
  };
  return db;
}

test('photos d\'un envoi : 1 pour une photo, n pour plusieurs, 0 pour le reste', () => {
  assert.strictEqual(photosDe({ type: 'photo' }), 1);
  assert.strictEqual(photosDe({ type: 'photo', photos: [{}, {}, {}] }), 3);
  assert.strictEqual(photosDe({ type: 'video' }), 0);
  assert.strictEqual(photosDe({ type: 'message' }), 0);
  assert.strictEqual(photosDe(null), 0);
});

test('première fois : tout l\'onglet est compté (familles d\'avant le compteur), puis +n / −n', async () => {
  const envois = [{ type: 'photo' }, { type: 'photo', photos: [{}, {}, {}, {}, {}] }, { type: 'video' }, { type: 'message' }];
  const db = base(envois);
  await ajuster(db, 'F', 1, envois[1]);
  assert.strictEqual(db.etat.compteur.photos, 6);
  assert.strictEqual(db.etat.compteur.envois, 2);
  await ajuster(db, 'F', 1, { type: 'photo', photos: [{}, {}] });
  assert.strictEqual(db.etat.compteur.photos, 8);
  assert.strictEqual(db.etat.compteur.envois, 3);
  await ajuster(db, 'F', -1, { type: 'photo' });
  assert.strictEqual(db.etat.compteur.photos, 7);
  assert.strictEqual(db.etat.compteur.videos, 1);
  await ajuster(db, 'F', 1, { type: 'video' }); // une vidéo : compteur des vidéos seulement
  assert.strictEqual(db.etat.compteur.photos, 7);
  assert.strictEqual(db.etat.compteur.videos, 2);
  await ajuster(db, 'F', 1, { type: 'message' });
  assert.strictEqual(db.etat.compteur.envois, 2);
});

test('jamais en dessous de zéro', async () => {
  const db = base([], { photos: 1, envois: 1 });
  await ajuster(db, 'F', -1, { type: 'photo', photos: [{}, {}, {}] });
  assert.strictEqual(db.etat.compteur.photos, 0);
  assert.strictEqual(db.etat.compteur.envois, 0);
});
