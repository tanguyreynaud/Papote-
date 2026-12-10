// Journée de Mamie rejouée, 3e passe (10/12/2026) : tous les écrans qui peuvent se superposer, deux à deux, et le doigt
// de Mamie qui touche pendant qu'un écran arrive. Six défauts vus ce jour-là :
//  1. un envoi arrivé pendant la carte d'anniversaire s'ouvrait DESSOUS : caché, mais lu à voix haute et compté « vu » ;
//  2. pareil sous un rappel (envoi arrivé pendant le rappel, ou rappel venu sur un envoi affiché) ;
//  3. un rappel à l'heure pendant la vidéo d'un envoi s'ouvrait sous le lecteur d'Android, sa voix sur celle du proche ;
//  4. une vidéo du diaporama continuait de jouer (le son) sous un rappel, un envoi ou la carte d'anniversaire ;
//  5. abonnement en pause ou tablette verrouillée : le rappel sonnait, était lu et compté « vu » sous l'écran de pause ;
//  6. un doigt déjà parti : « Appeler » touché à 9 h pile tombait sur « Appeler Julie » de la carte d'anniversaire
//     (même endroit de l'écran), et la liste « Qui voulez-vous appeler ? » revenue seule après un appel sans réponse
//     appelait le proche tombé sous le doigt. La carte d'anniversaire s'ouvrait aussi sous la liste et le décompte du SOS.
// Lancement : node --test android/tests/journee-mamie-3.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot, envoi, ORIGIN } = require('./banc');

const PROCHES = {
  faces: {}, birthdays: [],
  people: [
    { uid: 'julie', name: 'Julie', tel: '0612345678' },
    { uid: 'paul', name: 'Paul', tel: '0700000000', responsable: true },
    { uid: 'marc', name: 'Marc', tel: '0611111111' },
  ],
};
const ANNIV = { ...PROCHES, birthdays: [{ id: 'membre-julie', name: 'Julie', day: 14, month: 12, year: 1980 }] };
const RAPPEL = { id: 'r1', title: 'Prendre les comprimés', kind: 'medicament', time: '10:00', repeat: 'daily', date: '', days: [], lastAck: '', avanceMin: 0, finLe: '', enPauseJusquau: '', voice: '' };

const noms = async (b) => (await b.appels()).map((a) => a.nom);
const ouvert = (b, id) => b.visible('#' + id);

async function tablette(heure, famille = PROCHES, posts = [envoi({ seen: true })], champs = {}) {
  const b = await ouvrir(heure, { telephone: true, push: true });
  await b.android('onStatus', { state: 'ok' });
  await b.android('onPosts', lot(posts, champs));
  await b.android('onFamily', famille);
  await b.avancer(8000);
  await b.page.evaluate(() => { window.papoteCallFamily = () => ({ hangup() {} }); });
  b.posts = posts;
  return b;
}
async function nouvelEnvoi(b, champs = {}) {
  b.posts.unshift(envoi({ authorName: 'Marc', authorUid: 'marc', text: 'Bisous de nous trois', ...champs }));
  await b.android('onPosts', lot(b.posts));
}
// Un vrai doigt (touchstart puis clic) au point donné.
async function doigt(b, x, y) {
  const c = await b.page.context().newCDPSession(b.page);
  await c.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await b.page.mouse.click(x, y);
}
const centre = (b, sel) => b.page.evaluate((s) => {
  const r = document.querySelector(s).getBoundingClientRect();
  return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)];
}, sel);

test('carte d\'anniversaire ouverte : un envoi attend sa fermeture, rien n\'est lu ni compté « vu » dessous', async () => {
  const b = await tablette('2026-12-14T09:00:05', ANNIV);
  try {
    await b.avancer(3000);
    assert.ok(await ouvert(b, 'bday-alert'), 'la carte d\'anniversaire est ouverte');
    await b.vider();
    await nouvelEnvoi(b);
    await b.avancer(3000);
    await b.page.evaluate(() => window.__visage());
    await b.avancer(3000);
    assert.ok(!(await ouvert(b, 'overlay')), 'l\'envoi ne s\'ouvre pas sous la carte');
    for (const n of ['markSeen', 'speak']) assert.ok(!(await noms(b)).includes(n), `pas de ${n} sous la carte`);
    await b.avancer(1000);
    await b.toucher('#bday-ok');
    await b.avancer(3000);
    assert.ok(await ouvert(b, 'overlay'), 'l\'envoi vient après la carte');
  } finally { await b.fermer(); }
});

for (const ordre of ['envoi pendant le rappel', 'rappel sur un envoi affiché']) {
  test(`${ordre} : l'envoi n'est ni lu ni compté « vu » sous le rappel, il revient après`, async () => {
    const b = await tablette('2026-12-14T09:59:30');
    try {
      await b.android('onReminders', { reminders: [RAPPEL] });
      if (ordre === 'rappel sur un envoi affiché') { await nouvelEnvoi(b); await b.avancer(2000); assert.ok(await ouvert(b, 'overlay')); }
      await b.avancer(32000);
      assert.ok(await ouvert(b, 'reminder-alert'), 'le rappel est là');
      if (ordre === 'envoi pendant le rappel') { await nouvelEnvoi(b); await b.avancer(3000); }
      await b.vider();
      await b.page.evaluate(() => window.__visage());
      await b.avancer(3000);
      assert.ok(!(await ouvert(b, 'overlay')), 'aucun envoi caché sous le rappel');
      const faits = await noms(b);
      assert.ok(!faits.includes('markSeen'), 'l\'envoi n\'est pas compté « vu »');
      const dits = (await b.appels('speak')).map((a) => a.args[0]);
      assert.deepStrictEqual(dits, ['Prendre les comprimés'], 'seul le rappel est lu');
      await b.toucher('#reminder-done');
      await b.avancer(4000);
      assert.ok(await ouvert(b, 'overlay'), 'l\'envoi revient après le rappel');
      assert.strictEqual(await b.texte('#overlay-from'), '— Marc');
    } finally { await b.fermer(); }
  });
}

test('vidéo d\'un envoi en cours à l\'heure du rappel : le rappel attend la fin de la vidéo', async () => {
  const b = await tablette('2026-12-14T09:59:00');
  try {
    await b.android('onReminders', { reminders: [RAPPEL] });
    await nouvelEnvoi(b, { type: 'video', image: null, video: `${ORIGIN}/photos/v.mp4`, text: '' });
    await b.avancer(2000);
    await b.page.evaluate(() => window.__visage()); // Mamie est là : la vidéo part toute seule
    await b.avancer(3000);
    assert.ok((await noms(b)).some((n) => /^playVideo/.test(n)), 'la vidéo joue');
    await b.vider();
    await b.avancer(70000); // 10 h passe pendant la vidéo
    assert.ok(!(await ouvert(b, 'reminder-alert')), 'pas de rappel sous le lecteur vidéo');
    assert.ok(!(await noms(b)).includes('speak'), 'pas de voix sur la vidéo');
    await b.android('onVoiceEnded', {});
    await b.avancer(2000);
    assert.ok(await ouvert(b, 'reminder-alert'), 'le rappel vient à la fin de la vidéo');
  } finally { await b.fermer(); }
});

test('vidéo du diaporama : en pause sous le rappel, elle reprend quand le diaporama revient', async () => {
  const b = await tablette('2026-12-14T09:59:20', PROCHES, [envoi({ type: 'video', image: null, video: `${ORIGIN}/photos/v1.mp4`, seen: true }), envoi({ seen: true })]);
  try {
    // Lecteur imité : pas de vrai fichier (il échouerait et passerait à la photo suivante).
    await b.page.evaluate(() => {
      const P = HTMLMediaElement.prototype;
      const sa = Element.prototype.setAttribute, ga = Element.prototype.getAttribute, ra = Element.prototype.removeAttribute;
      P.setAttribute = function (n, v) { if (n === 'src') { this.__src = v; return undefined; } return sa.call(this, n, v); };
      P.getAttribute = function (n) { return n === 'src' ? (this.__src || null) : ga.call(this, n); };
      P.removeAttribute = function (n) { if (n === 'src') { this.__src = null; return undefined; } return ra.call(this, n); };
      P.play = function () { this.__joue = true; return Promise.resolve(); };
      P.pause = function () { this.__joue = false; };
      Object.defineProperty(P, 'paused', { get() { return !this.__joue; }, configurable: true });
    });
    await b.android('onReminders', { reminders: [RAPPEL] });
    const video = () => b.page.evaluate(() => { const v = document.querySelector('#view-photos video.slide-vid'); return v && v.__src ? (v.__joue ? 'joue' : 'pause') : 'aucune'; });
    await b.toucher('#home-frame');
    await b.avancer(1500);
    for (let i = 0; i < 3 && (await video()) !== 'joue'; i++) { await b.toucher('#photo-prev'); await b.avancer(1500); }
    assert.strictEqual(await video(), 'joue', 'la vidéo du diaporama joue');
    for (let i = 0; i < 40 && !(await ouvert(b, 'reminder-alert')); i++) await b.avancer(1000);
    assert.ok(await ouvert(b, 'reminder-alert'), 'le rappel est là');
    assert.strictEqual(await video(), 'pause', 'la vidéo se tait sous le rappel');
    await b.avancer(1000);
    await b.toucher('#reminder-done');
    await b.avancer(3000);
    assert.ok(await b.visible('#view-photos'), 'le diaporama est revenu');
    assert.strictEqual(await video(), 'joue', 'la vidéo reprend');
  } finally { await b.fermer(); }
});

for (const etat of [{ subscription: 'suspendu' }, { perdue: true }]) {
  test(`${etat.perdue ? 'tablette verrouillée' : 'abonnement en pause'} : pas de rappel ni d'anniversaire caché sous l'écran de pause`, async () => {
    const b = await tablette('2026-12-14T09:59:30', ANNIV, [envoi({ seen: true })], etat);
    try {
      await b.android('onReminders', { reminders: [RAPPEL] });
      await b.vider();
      await b.avancer(35000);
      await b.page.evaluate(() => window.__visage());
      await b.avancer(3000);
      assert.ok(!(await ouvert(b, 'reminder-alert')) && !(await ouvert(b, 'bday-alert')), 'rien d\'ouvert sous la pause');
      for (const n of ['alert', 'seenReminder', 'speak']) assert.ok(!(await noms(b)).includes(n), `pas de ${n}`);
      // Fin de la pause : le rappel vient.
      await b.android('onPosts', lot(b.posts, { perdue: false }));
      await b.avancer(62000);
      assert.ok(await ouvert(b, 'reminder-alert') || await ouvert(b, 'bday-alert'), 'tout revient à la fin de la pause');
    } finally { await b.fermer(); }
  });
}

test('9 h pile : le doigt qui visait « Appeler » ne lance pas « Appeler Julie » de la carte d\'anniversaire', async () => {
  const b = await tablette('2026-12-14T08:59:50', ANNIV);
  try {
    const [x, y] = await centre(b, '#view-home .call-btn');
    for (let i = 0; i < 160 && !(await ouvert(b, 'bday-alert')); i++) await b.avancer(500);
    assert.ok(await ouvert(b, 'bday-alert'));
    await b.vider();
    await doigt(b, x, y);
    await b.avancer(1500);
    assert.ok(!(await noms(b)).includes('phoneCall'), 'aucun appel lancé');
    assert.ok(await ouvert(b, 'bday-alert'), 'la carte est toujours là');
    await b.toucher('#bday-call'); // plus tard, un vrai choix : l'appel part
    await b.avancer(1500);
    assert.ok((await noms(b)).includes('phoneCall'));
  } finally { await b.fermer(); }
});

for (const [nom, ouvrirEcran] of [
  ['« Qui voulez-vous appeler ? »', (b) => b.toucher('#view-home .call-btn')],
  ['le décompte du SOS', (b) => b.toucher('#sos-btn')],
]) {
  test(`${nom} ouvert à 9 h : la carte d'anniversaire attend sa fermeture`, async () => {
    const b = await tablette('2026-12-14T08:59:57', ANNIV);
    try {
      await ouvrirEcran(b);
      await b.avancer(35000); // la carte est cherchée toutes les 30 s
      assert.ok(!(await ouvert(b, 'bday-alert')), 'pas de carte cachée sous l\'écran d\'appel');
    } finally { await b.fermer(); }
  });
}

test('liste revenue seule après un appel sans réponse : le doigt déjà parti n\'appelle personne', async () => {
  const b = await tablette('2026-12-14T15:00:00');
  try {
    await b.toucher('#view-home .call-btn');
    await b.avancer(1500);
    await b.toucher('.call-person');
    await b.avancer(500);
    await b.android('onGsm', { etat: 'appel', sortant: true, numero: '0700000000' });
    await b.avancer(500);
    await b.android('onGsm', { etat: 'fin', sortant: true, numero: '0700000000' });
    // « Paul n'a pas pu répondre » : Mamie touche l'écran pour en sortir, juste quand la liste revient (4 s).
    await b.avancer(3990);
    await b.avancer(20);
    assert.ok(/picker/.test(await b.page.evaluate(() => document.querySelector('.call-out').className)), 'la liste est revenue');
    await b.vider();
    const [x, y] = await centre(b, '.call-person');
    await doigt(b, x, y);
    await b.avancer(1000);
    assert.ok(!(await noms(b)).includes('phoneCall'), 'aucun appel sans le vouloir');
    await b.toucher('.call-person'); // un vrai choix, un instant après
    await b.avancer(1000);
    assert.ok((await noms(b)).includes('phoneCall'));
  } finally { await b.fermer(); }
});
