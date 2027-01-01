// Passe du 01/01/2027 : un proche appelle, Mamie décroche et le micro ne s'ouvre pas (tenu par autre chose). L'écran
// disait « La caméra ne répond pas » et se fermait, mais la caméra de la sonnerie restait allumée jusqu'au redémarrage.
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot } = require('./banc');

const FAMILLE = {
  firebase: true, visage: 'faux', code: 'ABCD2345',
  base: {
    'invites/ABCD2345': { fid: 'F1', kind: 'tablette' },
    'families/F1': { name: 'Mamie' },
    'families/F1/members/julie': { name: 'Julie', role: 'famille', status: 'active' },
  },
};

test('micro impossible à ouvrir au décroché : la caméra s’éteint avec l’écran d’appel', async () => {
  const b = await ouvrir('2026-12-31T10:00:00', { telephone: true, ...FAMILLE });
  try {
    await b.android('onPosts', lot([], {}));
    await b.avancer(8000);
    await b.page.evaluate(() => {
      window.__cameras = [];
      const vraie = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async (c) => {
        if (c.audio) throw new DOMException('micro tenu', 'NotReadableError');
        const s = await vraie(c); window.__cameras.push(...s.getVideoTracks()); return s;
      };
    });
    const offer = await b.page.evaluate(async () => {
      const pc = new RTCPeerConnection();
      pc.addTransceiver('audio'); pc.addTransceiver('video');
      const o = await pc.createOffer();
      await pc.setLocalDescription(o);
      return { type: o.type, sdp: o.sdp };
    });
    await b.ecrire('families/F1/calls/c1', { callerUid: 'julie', callerName: 'Julie', state: 'ringing', offer, answer: null, createdAt: { __serverTimestamp: true }, endedAt: null });
    const allumees = () => b.page.evaluate(() => window.__cameras.filter((t) => t.readyState === 'live').length);
    for (let i = 0; i < 20 && !await allumees(); i += 1) await b.patienter(250);
    assert.strictEqual(await allumees(), 1, 'la caméra regarde pendant la sonnerie');
    await b.toucher('#ring-answer');
    await b.avancer(6000);
    assert.ok(!await b.visible('#call-view'), 'l’écran d’appel s’est refermé');
    assert.strictEqual((await b.lire('families/F1/calls/c1')).state, 'ended');
    assert.strictEqual(await allumees(), 0, 'plus aucune caméra allumée');
  } finally { await b.fermer(); }
});
