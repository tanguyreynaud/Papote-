// « Refuser » un appel qui sonne (Tanguy, 31/12) : bouton mis par la famille (options.refuser), en vidéo et par la carte
// SIM. Avec lui, la tablette ne décroche plus au regard. Jamais autour d'un SOS. Sans le réglage : rien ne change.
// Lancement : node --test android/tests/refuser-appel.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot } = require('./banc');

const JULIE = { sortant: false, numero: '0612345678', uid: 'julie', name: 'Julie' };
const PROCHES = { faces: {}, birthdays: [], people: [{ uid: 'julie', name: 'Julie', tel: '0612345678', responsable: true }] };
const FAMILLE = {
  firebase: true, visage: 'faux', code: 'ABCD2345',
  base: {
    'invites/ABCD2345': { fid: 'F1', kind: 'tablette' },
    'families/F1': { name: 'Mamie' },
    'families/F1/members/julie': { name: 'Julie', role: 'famille', status: 'active' },
  },
};
async function tablette(options, etat = {}) {
  const b = await ouvrir('2026-12-31T10:00:00', { telephone: true, ...etat });
  await b.android('onPosts', lot([], { options }));
  await b.android('onFamily', PROCHES);
  await b.avancer(8000);
  return b;
}
async function sonner(b, id) {
  const offer = await b.page.evaluate(async () => {
    const pc = new RTCPeerConnection();
    pc.addTransceiver('audio'); pc.addTransceiver('video');
    const o = await pc.createOffer();
    await pc.setLocalDescription(o);
    return { type: o.type, sdp: o.sdp };
  });
  await b.ecrire(`families/F1/calls/${id}`, { callerUid: 'julie', callerName: 'Julie', state: 'ringing', offer, answer: null, createdAt: { __serverTimestamp: true }, endedAt: null });
  await b.avancer(500);
}
const etatAppel = async (b, id) => (await b.lire(`families/F1/calls/${id}`)).state;
const compte = async (b, nom) => (await b.appels(nom)).length;
async function sansErreur(b) {
  assert.deepStrictEqual((await b.appels('erreurJS')).concat(await b.appels('logError')), [], 'erreurs JavaScript');
}

test('vidéo : « Refuser » arrête la sonnerie, l\'appel est « declined », l\'accueil garde « a essayé de vous appeler »', async () => {
  const b = await tablette({ refuser: true }, FAMILLE);
  try {
    await sonner(b, 'c1');
    assert.ok(await b.visible('#ring-refuse') && await b.visible('#ring-answer'), 'les deux boutons');
    // Un doigt déjà parti quand l'appel s'affiche : rien.
    await b.toucher('#ring-refuse');
    assert.strictEqual(await etatAppel(b, 'c1'), 'ringing', 'sourd la première seconde');
    // Un visage devant l'écran ne décroche pas : elle choisit au doigt.
    await b.etat({ visageVu: true });
    await b.patienter(4000);
    assert.strictEqual(await etatAppel(b, 'c1'), 'ringing', 'pas de décrochage au regard');
    assert.ok(!(await b.visible('#ring-hint')) && !(await b.visible('#ring-face')), 'ni « Regardez l\'écran », ni sa caméra');
    await b.toucher('#ring-refuse');
    await b.avancer(500);
    assert.strictEqual(await etatAppel(b, 'c1'), 'declined');
    assert.ok(!(await b.visible('#call-ring')), 'l\'écran est fermé');
    await b.avancer(2000);
    assert.match(await b.texte('body'), /Julie a essayé de vous appeler/, 'refusé par erreur : rien n\'est perdu');
    // Julie rappelle : ça sonne de nouveau, et « Décrocher » décroche.
    await sonner(b, 'c2');
    assert.ok(await b.visible('#ring-refuse'));
    await b.toucher('#ring-answer');
    for (let i = 0; i < 16 && await etatAppel(b, 'c2') !== 'accepted'; i++) await b.patienter(500);
    assert.strictEqual(await etatAppel(b, 'c2'), 'accepted');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('sans le réglage : pas de « Refuser », ni en vidéo ni par téléphone', async () => {
  const b = await tablette({}, FAMILLE);
  try {
    await sonner(b, 'c1');
    assert.ok(await b.visible('#ring-answer'));
    assert.ok(!(await b.visible('#ring-refuse')));
    await b.toucher('#ring-answer');
  } finally { await b.fermer(); }
  const t = await tablette({});
  try {
    await t.android('onGsm', { etat: 'sonne', ...JULIE });
    assert.strictEqual(await t.page.locator('.call-out button:visible').count(), 1);
  } finally { await t.fermer(); }
});

test('carte SIM : « Refuser » fait refuser l\'appel par Android, sans décrocher', async () => {
  const b = await tablette({ refuser: true });
  try {
    await b.android('onGsm', { etat: 'sonne', ...JULIE });
    await b.toucher('.call-out .call-refus');
    assert.strictEqual(await compte(b, 'phoneHangup'), 0, 'sourd la première seconde');
    await b.avancer(1500);
    await b.toucher('.call-out .call-refus');
    assert.deepStrictEqual([await compte(b, 'phoneHangup'), await compte(b, 'phoneAnswer')], [1, 0]);
    await b.android('onGsm', { etat: 'fin', cause: 'manque', ...JULIE });
    await b.avancer(8000);
    assert.ok(!(await b.visible('.call-out')), 'retour à l\'accueil');
    assert.match(await b.texte('body'), /Julie a essayé de vous appeler/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('carte SIM : Android n\'a plus d\'appel à refuser : l\'écran se ferme quand même', async () => {
  const b = await tablette({ refuser: true });
  try {
    await b.android('onGsm', { etat: 'sonne', ...JULIE });
    await b.avancer(1500);
    await b.etat({ raccrocherKo: true });
    await b.toucher('.call-out .call-refus');
    await b.avancer(8000);
    assert.ok(!(await b.visible('.call-out')));
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('jamais autour d\'un SOS : le proche qui rappelle, et le rappel possible du 15, n\'ont que « Décrocher »', async () => {
  const b = await tablette({ refuser: true, sos: true }, { appelLent: true });
  try {
    await b.toucher('#sos-btn'); // le décompte est à l'écran quand Julie appelle
    await b.avancer(1000);
    await b.android('onGsm', { etat: 'sonne', ...JULIE });
    await b.avancer(500);
    assert.match(await b.texte('.call-out'), /Julie\s*vous appelle/);
    assert.strictEqual(await b.page.locator('.call-out .call-refus').count(), 0);
  } finally { await b.fermer(); }
  const c = await tablette({ refuser: true });
  try {
    await c.android('onGsm', { etat: 'sonne', sortant: false, numero: '', name: '', rappel: true });
    await c.avancer(500);
    assert.strictEqual(await c.page.locator('.call-out .call-refus').count(), 0);
  } finally { await c.fermer(); }
});

test('« Refuser » et « Décrocher » : l\'un sous l\'autre, dans la carte, séparés, avec un prénom long', async () => {
  const b = await tablette({ refuser: true });
  try {
    await b.android('onGsm', { etat: 'sonne', sortant: false, numero: '0600000000', name: 'Marie-Christine et Jean-Baptiste' });
    await b.avancer(500);
    const v = await b.page.evaluate(() => {
      const r = (q) => { const x = document.querySelector('.call-out ' + q).getBoundingClientRect(); return { g: x.left, h: x.top, d: x.right, b: x.bottom, H: x.height }; };
      return { non: r('.call-refus'), oui: r('.call-answer'), sous: r('.call-sub'), H: innerHeight };
    });
    assert.ok(v.non.b <= v.H * 0.95, 'dans la carte');
    assert.ok(v.non.H >= v.H * 0.11 && v.non.H < v.oui.H, 'assez grand pour le doigt, plus petit que « Décrocher »');
    assert.ok(v.non.h - v.oui.b >= v.H * 0.04, 'séparés');
    assert.ok(v.sous.b < v.oui.h, 'le prénom long ne touche pas les boutons');
  } finally { await b.fermer(); }
});
