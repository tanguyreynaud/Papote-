// Tanguy, 17-18/12 : chaque appel par la carte SIM fini est noté par la tablette dans les appels de la famille
// (sim: true), pour la cloche des proches (tablette.js noterAppelSim, appels.js papoteNoterAppelSim). Jamais
// « ringing », un seul document par appel, rien pour un SOS, un appel qui n'a pas pu partir ou un numéro inconnu.
// Lancement : node --test android/tests/appels-sim-notes.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot } = require('./banc');

const MOI = 'appels-tablette-appels-essai';
const FAMILLE = {
  firebase: true,
  telephone: true,
  code: 'ABCD2345',
  base: {
    'invites/ABCD2345': { fid: 'F1', kind: 'tablette' },
    'families/F1': { name: 'Mamie Emma' },
    'families/F1/members/julie': { name: 'Julie', role: 'famille', status: 'active' },
  },
};
const PROCHES = {
  faces: {}, birthdays: [],
  people: [
    { uid: 'julie', name: 'Julie', tel: '0612345678', responsable: false },
    { uid: 'paul', name: 'Paul', tel: '0700000000', responsable: true },
  ],
};

async function tablette() {
  const b = await ouvrir('2026-10-26T10:00:00', FAMILLE);
  await b.android('onPosts', lot([]));
  await b.android('onFamily', PROCHES);
  await b.avancer(3000); // le compte des appels entre dans la famille
  assert.ok(await b.lire(`families/F1/members/${MOI}`), 'compte des appels dans la famille');
  return b;
}

// Tous les appels écrits dans la base imitée.
const appelsNotes = (b) => b.page.evaluate(() => window.__fs.liste('families/F1/calls/').filter((c) => c.split('/').length === 4).map((c) => window.__fs.lire(c)));
const choisir = (b, prenom) => b.page.evaluate((p) => [...document.querySelectorAll('.call-person')].find((e) => e.textContent.includes(p)).click(), prenom);

test('Mamie appelle Julie par la carte SIM, Julie décroche : un seul appel noté, fini, « sim »', async () => {
  const b = await tablette();
  try {
    await b.toucher('#view-home .call-btn');
    await choisir(b, 'Julie');
    await b.android('onGsm', { etat: 'appel', sortant: true, numero: '0612345678', uid: 'julie', name: 'Julie' });
    assert.deepStrictEqual(await appelsNotes(b), [], 'rien tant que l’appel n’est pas fini (jamais « ringing »)');
    await b.avancer(6000);
    await b.android('onGsm', { etat: 'enLigne', sortant: true, numero: '0612345678', uid: 'julie', name: 'Julie' });
    assert.deepStrictEqual(await appelsNotes(b), [], 'rien pendant l’appel');
    await b.android('onGsm', { etat: 'fin', sortant: true, cause: 'raccroche', numero: '0612345678', uid: 'julie', name: 'Julie' });
    // Android répète parfois la fin : pas de deuxième ligne.
    await b.android('onGsm', { etat: 'fin', sortant: true, cause: 'raccroche', numero: '0612345678', uid: 'julie', name: 'Julie' });
    await b.avancer(500);
    const notes = await appelsNotes(b);
    assert.strictEqual(notes.length, 1, 'un seul appel noté');
    const a = notes[0];
    assert.strictEqual(a.sim, true);
    assert.strictEqual(a.state, 'ended');
    assert.strictEqual(a.callerUid, MOI);
    assert.strictEqual(a.callerName, 'Mamie Emma');
    assert.strictEqual(a.calleeUid, 'julie');
    assert.strictEqual(a.calleeName, 'Julie');
    assert.deepStrictEqual(a.answer, { uid: 'julie', name: 'Julie' });
    // Les seules clés que la règle Firestore accepte.
    const permises = ['sim', 'callerUid', 'callerName', 'calleeUid', 'calleeName', 'state', 'answer', 'createdAt', 'endedAt'];
    assert.deepStrictEqual(Object.keys(a).filter((k) => !permises.includes(k)), []);
  } finally { await b.fermer(); }
});

test('Julie ne répond pas (25 s), ou sa messagerie décroche tout de suite : noté « pas répondu »', async () => {
  const b = await tablette();
  try {
    await b.toucher('#view-home .call-btn');
    await choisir(b, 'Julie');
    await b.android('onGsm', { etat: 'appel', sortant: true, uid: 'julie', name: 'Julie' });
    await b.avancer(26000);
    await b.android('onGsm', { etat: 'fin', sortant: true, cause: 'raccroche', uid: 'julie', name: 'Julie' });
    await b.avancer(5000);
    let notes = await appelsNotes(b);
    assert.strictEqual(notes.length, 1);
    assert.strictEqual(notes[0].state, 'missed');
    assert.ok(!notes[0].answer, 'pas de réponse');
    assert.strictEqual(notes[0].calleeUid, 'julie');
    // Messagerie directe (« en ligne » en moins de 4,5 s) : pas une réponse.
    await choisir(b, 'Julie');
    await b.android('onGsm', { etat: 'appel', sortant: true, uid: 'julie', name: 'Julie' });
    await b.avancer(2000);
    await b.android('onGsm', { etat: 'enLigne', sortant: true, uid: 'julie', name: 'Julie' });
    await b.android('onGsm', { etat: 'fin', sortant: true, cause: 'raccroche', uid: 'julie', name: 'Julie' });
    await b.avancer(500);
    notes = await appelsNotes(b);
    assert.strictEqual(notes.length, 2);
    assert.ok(notes.every((n) => n.state === 'missed' && !n.answer), 'messagerie directe = pas répondu');
  } finally { await b.fermer(); }
});

test('Julie appelle la tablette par téléphone : décroché puis non décroché, notés avec Julie en appelante', async () => {
  const b = await tablette();
  try {
    await b.android('onGsm', { etat: 'sonne', sortant: false, numero: '0612345678', uid: 'julie', name: 'Julie' });
    await b.avancer(1500);
    await b.android('onGsm', { etat: 'enLigne', sortant: false, numero: '0612345678', uid: 'julie', name: 'Julie' });
    await b.avancer(20000);
    await b.android('onGsm', { etat: 'fin', sortant: false, cause: 'raccroche', numero: '0612345678', uid: 'julie', name: 'Julie' });
    await b.avancer(5000);
    await b.android('onGsm', { etat: 'sonne', sortant: false, numero: '0612345678', uid: 'julie', name: 'Julie' });
    await b.android('onGsm', { etat: 'fin', sortant: false, cause: 'manque', numero: '0612345678', uid: 'julie', name: 'Julie' });
    await b.avancer(500);
    const notes = await appelsNotes(b);
    assert.strictEqual(notes.length, 2);
    const decroche = notes.find((n) => n.state === 'ended'), manque = notes.find((n) => n.state === 'missed');
    assert.ok(decroche && manque, 'un décroché, un manqué');
    for (const n of notes) {
      assert.strictEqual(n.sim, true);
      assert.strictEqual(n.callerUid, 'julie');
      assert.strictEqual(n.callerName, 'Julie');
      assert.strictEqual(n.calleeUid, null, 'calleeUid nul : exigé par la règle pour un appel reçu');
    }
    assert.deepStrictEqual(decroche.answer, { uid: MOI });
    assert.ok(!manque.answer);
  } finally { await b.fermer(); }
});

test('rien de noté : numéro inconnu, appel qui n’a pas pu partir', async () => {
  const b = await tablette();
  try {
    await b.android('onGsm', { etat: 'sonne', sortant: false, numero: '0199999999' });
    await b.android('onGsm', { etat: 'fin', sortant: false, cause: 'manque', numero: '0199999999' });
    await b.avancer(5000);
    await b.toucher('#view-home .call-btn');
    await choisir(b, 'Julie');
    await b.android('onGsm', { etat: 'appel', sortant: true, uid: 'julie', name: 'Julie' });
    await b.android('onGsm', { etat: 'fin', sortant: true, cause: 'erreur', uid: 'julie', name: 'Julie' });
    await b.avancer(500);
    assert.deepStrictEqual(await appelsNotes(b), []);
  } finally { await b.fermer(); }
});
