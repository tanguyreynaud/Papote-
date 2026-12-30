// SOS : un proche qui rappelle (téléphone ou vidéo) passe au lieu d'entendre « occupé » (décidé le 13/11, codé le 26/12),
// et un répondeur qui a retenu le SOS 2 min 07 n'est pas rappelé au 2e tour.
// Android (AppelGsm.java, BlockCalls.java) est imité : aucun numéro n'est composé ici.
// Lancement : node --test android/tests/sos-proche-rappelle.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot } = require('./banc');

const PROCHES = {
  faces: {}, birthdays: [],
  people: [
    { uid: 'paul', name: 'Paul', tel: '0700000000', responsable: true },
    { uid: 'julie', name: 'Julie', tel: '0612345678', responsable: false },
  ],
};
const VERS_PAUL = { sortant: true, uid: 'paul', name: 'Paul', numero: '0700000000' };
const VERS_JULIE = { sortant: true, uid: 'julie', name: 'Julie', numero: '0612345678' };
const DE_JULIE = { ...VERS_JULIE, sortant: false };
const FAMILLE = {
  firebase: true, code: 'ABCD2345',
  base: {
    'invites/ABCD2345': { fid: 'F1', kind: 'tablette' },
    'families/F1': { name: 'Mamie' },
    'families/F1/members/julie': { name: 'Julie', role: 'famille', status: 'active' },
  },
};

const gsm = async (b, etat) => {
  await b.page.evaluate((e) => { window.__etat.appelGsm = e.etat === 'fin' && !e.enPlus && !e.dessous ? {} : e; }, etat);
  await b.android('onGsm', etat);
};
const numeros = async (b) => (await b.appels('phoneCall')).map((a) => a.args[0]);
const compte = async (b, nom) => (await b.appels(nom)).length;
const ecran = async (b) => (await b.texte('.call-out')).replace(/\s+/g, ' ').trim();
const journal = async (b) => (await b.appels('logAppel')).map((a) => a.args[0]).join('\n');
const decompte = (b) => b.visible('.call-out.sos-countdown');
async function sansErreur(b) {
  assert.deepStrictEqual((await b.appels('erreurJS')).concat(await b.appels('logError')), [], 'erreurs JavaScript');
}
async function sosVersPaul(etat = {}) {
  const b = await ouvrir('2026-12-26T14:00:00', { telephone: true, appelLent: true, ...etat });
  await b.android('onPosts', lot([], { options: { sos: true } }));
  await b.android('onFamily', PROCHES);
  await b.avancer(8000);
  await b.toucher('#sos-btn');
  await b.avancer(6000);
  assert.deepStrictEqual(await numeros(b), ['0700000000']);
  await gsm(b, { etat: 'appel', ...VERS_PAUL });
  return b;
}

test('ça sonne chez Paul, Julie rappelle : la ligne lui est laissée, elle est décrochée, plus personne n’est appelé', async () => {
  const b = await sosVersPaul();
  try {
    await b.android('onGsm', { etat: 'place', uid: 'julie', name: 'Julie' });
    assert.match(await ecran(b), /Julie vous appelle/);
    await gsm(b, { etat: 'fin', cause: 'raccroche', ...VERS_PAUL });
    await b.avancer(800);
    await gsm(b, { etat: 'sonne', ...DE_JULIE });
    assert.match(await ecran(b), /Julie\s*vous appelle\s*Décrocher/);
    await b.toucher('.call-answer');
    await gsm(b, { etat: 'enLigne', ...DE_JULIE });
    await b.avancer(60000);
    assert.match(await ecran(b), /En ligne avec Julie/);
    assert.deepStrictEqual(await numeros(b), ['0700000000'], 'le SOS n’appelle plus personne');
    await gsm(b, { etat: 'fin', cause: 'raccroche', ...DE_JULIE });
    await b.avancer(30000);
    assert.ok(!(await decompte(b)), 'le SOS ne repart pas');
    assert.deepStrictEqual(await numeros(b), ['0700000000']);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('la ligne est laissée mais l’appel de Julie n’arrive pas : le SOS repart tout seul', async () => {
  const b = await sosVersPaul();
  try {
    await b.android('onGsm', { etat: 'place', uid: 'julie', name: 'Julie' });
    await gsm(b, { etat: 'fin', cause: 'raccroche', ...VERS_PAUL });
    await b.avancer(14000);
    assert.ok(await decompte(b), 'nouveau décompte');
    await b.avancer(6000);
    assert.strictEqual((await numeros(b)).length, 2, 'le SOS rappelle');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Julie rappelle, Mamie ne décroche pas : le SOS repart', async () => {
  const b = await sosVersPaul();
  try {
    await b.android('onGsm', { etat: 'place', uid: 'julie', name: 'Julie' });
    await gsm(b, { etat: 'fin', cause: 'raccroche', ...VERS_PAUL });
    await gsm(b, { etat: 'sonne', ...DE_JULIE });
    await b.avancer(25000);
    assert.strictEqual((await numeros(b)).length, 1, 'rien par-dessus la sonnerie');
    await gsm(b, { etat: 'fin', cause: 'manque', ...DE_JULIE });
    await b.avancer(12000);
    assert.strictEqual((await numeros(b)).length, 2, 'le SOS rappelle');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('répondeur de Paul en ligne, Julie rappelle : elle sonne par-dessus ; décrochée, le SOS s’arrête', async () => {
  const b = await sosVersPaul({ reseauLent: true });
  try {
    await b.avancer(15000);
    await gsm(b, { etat: 'enLigne', ...VERS_PAUL });
    await b.avancer(10000);
    const raccroches = await compte(b, 'phoneHangup');
    await gsm(b, { etat: 'sonne', enPlus: true, ...DE_JULIE });
    assert.match(await ecran(b), /^Julie\s*vous appelle\s*Décrocher/);
    assert.strictEqual(await compte(b, 'phoneHangup'), raccroches, 'l’appel en ligne n’est pas coupé avant « Décrocher »');
    await b.toucher('.call-answer');
    await gsm(b, { etat: 'enLigne', ...DE_JULIE });
    assert.match(await ecran(b), /En ligne avec Julie/);
    await b.avancer(5 * 60000);
    assert.strictEqual((await numeros(b)).length, 1, 'plus personne n’est appelé');
    await gsm(b, { etat: 'fin', cause: 'raccroche', ...DE_JULIE });
    await b.avancer(30000);
    assert.strictEqual((await numeros(b)).length, 1);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Julie raccroche avant « Décrocher » : l’appel en ligne revient, puis le SOS passe au proche suivant', async () => {
  const b = await sosVersPaul({ reseauLent: true });
  try {
    await b.avancer(15000);
    await gsm(b, { etat: 'enLigne', ...VERS_PAUL });
    await b.avancer(5000);
    await gsm(b, { etat: 'sonne', enPlus: true, ...DE_JULIE });
    await b.avancer(8000);
    await gsm(b, { etat: 'fin', enPlus: true, cause: 'manque', ...DE_JULIE });
    assert.match(await ecran(b), /En ligne avec Paul/);
    await gsm(b, { etat: 'fin', cause: 'raccroche', ...VERS_PAUL });
    await b.avancer(1000);
    assert.deepStrictEqual(await numeros(b), ['0700000000', '0612345678']);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Julie appelle en vidéo pendant que le SOS appelle Paul : la vidéo sonne, l’appel vers Paul est raccroché', async () => {
  const b = await sosVersPaul(FAMILLE);
  try {
    await b.ecrire('families/F1/calls/V1', {
      callerUid: 'julie', callerName: 'Julie', state: 'ringing', offer: { type: 'offer', sdp: '' }, answer: null,
      createdAt: { __serverTimestamp: true }, endedAt: null,
    });
    await b.avancer(1000);
    assert.ok(await b.visible('#call-ring'), 'la vidéo sonne');
    assert.strictEqual(await compte(b, 'phoneHangup'), 1);
    await gsm(b, { etat: 'fin', cause: 'raccroche', ...VERS_PAUL });
    await b.avancer(5000);
    assert.ok(await b.visible('#call-ring'), 'elle sonne toujours');
    assert.strictEqual((await numeros(b)).length, 1, 'le SOS n’appelle pas Julie par-dessus');
  } finally { await b.fermer(); }
});

test('répondeur de Paul pendant 2 min 07 : Julie, puis au 2e tour Julie seulement', async () => {
  const b = await sosVersPaul({ reseauLent: true });
  try {
    await b.avancer(15000);
    await gsm(b, { etat: 'enLigne', ...VERS_PAUL });
    await b.avancer(127000);
    await gsm(b, { etat: 'fin', cause: 'raccroche', ...VERS_PAUL });
    await b.avancer(500);
    for (const n of [2, 3]) {
      assert.deepStrictEqual((await numeros(b)).slice(1), Array(n - 1).fill('0612345678'));
      await gsm(b, { etat: 'appel', ...VERS_JULIE });
      await b.avancer(10000);
      await gsm(b, { etat: 'fin', cause: 'occupe', ...VERS_JULIE });
      await b.avancer(6000);
    }
    assert.match(await journal(b), /Paul, sans doute un répondeur, pas rappelé au 2e tour/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('conversation courte avec Paul : il est bien rappelé au 2e tour', async () => {
  const b = await sosVersPaul();
  try {
    await b.avancer(8000);
    await gsm(b, { etat: 'enLigne', ...VERS_PAUL });
    await b.avancer(20000);
    await gsm(b, { etat: 'fin', cause: 'raccroche', ...VERS_PAUL });
    await b.avancer(500);
    await gsm(b, { etat: 'fin', cause: 'occupe', ...VERS_JULIE });
    await b.avancer(6000);
    assert.deepStrictEqual(await numeros(b), ['0700000000', '0612345678', '0700000000']);
  } finally { await b.fermer(); }
});

test('délai du répondeur en 3G réglé à distance : un répondeur en ligne à 15 s est raccroché, pas en 4G', async () => {
  for (const [lent, attendu] of [[true, 1], [false, 0]]) {
    const b = await sosVersPaul({ reseauLent: lent });
    try {
      await b.android('onFamily', { ...PROCHES, reglagesAppel: { messagerieLentMs: 16000 } });
      await b.avancer(14000);
      await gsm(b, { etat: 'enLigne', ...VERS_PAUL });
      assert.strictEqual(await compte(b, 'phoneHangup'), attendu, lent ? '3G' : '4G');
    } finally { await b.fermer(); }
  }
});

// Tanguy, 30/12 : Mamie est devant la tablette, son visage raccrochait le premier proche sans qu'elle ait rien choisi.
const decroches = (b) => compte(b, 'phoneAnswer');
const visage = (b) => b.page.evaluate(() => window.__visage());

test('Paul en ligne, Julie rappelle : le visage ne décroche pas, même plus tard ; « Décrocher » oui', async () => {
  const b = await sosVersPaul({ reseauLent: true });
  try {
    await b.avancer(15000);
    await gsm(b, { etat: 'enLigne', ...VERS_PAUL });
    await b.avancer(5000);
    const raccroches = await compte(b, 'phoneHangup');
    await gsm(b, { etat: 'sonne', enPlus: true, ...DE_JULIE });
    await visage(b);
    await b.avancer(8000);
    await gsm(b, { etat: 'sonne', enPlus: true, ...DE_JULIE }); // redit par Android
    await visage(b);
    await b.avancer(2000);
    assert.strictEqual(await decroches(b), 0, 'pas décroché par le visage');
    assert.strictEqual(await compte(b, 'phoneHangup'), raccroches, 'Paul pas raccroché');
    // « Décrocher » touché mais pas pris par Android : le bouton revient, toujours sans le visage.
    await b.toucher('.call-answer');
    assert.strictEqual(await decroches(b), 1);
    await b.avancer(6000);
    await visage(b);
    assert.strictEqual(await decroches(b), 1, 'le visage ne décroche pas après un premier essai');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Paul raccroche pendant que Julie sonne : plus personne à couper, le visage décroche', async () => {
  const b = await sosVersPaul({ reseauLent: true });
  try {
    await b.avancer(15000);
    await gsm(b, { etat: 'enLigne', ...VERS_PAUL });
    await b.avancer(5000);
    await gsm(b, { etat: 'sonne', enPlus: true, ...DE_JULIE });
    await visage(b);
    assert.strictEqual(await decroches(b), 0);
    await gsm(b, { etat: 'fin', dessous: true, cause: 'raccroche', ...VERS_PAUL });
    await gsm(b, { etat: 'sonne', ...DE_JULIE });
    await visage(b);
    assert.strictEqual(await decroches(b), 1);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('ça sonne encore chez Paul, Julie rappelle : le visage décroche, il n’y a personne à couper', async () => {
  const b = await sosVersPaul();
  try {
    await b.android('onGsm', { etat: 'place', uid: 'julie', name: 'Julie' });
    await gsm(b, { etat: 'fin', cause: 'raccroche', ...VERS_PAUL });
    await gsm(b, { etat: 'sonne', ...DE_JULIE });
    await visage(b);
    assert.strictEqual(await decroches(b), 1);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Paul en ligne, le SAMU rappelle : le visage décroche toujours', async () => {
  const b = await sosVersPaul({ reseauLent: true });
  try {
    await b.avancer(15000);
    await gsm(b, { etat: 'enLigne', ...VERS_PAUL });
    await b.avancer(5000);
    await gsm(b, { etat: 'sonne', enPlus: true, rappel: true, sortant: false, numero: '' });
    await visage(b);
    assert.strictEqual(await decroches(b), 1);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// Tablette sur la box, sans carte SIM : le SOS part par internet (30/12, l'appel du proche était refusé).
async function sosParInternet() {
  const b = await ouvrir('2026-12-26T14:00:00', { ...FAMILLE, telephone: false, reseau: { wifi: 'Box', internet: true, mobile: false, sim: false, via: 'wifi' } });
  await b.android('onPosts', lot([], { options: { sos: true } }));
  await b.android('onFamily', PROCHES);
  await b.avancer(8000);
  await b.toucher('#sos-btn');
  await b.avancer(8000);
  assert.match(await ecran(b), /Ça sonne/);
  return b;
}
const julieEnVideo = async (b) => {
  const offer = await b.page.evaluate(async () => {
    const pc = new RTCPeerConnection();
    pc.addTransceiver('audio'); pc.addTransceiver('video');
    const o = await pc.createOffer();
    await pc.setLocalDescription(o);
    return { type: o.type, sdp: o.sdp };
  });
  await b.ecrire('families/F1/calls/V1', { callerUid: 'julie', callerName: 'Julie', state: 'ringing', offer, answer: null, createdAt: { __serverTimestamp: true }, endedAt: null });
  await b.avancer(1000);
};

test('sans carte SIM, le SOS sonne par internet, Julie appelle en vidéo : elle sonne ; décrochée, le SOS ne repart pas', async () => {
  const b = await sosParInternet();
  try {
    await julieEnVideo(b);
    assert.strictEqual((await b.lire('families/F1/calls/V1')).state, 'ringing', 'pas refusée');
    assert.ok(await b.visible('#call-ring'), 'elle sonne');
    assert.ok(!(await b.visible('.call-out')), 'l’écran du SOS lui laisse la place');
    await b.toucher('#ring-answer');
    await b.patienter(2500);
    assert.strictEqual((await b.lire('families/F1/calls/V1')).state, 'accepted');
    await b.avancer(15000);
    assert.ok(!(await decompte(b)));
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('sans carte SIM, Julie appelle en vidéo pendant le SOS mais raccroche : le SOS repart tout seul', async () => {
  const b = await sosParInternet();
  try {
    await julieEnVideo(b);
    assert.ok(await b.visible('#call-ring'));
    await b.ecrire('families/F1/calls/V1', { ...(await b.lire('families/F1/calls/V1')), state: 'missed' });
    await b.avancer(7000);
    assert.ok(await decompte(b), 'nouveau décompte');
    await b.avancer(8000);
    assert.match(await ecran(b), /Ça sonne/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});
