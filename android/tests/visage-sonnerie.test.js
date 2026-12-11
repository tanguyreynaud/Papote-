// Sonnerie d'un appel vidéo : la tablette décroche quand elle voit un visage (essai réel de Tanguy du 11/12, tablette
// 2.99.135 : devant la tablette qui sonnait, tout près, pièce éclairée, elle n'a pas décroché ; déjà dit le 09/12).
// Ici tourne la vraie surveillance de la sonnerie d'appels.js (caméra imitée par Chromium, minuteries) ; seul le
// détecteur est imité (etat.visage = 'faux' : il voit un visage quand l'essai le dit, et tombe en panne à la demande).
// Lancement : node --test android/tests/visage-sonnerie.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot, envoi } = require('./banc');

const famille = (plus = {}) => ({
  firebase: true,
  visage: 'faux',
  code: 'ABCD2345',
  base: {
    'invites/ABCD2345': { fid: 'F1', kind: 'tablette' },
    'families/F1': { name: 'Mamie' },
    'families/F1/members/julie': { name: 'Julie', role: 'famille', status: 'active' },
  },
  ...plus,
});

async function tablette(etat) {
  const b = await ouvrir('2026-10-26T10:00:00', etat);
  await b.android('onPosts', lot([]));
  await b.avancer(3000); // le compte des appels entre dans la famille
  return b;
}
async function sonner(b, id) {
  const offer = await b.page.evaluate(async () => {
    const pc = new RTCPeerConnection();
    pc.addTransceiver('audio');
    pc.addTransceiver('video');
    const o = await pc.createOffer();
    await pc.setLocalDescription(o);
    return { type: o.type, sdp: o.sdp };
  });
  await b.ecrire(`families/F1/calls/${id}`, { callerUid: 'julie', callerName: 'Julie', state: 'ringing', offer, answer: null, createdAt: { __serverTimestamp: true }, endedAt: null });
  await b.avancer(500);
  assert.ok(await b.visible('#call-ring'), 'ça sonne');
}
const etatAppel = async (b, id) => (await b.lire(`families/F1/calls/${id}`)).state;
// Attend (vrai temps et heure de la page) que l'appel soit décroché, au plus `max` ms.
async function decrocheEnMoinsDe(b, id, max) {
  for (let t = 0; t < max; t += 500) {
    if (await etatAppel(b, id) === 'accepted') return true;
    await b.patienter(500);
  }
  return await etatAppel(b, id) === 'accepted';
}
const releves = (b) => b.page.evaluate(() => (window.__incidents || []).filter((i) => i.nom === 'incidentAppel' && i.donnees.raison === 'visage').map((i) => i.donnees));

test('sonnerie, quelqu\'un devant la tablette : elle décroche toute seule, sans toucher', async () => {
  const b = await tablette(famille());
  try {
    await sonner(b, 'c1');
    await b.patienter(4000);
    assert.ok(await b.visible('#ring-face'), 'Mamie se voit dans le rond');
    assert.ok(await b.visible('#ring-hint'), '« Regardez l\'écran pour décrocher »');
    assert.strictEqual(await etatAppel(b, 'c1'), 'ringing', 'personne devant : ça sonne toujours');
    await b.etat({ visageVu: true });
    assert.ok(await decrocheEnMoinsDe(b, 'c1', 8000), 'décroché au visage');
    assert.deepStrictEqual(await releves(b), [], 'décroché au visage : rien au relevé des incidents');
  } finally { await b.fermer(); }
});

// Le vrai détecteur (MediaPipe) refuse TOUTES les images après une seule erreur (« Graph has errors »). Avant : il
// était gardé tel quel jusqu'au rechargement de la page, et plus aucune sonnerie ne décrochait au visage.
test('détecteur tombé en panne avant l\'appel (un envoi regardé) : il est refait, la sonnerie décroche au visage', async () => {
  const b = await tablette(famille());
  try {
    await b.android('onPosts', lot([envoi({ type: 'message', text: 'Coucou', image: null })]));
    await b.patienter(4000);
    assert.ok(await b.visible('#overlay'), 'envoi affiché, la caméra regarde');
    await b.etat({ visageCasse: true });
    await b.patienter(4000);
    assert.strictEqual(await b.page.evaluate(() => window.__etat.visageCasse), false, 'le détecteur est tombé en panne pendant l\'envoi');
    await sonner(b, 'c1');
    await b.etat({ visageVu: true });
    assert.ok(await decrocheEnMoinsDe(b, 'c1', 10000), 'décroché au visage malgré la panne d\'avant');
    assert.ok(await b.page.evaluate(() => window.__detecteurs) >= 2, 'un détecteur neuf a été préparé');
    const dits = await releves(b);
    assert.strictEqual(dits.length, 1, 'la panne est dite une fois au relevé des incidents');
    assert.match(dits[0].detail, /détection en panne.*Graph has errors/);
  } finally { await b.fermer(); }
});

test('détecteur qui tombe en panne en pleine sonnerie : refait dans la même sonnerie, elle décroche au visage', async () => {
  const b = await tablette(famille());
  try {
    await sonner(b, 'c1');
    await b.patienter(3000);
    await b.etat({ visageCasse: true });
    await b.patienter(2000);
    await b.etat({ visageVu: true });
    assert.ok(await decrocheEnMoinsDe(b, 'c1', 10000), 'décroché au visage dans la même sonnerie');
  } finally { await b.fermer(); }
});

// Pour savoir, sur une vraie tablette, pourquoi le visage n'a pas décroché : une ligne au relevé des incidents.
test('visage trop petit pendant la sonnerie, Mamie touche « Décrocher » : le relevé dit ce que la caméra a vu', async () => {
  const b = await tablette(famille({ visageLargeur: 0.05 }));
  try {
    await sonner(b, 'c1');
    await b.etat({ visageVu: true });
    await b.patienter(5000);
    assert.strictEqual(await etatAppel(b, 'c1'), 'ringing', 'visage à 5 % de l\'image : trop loin, pas décroché');
    await b.toucher('#ring-answer');
    await b.patienter(3000);
    assert.strictEqual(await etatAppel(b, 'c1'), 'accepted');
    const dits = await releves(b);
    assert.strictEqual(dits.length, 1, 'une ligne « visage » au relevé');
    assert.strictEqual(dits[0].cid, 'c1');
    assert.match(dits[0].detail, /^décroché au doigt, .*image \d+x\d+, détecteur prêt en \d+ ms, coups d'œil \d+, avec visage 0, trop petits [1-9]\d*, plus grand 5 % \(il faut \d+\)/);
  } finally { await b.fermer(); }
});

test('sonnerie dans une pièce vide, personne ne décroche : rien au relevé des incidents', async () => {
  const b = await tablette(famille());
  try {
    await sonner(b, 'c1');
    await b.patienter(5000);
    await b.ecrire('families/F1/calls/c1', { ...(await b.lire('families/F1/calls/c1')), state: 'ended' });
    await b.patienter(2000);
    assert.ok(!(await b.visible('#call-ring')), 'la sonnerie s\'arrête');
    assert.deepStrictEqual(await releves(b), []);
  } finally { await b.fermer(); }
});

test('caméra refusée pendant la sonnerie : c\'est dit au relevé des incidents, « Décrocher » reste là', async () => {
  const b = await tablette(famille());
  try {
    await b.page.evaluate(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('Could not start video source', 'NotReadableError')); });
    await sonner(b, 'c1');
    await b.patienter(2000);
    assert.ok(await b.visible('#ring-answer'), 'bouton « Décrocher »');
    const dits = await releves(b);
    assert.strictEqual(dits.length, 1);
    assert.match(dits[0].detail, /caméra indisponible : NotReadableError/);
  } finally { await b.fermer(); }
});
