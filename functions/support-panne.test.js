// Chat d'aide quand quelque chose manque autour de l'IA (31/12, 2e agent neuf) : compteur du jour illisible, site qui
// ne répond pas, demande de rappel sans un mot écrit. La vraie fonction supportChat, avec une fausse base.
const test = require('node:test');
const assert = require('node:assert');

const base = require('./base');
let transaction = async () => { throw new Error('contention'); };
const ecrits = [];
const doc = (chemin) => ({ chemin, get: async () => ({ exists: false, get: () => undefined, data: () => undefined }), set: async (d) => { ecrits.push([chemin, d]); } });
const fausse = {
  doc,
  collection: (nom) => ({ doc: (id) => doc(`${nom}/${id || 'auto'}`), add: async (d) => { ecrits.push([nom, d]); } }),
  collectionGroup: () => ({ where: () => ({ count: () => ({ get: async () => ({ data: () => ({ count: 0 }) }) }) }) }),
  runTransaction: (f) => transaction(f),
};
base.db = () => fausse;
const mail = require('./mail');
const envois = [];
mail.envoyer = async (m) => { envois.push(m); };
const { supportChat, _test } = require('./support');

function appeler(corps) {
  return new Promise((ok) => {
    const req = { method: 'POST', headers: {}, body: corps, ip: '1.2.3.4', get: () => undefined, header: () => undefined };
    const res = { statut: 200, headersSent: false, writableEnded: false, on: () => {}, setHeader: () => {}, getHeader: () => undefined, set() { return this; },
      status(s) { this.statut = s; return this; }, json(d) { this.writableEnded = true; ok({ statut: this.statut, corps: d }); return this; }, end() { ok({ statut: this.statut }); } };
    supportChat(req, res);
  });
}
const question = [{ role: 'user', content: 'Combien ça coûte ?' }];
const compteur = (n) => async (f) => f({ get: async () => ({ get: () => n }), set: () => {} });

test('compteur du jour illisible : une panne avec « Réessayer », jamais « plus répondre aujourd\'hui »', async () => {
  transaction = async () => { throw new Error('contention'); };
  const { corps } = await appeler({ messages: question, page: 'site' });
  assert.match(corps.reponse, /^Je suis indisponible pour le moment/);
  assert.strictEqual(corps.panne, true);
  assert.strictEqual(corps.contact, true);
});

test('vraie limite du jour : le message d\'avant, sans « Réessayer »', async () => {
  transaction = compteur(30);
  const { corps } = await appeler({ messages: question, page: 'site' });
  assert.match(corps.reponse, /^Je ne peux plus répondre aujourd’hui/);
  assert.strictEqual(corps.panne, undefined);
});

test('demande de rappel sans conversation lisible (photo sans un mot) : elle part quand même', async () => {
  transaction = compteur(0);
  const r = await appeler({ messages: [{ role: 'user', content: '' }], contact: { nom: 'Odile', telephone: '06 12 34 56 78', email: 'odile@exemple.fr' } });
  assert.deepStrictEqual(r, { statut: 200, corps: { ok: true } });
  assert.strictEqual(envois.length, 2);
  // Sans demande, une conversation vide reste refusée.
  assert.strictEqual((await appeler({ messages: [] })).statut, 400);
});

test('compteur en panne au moment d\'envoyer ses coordonnées : « Réessayer », pas l\'e-mail ni une limite inventée', async () => {
  transaction = async () => { throw new Error('contention'); };
  const contact = { nom: 'Odile', telephone: '06 12 34 56 78', email: 'odile@exemple.fr' };
  for (const corps of [{ messages: question, contact }, { inscription: { prenom: 'Odile', nom: 'Petit', telephone: contact.telephone, email: contact.email } }]) {
    const r = await appeler(corps);
    assert.strictEqual(r.statut, 503);
    assert.match(r.corps.erreur, /Réessayer/);
  }
  const { declarer } = require('./declaration')._test;
  const d = await declarer({ qui: { uid: 'u1', fid: 'f1' }, corps: { cle: 'abcdefghijkl1234', motif: 'panne', message: 'Écran noir' }, db: fausse });
  assert.strictEqual(d.status, 503);
  assert.doesNotMatch(d.corps.erreur, /plusieurs demandes/);
});

test('site muet : attente bornée ; le texte déjà lu sert encore, sans rappeler le site à chaque question', async () => {
  const vrai = global.fetch;
  let appels = 0;
  try {
    let panne = false;
    global.fetch = async (url, o) => {
      appels += 1;
      assert.ok(o && o.signal instanceof AbortSignal, 'attente bornée');
      if (panne) throw new Error('délai');
      return { text: async () => '<main>Papote 29,90 €</main>' };
    };
    const heure = Date.now;
    try {
      assert.match(await _test.texteDuSite(), /29,90/);
      panne = true;
      Date.now = () => heure() + 2 * 3600e3;
      assert.match(await _test.texteDuSite(), /29,90/);
      const avant = appels;
      assert.match(await _test.texteDuSite(), /29,90/);
      assert.strictEqual(appels, avant);
    } finally { Date.now = heure; }
  } finally { global.fetch = vrai; }
});
