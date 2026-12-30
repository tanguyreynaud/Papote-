// Relecture du 30/12 : deux enfants appellent presque en même temps (soir de fête).
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot } = require('./banc');

const FAMILLE = { firebase: true, code: 'ABCD2345', base: {
  'invites/ABCD2345': { fid: 'F1', kind: 'tablette' },
  'families/F1': { name: 'Mamie' },
  'families/F1/members/julie': { name: 'Julie', role: 'famille', status: 'active' },
  'families/F1/members/paul': { name: 'Paul', role: 'famille', status: 'active' },
} };

async function tablette() {
  const b = await ouvrir('2026-12-24T19:00:00', FAMILLE);
  await b.android('onPosts', lot([]));
  await b.avancer(3000);
  return b;
}
async function appelle(b, id, uid, nom) {
  const offer = await b.page.evaluate(async () => {
    const pc = new RTCPeerConnection();
    pc.addTransceiver('audio'); pc.addTransceiver('video');
    const o = await pc.createOffer();
    await pc.setLocalDescription(o);
    return { type: o.type, sdp: o.sdp };
  });
  await b.ecrire(`families/F1/calls/${id}`, { callerUid: uid, callerName: nom, state: 'ringing', offer, answer: null, createdAt: { __serverTimestamp: true }, endedAt: null });
  await b.avancer(500);
}

test('« Décrocher » touché, la caméra s’ouvre encore : un deuxième appel ne passe pas par-dessus le premier', async () => {
  const b = await tablette();
  try {
    await appelle(b, 'c1', 'julie', 'Julie');
    await b.page.evaluate(() => { // caméra lente, comme sur une petite tablette
      const vraie = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async (c) => { await new Promise((r) => { window.__camera = r; }); return vraie(c); };
    });
    await b.toucher('#ring-answer');
    await b.patienter(1000);
    await appelle(b, 'c2', 'paul', 'Paul');
    assert.ok(!(await b.visible('#call-ring')), 'pas de deuxième sonnerie pendant « Connexion… »');
    assert.strictEqual((await b.lire('families/F1/calls/c2')).state, 'missed', 'Paul le sait tout de suite');
    for (let i = 0; i < 4; i += 1) { await b.page.evaluate(() => window.__camera()); await b.patienter(1000); }
    assert.strictEqual((await b.lire('families/F1/calls/c1')).state, 'accepted', 'l’appel de Julie est pris');
    assert.ok(await b.visible('#call-view'));
  } finally { await b.fermer(); }
});

test('un appel décroché juste après la fin d’un autre garde son écran', async () => {
  const b = await tablette();
  try {
    await appelle(b, 'c1', 'julie', 'Julie');
    await b.toucher('#ring-answer');
    await b.patienter(2000);
    const un = await b.lire('families/F1/calls/c1');
    assert.strictEqual(un.state, 'accepted');
    await b.ecrire('families/F1/calls/c1', { ...un, state: 'ended' });
    await b.avancer(100);
    await appelle(b, 'c2', 'paul', 'Paul');
    assert.ok(await b.visible('#call-ring'), 'Paul sonne');
    await b.toucher('#ring-answer');
    await b.patienter(3000);
    assert.strictEqual((await b.lire('families/F1/calls/c2')).state, 'accepted');
    assert.ok(await b.visible('#call-view'), 'l’écran de l’appel de Paul est toujours là');
    assert.strictEqual((await b.appels('inCall')).pop().args[0], true, 'le son reste en mode appel');
  } finally { await b.fermer(); }
});
