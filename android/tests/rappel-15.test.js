// Le SAMU rappelle (Tanguy, 25/12) : dans l'heure après un appel du 15, un numéro qui n'est pas celui d'un proche sonne
// même si Mamie est déjà en ligne (avant : « occupé »). « Décrocher » le prend et raccroche l'autre ; pas décroché, la
// conversation continue. Android (AppelGsm.java) est imité : aucun numéro n'est composé ici.
// Lancement : node --test android/tests/rappel-15.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot } = require('./banc');

const PROCHES = {
  faces: {}, birthdays: [],
  people: [
    { uid: 'julie', name: 'Julie', tel: '0612345678', responsable: false },
    { uid: 'paul', name: 'Paul', tel: '0700000000', responsable: true },
  ],
};
const JULIE = { sortant: false, uid: 'julie', name: 'Julie', numero: '0612345678' };
const SAMU = { sortant: false, numero: '', rappel: true };

async function tablette(etat = {}) {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true, reseau: { wifi: '', internet: true, mobile: true, sim: true, via: 'mobile' }, ...etat });
  await b.android('onPosts', lot([], { options: { sos: true } }));
  await b.android('onFamily', PROCHES);
  await b.avancer(8000);
  await b.page.evaluate(() => { window.__notes = []; window.papoteNoterAppelSim = (x) => window.__notes.push(x); });
  return b;
}
// L'état dit par Android : gardé pour phoneState, puis donné à la page.
async function gsm(b, etat) {
  await b.page.evaluate((e) => { window.__etat.appelGsm = e.etat === 'fin' && !e.enPlus && !e.dessous ? {} : e; }, etat);
  await b.android('onGsm', etat);
}
const ecran = async (b) => (await b.texte('.call-out')).replace(/\s+/g, ' ').trim();
const notes = (b) => b.page.evaluate(() => window.__notes);
const compte = async (b, nom) => (await b.appels(nom)).length;
async function sansErreur(b) {
  assert.deepStrictEqual((await b.appels('erreurJS')).concat(await b.appels('logError')), [], 'erreurs JavaScript');
}
async function avecJulie(b) {
  await gsm(b, { etat: 'sonne', ...JULIE });
  await b.toucher('.call-answer');
  await gsm(b, { etat: 'enLigne', ...JULIE });
  await b.avancer(20000);
  assert.match(await ecran(b), /En ligne avec Julie/);
}

test('en ligne avec Julie, le SAMU rappelle : ça sonne par-dessus, « Décrocher » le prend, puis l’accueil', async () => {
  const b = await tablette();
  try {
    await avecJulie(b);
    await gsm(b, { etat: 'sonne', enPlus: true, ...SAMU });
    assert.match(await ecran(b), /Sans doute le SAMU\s*vous appelle\s*Décrocher/);
    assert.deepStrictEqual((await b.appels('ring')).at(-1).args, [true], 'ça sonne');
    assert.strictEqual(await compte(b, 'phoneHangup'), 0, 'ni refusé, ni Julie coupée tant que Mamie ne décroche pas');
    const avant = await compte(b, 'phoneAnswer');
    await b.toucher('.call-answer');
    assert.strictEqual(await compte(b, 'phoneAnswer'), avant + 1);
    await gsm(b, { etat: 'enLigne', ...SAMU });
    assert.match(await ecran(b), /En ligne\s*Sans doute le SAMU\s*Raccrocher/);
    assert.ok(!(await b.visible('.call-out .call-face')), 'pas de photo');
    assert.deepStrictEqual((await b.appels('ring')).at(-1).args, [false]);
    assert.deepStrictEqual((await notes(b)).map((n) => [n.uid, n.repondu]), [['julie', true]], 'l’appel de Julie est noté, une fois');
    await b.avancer(10 * 60000);
    assert.strictEqual(await compte(b, 'phoneHangup'), 0, 'jamais raccroché par la tablette');
    await b.toucher('.call-hangup');
    assert.strictEqual(await compte(b, 'phoneHangup'), 1);
    await gsm(b, { etat: 'fin', cause: 'raccroche', ...SAMU });
    assert.match(await ecran(b), /Appel terminé/);
    await b.avancer(5000);
    assert.ok(!(await b.visible('.call-out')), 'l’accueil');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('le SAMU raccroche avant que Mamie décroche : la conversation avec Julie revient, jamais coupée', async () => {
  const b = await tablette();
  try {
    await avecJulie(b);
    const inCall = await compte(b, 'inCall');
    await gsm(b, { etat: 'sonne', enPlus: true, ...SAMU });
    await b.avancer(25000);
    await gsm(b, { etat: 'fin', cause: 'manque', enPlus: true, ...SAMU });
    await gsm(b, { etat: 'enLigne', ...JULIE });
    assert.match(await ecran(b), /En ligne avec Julie/);
    assert.deepStrictEqual((await b.appels('ring')).at(-1).args, [false]);
    assert.strictEqual(await compte(b, 'inCall'), inCall, 'le son de l’appel n’est pas touché');
    assert.strictEqual(await compte(b, 'phoneHangup'), 0);
    await gsm(b, { etat: 'fin', cause: 'raccroche', ...JULIE });
    assert.match(await ecran(b), /Appel terminé/);
    assert.strictEqual((await notes(b)).length, 1);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('Julie raccroche pendant que le SAMU sonne : il sonne toujours, et se décroche', async () => {
  const b = await tablette();
  try {
    await avecJulie(b);
    await gsm(b, { etat: 'sonne', enPlus: true, ...SAMU });
    await gsm(b, { etat: 'fin', cause: 'raccroche', dessous: true, ...JULIE });
    await gsm(b, { etat: 'sonne', ...SAMU });
    assert.match(await ecran(b), /Sans doute le SAMU/);
    assert.deepStrictEqual((await b.appels('ring')).at(-1).args, [true], 'la sonnerie n’est pas coupée');
    await b.toucher('.call-answer');
    await gsm(b, { etat: 'enLigne', ...SAMU });
    assert.match(await ecran(b), /En ligne\s*Sans doute le SAMU/);
    assert.strictEqual((await notes(b)).length, 1, 'l’appel de Julie noté une seule fois');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('SOS en ligne avec Paul, le SAMU rappelle et Mamie décroche : plus aucun proche appelé ensuite', async () => {
  const b = await tablette();
  try {
    const PAUL = { sortant: true, uid: 'paul', name: 'Paul', numero: '0700000000' };
    await b.toucher('#sos-btn');
    await b.avancer(5500);
    await gsm(b, { etat: 'appel', ...PAUL });
    await b.avancer(6000);
    await gsm(b, { etat: 'enLigne', ...PAUL });
    await gsm(b, { etat: 'sonne', enPlus: true, ...SAMU });
    await b.toucher('.call-answer');
    await gsm(b, { etat: 'enLigne', ...SAMU });
    const appeles = await compte(b, 'phoneCall');
    await b.avancer(3 * 60000);
    await gsm(b, { etat: 'fin', cause: 'raccroche', ...SAMU });
    await b.avancer(60000);
    assert.strictEqual(await compte(b, 'phoneCall'), appeles, 'la chaîne du SOS est arrêtée');
    assert.strictEqual(await b.page.evaluate(() => localStorage.getItem('papote.sos')), null);
    assert.ok(!(await b.visible('.call-out')));
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('appel vidéo en cours : le SAMU sonne par-dessus ; décroché, la vidéo s’arrête ; sinon elle continue', async () => {
  const b = await tablette();
  try {
    await b.page.evaluate(() => {
      document.getElementById('call-view').hidden = false;
      window.__visio = 'connecte';
      window.papoteAppelsEtat = () => window.__visio;
      window.papoteAppelsReset = () => { window.__visio = ''; document.getElementById('call-view').hidden = true; };
    });
    await gsm(b, { etat: 'sonne', ...SAMU });
    assert.strictEqual(await compte(b, 'phoneHangup'), 0, 'pas refusé');
    const devant = () => b.page.evaluate(() => !!document.elementFromPoint(640, 400).closest('.call-out'));
    assert.ok(await devant(), 'devant l’appel vidéo');
    const inCall = await compte(b, 'inCall');
    await gsm(b, { etat: 'fin', cause: 'manque', ...SAMU });
    assert.ok(!(await b.visible('.call-out')) && await b.visible('#call-view'), 'pas décroché : l’appel vidéo est toujours là');
    assert.strictEqual(await compte(b, 'inCall'), inCall, 'et garde son haut-parleur');
    await gsm(b, { etat: 'sonne', ...SAMU });
    await b.toucher('.call-answer');
    assert.strictEqual(await b.page.evaluate(() => window.__visio), '', 'l’appel vidéo est arrêté');
    await gsm(b, { etat: 'enLigne', ...SAMU });
    assert.match(await ecran(b), /En ligne\s*Sans doute le SAMU/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('un appel vidéo sonne encore : il laisse la place au SAMU', async () => {
  const b = await tablette();
  try {
    await b.page.evaluate(() => {
      document.getElementById('call-ring').hidden = false;
      window.__visio = 'sonne';
      window.papoteAppelsEtat = () => window.__visio;
      window.papoteAppelsReset = () => { window.__visio = ''; document.getElementById('call-ring').hidden = true; };
    });
    await gsm(b, { etat: 'sonne', ...SAMU });
    assert.match(await ecran(b), /Sans doute le SAMU/);
    assert.ok(!(await b.visible('#call-ring')));
    assert.deepStrictEqual((await b.appels('ring')).at(-1).args, [true]);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('abonnement en pause ou tablette verrouillée : la sonnerie du SAMU se voit et se décroche, puis l’écran revient', async () => {
  const b = await tablette();
  try {
    const devant = () => b.page.evaluate(() => { const r = document.querySelector('.call-answer').getBoundingClientRect(); return !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).closest('.call-answer'); });
    await b.android('onPosts', lot([], { subscription: 'suspendu', options: { sos: true } }));
    assert.ok(await b.visible('.pause-screen'));
    await gsm(b, { etat: 'sonne', ...SAMU });
    assert.ok(await devant(), 'pause : « Décrocher » se touche');
    await gsm(b, { etat: 'fin', cause: 'manque', ...SAMU });
    assert.match(await ecran(b), /Appel manqué\s*Sans doute le SAMU/);
    await b.avancer(35 * 60000);
    assert.ok(await b.visible('.pause-screen'), 'la pause revient');
    await b.android('onPosts', lot([], { perdue: true, options: { sos: true } }));
    assert.ok(await b.visible('.perdue-screen'));
    await gsm(b, { etat: 'sonne', ...SAMU });
    assert.ok(await devant(), 'verrouillée : « Décrocher » se touche');
    await gsm(b, { etat: 'fin', cause: 'manque', ...SAMU });
    await b.avancer(5000);
    assert.ok(await b.visible('.perdue-screen'), 'le verrou revient');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('hors de l’heure du 15 (Android ne dit pas « rappel ») : un appel pendant un appel vidéo reste refusé', async () => {
  const b = await tablette();
  try {
    await b.page.evaluate(() => { document.getElementById('call-view').hidden = false; });
    await b.android('onGsm', { etat: 'sonne', ...JULIE });
    assert.strictEqual(await compte(b, 'phoneHangup'), 1);
    await sansErreur(b);
  } finally { await b.fermer(); }
});
