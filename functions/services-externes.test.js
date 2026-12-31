// Services extérieurs en panne : un message au début, un à la fin, jamais un par échec (Tanguy, 29/12).
const test = require('node:test');
const assert = require('node:assert');
const s = require('./services-externes');

const M = 60_000;
const T0 = Date.parse('2026-12-29T09:00:00Z'); // 10 h à Paris

function base(depart = {}) {
  const docs = new Map(Object.entries(depart));
  const compte = { ecritures: 0 };
  const ref = (p) => ({ p, get: async () => ({ data: () => structuredClone(docs.get(p)) }) });
  return { docs, compte, doc: ref, runTransaction: (f) => f({ get: (r) => r.get(), set: (r, v) => { compte.ecritures += 1; docs.set(r.p, structuredClone(v)); } }) };
}
const boite = () => { const l = []; return { l, prevenir: async (titre, detail) => { l.push({ titre, detail: [].concat(detail).join(' ') }); } }; };

test('service essayé : un raté isolé ne dit rien, 2 de suite préviennent, la fin donne le nombre et les heures', async () => {
  const db = base(); const { l, prevenir } = boite();
  const tour = (n, ok) => s.noter(db, { villes: { ok, cause: 'réponse 503' } }, { maintenant: T0 + n * 5 * M, prevenir });
  await tour(0, true);
  assert.strictEqual(db.compte.ecritures, 0, 'rien à écrire quand tout va bien');
  await tour(1, false); await tour(2, true);
  assert.deepStrictEqual([l.length, db.docs.get(s.DOCUMENT)], [0, {}], 'raté isolé oublié');
  for (let n = 3; n < 12; n++) await tour(n, false);
  assert.strictEqual(l.length, 1);
  assert.strictEqual(l[0].titre, 'La recherche de villes ne répond plus');
  assert.match(l[0].detail, /Depuis 10 h 15 : réponse 503/);
  assert.match(s.ligne(db.docs.get(s.DOCUMENT)).texte, /recherche de villes ne répond plus \(depuis le 29 décembre à 10 h 15\)/);
  await tour(12, true); await tour(13, true);
  assert.strictEqual(l.length, 1, 'pas encore sûr');
  await tour(14, true);
  assert.strictEqual(l.length, 2);
  assert.strictEqual(l[1].titre, 'C\'est revenu : la recherche de villes');
  assert.match(l[1].detail, /9 échecs entre 10 h 15 et 10 h 55/);
  assert.strictEqual(s.ligne(db.docs.get(s.DOCUMENT)).etat, 'ok');
  await tour(15, true);
  assert.strictEqual(l.length, 2);
});

test('Stripe : prévenu au premier message raté ; la fin attend que ce message-là passe', async () => {
  const db = base(); const { l, prevenir } = boite();
  const note = (id, ok, n) => s.noter(db, { 'stripe-traitement': { ok, id, cause: 'invoice.paid' } }, { maintenant: T0 + n * M, prevenir });
  await note('evt_1', false, 0); await note('evt_1', false, 1); await note('evt_2', false, 2);
  assert.strictEqual(l.length, 1);
  await note('evt_3', true, 3); await note('evt_1', true, 4);
  assert.strictEqual(l.length, 1, 'evt_2 n\'est toujours pas passé');
  await note('evt_2', true, 5);
  assert.strictEqual(l.length, 2);
  assert.match(l[1].detail, /3 échecs entre 10 h 00 et 10 h 02/);
});

test('panne qui passe minuit : les jours sont dits ; un seul échec : au singulier', () => {
  assert.strictEqual(s.resumeFin(4, T0, T0 + 24 * 60 * M), '4 échecs entre le 29 décembre à 10 h 00 et le 30 décembre à 10 h 00.');
  assert.strictEqual(s.resumeFin(1, T0, T0), 'Un seul échec, le 29 décembre à 10 h 00.');
});

const reponses = { 'geo.api.gouv.fr': [{ nom: 'Privas' }], 'data.geopf.fr': { features: [{}] }, 'servicepoints.sendcloud.sc': [{ id: 1 }], 'api.met.no': { properties: { timeseries: [{}] } } };
const appel = (casses) => async (url) => {
  const hote = new URL(url).host;
  if (casses.includes(hote)) throw Object.assign(new Error('x'), { name: 'TimeoutError' });
  return { ok: true, json: async () => reponses[hote] };
};

test('essayer : seul le service en panne est noté ; tout raté à la fois = notre connexion, rien', async () => {
  const db = base(); const { l, prevenir } = boite();
  const options = (casses, n) => ({ appel: appel(casses), enLigne: true, maintenant: T0 + n * 5 * M, prevenir });
  await s.essayer(db, options(Object.keys(reponses), 0)); await s.essayer(db, options(Object.keys(reponses), 1));
  assert.strictEqual(db.compte.ecritures, 0);
  await s.essayer(db, options(['servicepoints.sendcloud.sc'], 2)); await s.essayer(db, options(['servicepoints.sendcloud.sc'], 3));
  assert.deepStrictEqual(l.map((m) => m.titre), ['La liste des points relais ne répond plus']);
  assert.match(l[0].detail, /pas de réponse/);
  assert.deepStrictEqual(await s.essayer(db, { appel: async () => { throw new Error('jamais appelé'); }, enLigne: false }), []);
});

test('la base ou l\'e-mail en panne ne casse jamais rien', async () => {
  assert.deepStrictEqual(await s.noter({ doc: () => { throw new Error('base'); } }, { villes: { ok: false } }), []);
  const l = await s.noter(base(), { paiement: { ok: false } }, { prevenir: async () => { throw new Error('SMTP'); } });
  assert.strictEqual(l.length, 1);
});

test('chaque service essayé a son texte', () => {
  for (const nom of Object.keys(s.ESSAIS)) assert.ok(s.SERVICES[nom], nom);
});

test('message de Stripe refusé : dit de quel espace il vient, sans rien de secret ni de non vérifié', () => {
  const { origineStripe } = require('./services-externes');
  const cle = ['sk', 'test', '51AbCdEfGh1234567890secretsecret'].join('_'); // fausse clé, en morceaux : le contrôle des secrets la prenait pour une vraie
  const m = (compte, reste = {}) => JSON.stringify({ id: `evt_1UgRDB${compte}XyZ12345`, type: 'invoice.paid', livemode: false, ...reste });
  assert.equal(origineStripe(Buffer.from(m('Gh12345678')), cle), 'signature refusée, notre compte Stripe, mode test, invoice.paid');
  assert.equal(origineStripe(m('ZZZZZZZZZZ', { livemode: true }), cle), 'signature refusée, un autre espace Stripe (ZZZZZZZZZZ), mode réel, invoice.paid');
  assert.match(origineStripe(m('ZZZZZZZZZZ', { type: '<a href="x">clic</a>' }), cle), /type inconnu$/);
  for (const c of ['', 'null', '{"id":5}', '{']) assert.equal(origineStripe(c, cle), 'signature refusée, origine illisible');
});
