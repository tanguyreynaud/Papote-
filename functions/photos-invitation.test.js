// Photos de la famille dans l'invitation (photos-invitation.js) : seulement pour l'adresse invitée, connectée et prouvée.
const test = require('node:test');
const assert = require('node:assert');
const { photosInvitation, VALABLE_MS } = require('./photos-invitation');

const T0 = Date.parse('2026-12-30T10:00:00Z');
const img = (n) => `data:image/jpeg;base64,AAAA${n}`;
const instantane = (d) => ({ exists: !!d, data: () => d, get: (c) => (d || {})[c] });
function base(invitation, posts) {
  const lus = [];
  return {
    lus,
    doc: (chemin) => ({ get: async () => { lus.push(chemin); return instantane(chemin === 'families/emma/invitations/paul@exemple.fr' ? invitation : null); } }),
    collection: (chemin) => {
      const q = { where: () => q, orderBy: () => q, limit: () => q, get: async () => { lus.push(chemin); return { docs: posts.map(instantane) }; } };
      return q;
    },
  };
}
const inv = (age = 1000, plus = {}) => ({ createdAt: { toMillis: () => T0 - age }, ...plus });
const PAUL = { email: 'Paul@exemple.fr', email_verified: true };
const demander = (db, token, data = { fid: 'emma' }) => photosInvitation({ db, maintenant: () => T0 }, token, data).then((r) => r.photos);
const POSTS = [{ thumb: img(1) }, { photos: [{ thumb: img(2) }] }, {}, { thumb: 'https://ailleurs.exemple/x.jpg' }, { thumb: img(3) }, { thumb: img(4) }];

test('l\'invité connecté reçoit les trois derniers aperçus, rien que des images', async () => {
  assert.deepStrictEqual(await demander(base(inv(), POSTS), PAUL), [img(1), img(2), img(3)]);
});

test('personne d\'autre : pas connecté, adresse pas prouvée, billet de commande, pas invité, invitation périmée ou de sa propre commande', async () => {
  for (const [token, invitation, data] of [
    [null, inv()], [{}, inv()], [{ ...PAUL, email_verified: false }, inv()], [{ ...PAUL, billet: true }, inv()],
    [{ ...PAUL, email: 'lea@exemple.fr' }, inv()], [PAUL, null], [PAUL, inv(VALABLE_MS)], [PAUL, inv(0, { preparee: true })],
    [PAUL, {}], [PAUL, inv(), { fid: 'autre' }], [PAUL, inv(), { fid: 'emma/../x' }], [PAUL, inv(), {}],
  ]) {
    const db = base(invitation, POSTS);
    assert.deepStrictEqual(await demander(db, token, data), []);
    assert.ok(!db.lus.some((c) => c.endsWith('/posts')), 'les envois ne sont même pas lus');
  }
});

test('famille sans photo : liste vide, l\'appli garde ses exemples', async () => {
  assert.deepStrictEqual(await demander(base(inv(), []), PAUL), []);
});
