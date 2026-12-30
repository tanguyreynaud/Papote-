// Vérification du 30/12 : un proche qui appelle pendant que Mamie est déjà en appel est refusé (« Pas de réponse »),
// mais sa carte « Paul a essayé de vous appeler » doit rester sur l'accueil. Avant : aucune trace.
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot } = require('./banc');

const FAMILLE = { firebase: true, telephone: true, code: 'ABCD2345', base: {
  'invites/ABCD2345': { fid: 'F1', kind: 'tablette' },
  'families/F1': { name: 'Mamie' },
  'families/F1/members/julie': { name: 'Julie', role: 'famille', status: 'active' },
  'families/F1/members/paul': { name: 'Paul', role: 'famille', status: 'active' },
} };
async function tablette(plus = {}) {
  const b = await ouvrir('2026-12-24T19:00:00', { ...FAMILLE, ...plus });
  await b.android('onPosts', lot([]));
  await b.avancer(3000);
  b.essais = () => b.page.evaluate(() => JSON.parse(localStorage.getItem('papote.essaisAppel') || '[]').map((m) => m.name));
  b.appel = async (id, uid, nom) => {
    const offer = await b.page.evaluate(async () => {
      const pc = new RTCPeerConnection();
      pc.addTransceiver('audio'); pc.addTransceiver('video');
      const o = await pc.createOffer();
      await pc.setLocalDescription(o);
      return { type: o.type, sdp: o.sdp };
    });
    await b.ecrire(`families/F1/calls/${id}`, { callerUid: uid, callerName: nom, state: 'ringing', offer, answer: null, createdAt: { __serverTimestamp: true }, endedAt: null });
    await b.avancer(500);
  };
  b.notes = () => b.page.evaluate(() => window.__fs.liste('families/F1/calls/').map((c) => window.__fs.lire(c)).filter((d) => d.sim).map((d) => [d.callerUid, d.state]));
  return b;
}
const enLigneTel = { etat: 'enLigne', sortant: false, numero: '+33600000001', uid: 'julie', name: 'Julie' };

test('pendant un appel vidéo avec Julie, Paul appelle en vidéo : sa carte l’attend', async () => {
  const b = await tablette();
  try {
    await b.appel('c1', 'julie', 'Julie');
    await b.toucher('#ring-answer');
    await b.patienter(2000);
    await b.appel('c2', 'paul', 'Paul');
    assert.strictEqual((await b.lire('families/F1/calls/c2')).state, 'missed');
    assert.deepStrictEqual(await b.essais(), ['Paul']);
    await b.appel('c3', 'julie', 'Julie'); // son autre téléphone : elle est déjà en ligne
    assert.deepStrictEqual(await b.essais(), ['Paul'], 'pas Julie, à qui elle parle');
  } finally { await b.fermer(); }
});

test('pendant un appel vidéo, Paul appelle par téléphone : sa carte, et la cloche de la famille', async () => {
  const b = await tablette();
  try {
    await b.appel('c1', 'julie', 'Julie');
    await b.toucher('#ring-answer');
    await b.patienter(2000);
    await b.android('onGsm', { etat: 'sonne', sortant: false, numero: '+33600000002', uid: 'paul', name: 'Paul' });
    await b.avancer(500);
    assert.strictEqual((await b.appels('phoneHangup')).length, 1, 'l’appel vidéo n’est pas dérangé');
    assert.deepStrictEqual(await b.essais(), ['Paul']);
    assert.deepStrictEqual(await b.notes(), [['paul', 'missed']]);
    await b.android('onGsm', { etat: 'fin', sortant: false, numero: '+33600000002', uid: 'paul', name: 'Paul', cause: 'refuse' });
    assert.ok(await b.visible('#call-view'), 'l’appel de Julie est toujours à l’écran');
    assert.strictEqual((await b.notes()).length, 1, 'noté une seule fois');
  } finally { await b.fermer(); }
});

test('au téléphone avec Julie, Paul appelle en vidéo puis par téléphone : sa carte l’attend, l’appel continue', async () => {
  const b = await tablette();
  try {
    await b.etat({ appelGsm: enLigneTel });
    await b.android('onGsm', { ...enLigneTel, etat: 'sonne' });
    await b.android('onGsm', enLigneTel);
    await b.avancer(500);
    await b.appel('c2', 'paul', 'Paul');
    assert.strictEqual((await b.lire('families/F1/calls/c2')).state, 'missed');
    assert.deepStrictEqual(await b.essais(), ['Paul']);
    await b.android('onGsm', { etat: 'refuse', sortant: false, numero: '+33600000002', uid: 'paul', name: 'Paul' });
    await b.avancer(500);
    assert.deepStrictEqual(await b.essais(), ['Paul'], 'une seule carte par personne');
    assert.deepStrictEqual(await b.notes(), [['paul', 'missed']]);
    assert.strictEqual((await b.appels('phoneHangup')).length, 0, 'l’appel de Julie n’est pas touché');
  } finally { await b.fermer(); }
});

test('deux appels lus d’un coup : celui qui ne sonne pas laisse sa carte', async () => {
  const b = await tablette({ push: true });
  try {
    await b.page.evaluate(() => { window.__vrai = window.Papote; });
    for (const [id, uid, nom] of [['c1', 'julie', 'Julie'], ['c2', 'paul', 'Paul']]) await b.appel(id, uid, nom);
    await b.android('onPush', { type: 'appel' });
    await b.avancer(1000);
    assert.match(await b.texte('#ring-name'), /Paul/);
    assert.deepStrictEqual(await b.essais(), ['Julie']);
  } finally { await b.fermer(); }
});
