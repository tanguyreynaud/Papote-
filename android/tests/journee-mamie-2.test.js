// Journée de Mamie rejouée, 2e passe (10/12/2026) : les appels qui arrivent à n'importe quel moment, le SOS, la voix,
// et Papote relancée la nuit (mise à jour à distance). Quatre défauts vus ce jour-là :
//  1. « Qui voulez-vous appeler ? » ou le décompte du SOS ouvert : une photo ou un rappel arrivé à ce moment s'ouvrait
//     DESSOUS (caché), lu à voix haute par-dessus le décompte, et compté « vu » dès que la caméra voyait Mamie ;
//  2. SOS : Julie rappelle entre deux appels de la chaîne ; sa sonnerie était recouverte toutes les 500 ms par
//     « SOS : on appelle Julie… », Mamie ne pouvait pas décrocher et la tablette passait au proche suivant ;
//  3. la voix (lecture d'un envoi ou d'un rappel) continuait sur la sonnerie d'un appel, et dans l'appel ;
//  4. Papote relancée la nuit : le logo du démarrage, sur fond crème, passait par-dessus l'écran noir de veille.
// Lancement : node --test android/tests/journee-mamie-2.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot, envoi } = require('./banc');

const PROCHES = {
  faces: {}, birthdays: [],
  people: [
    { uid: 'julie', name: 'Julie', tel: '0612345678' },
    { uid: 'paul', name: 'Paul', tel: '0700000000', responsable: true },
    { uid: 'marc', name: 'Marc', tel: '0611111111' },
  ],
};
const PAUL = { sortant: true, numero: '0700000000', uid: 'paul', name: 'Paul' };
const JULIE_APPELLE = { sortant: false, numero: '0612345678', uid: 'julie', name: 'Julie' };
const RAPPEL = { id: 'r1', title: 'Prendre les comprimés', kind: 'medicament', time: '10:00', repeat: 'daily', date: '', days: [], lastAck: '', avanceMin: 0, finLe: '', enPauseJusquau: '', voice: '' };

const ecran = async (b) => (await b.texte('.call-out')).replace(/\s+/g, ' ').trim();
const numeros = async (b) => (await b.appels('phoneCall')).map((a) => a.args[0]);
const journal = async (b) => (await b.appels('logAppel')).map((a) => a.args[0]);
const ouverts = (b) => b.page.evaluate(() => ['overlay', 'reminder-alert'].filter((i) => {
  const e = document.getElementById(i);
  return e && !e.hidden && getComputedStyle(e).display !== 'none';
}));
async function sansErreur(b) {
  const erreurs = (await b.appels('erreurJS')).concat(await b.appels('logError')).map((a) => a.args.join(' '));
  assert.deepStrictEqual(erreurs, [], 'aucune erreur de la page');
}

async function tablette(heure = '2026-12-14T09:59:50') {
  const b = await ouvrir(heure, { telephone: true, push: true });
  await b.android('onStatus', { state: 'ok' });
  const posts = [envoi({ seen: true })];
  await b.android('onPosts', lot(posts));
  await b.android('onFamily', PROCHES);
  await b.avancer(8000);
  await b.page.evaluate(() => { window.papoteCallFamily = () => ({ hangup() {} }); });
  b.posts = posts;
  return b;
}

// Une photo de Marc et le rappel de 10 h arrivent pendant que l'écran donné est ouvert ; la caméra voit Mamie.
async function arriventPendant(b) {
  b.posts.unshift(envoi({ authorName: 'Marc', authorUid: 'marc', text: 'Bisous de nous trois' }));
  await b.android('onPosts', lot(b.posts));
  await b.android('onReminders', { reminders: [RAPPEL] });
  await b.avancer(2500); // 10 h passe : le rappel est l'heure (le décompte du SOS dure 5 s)
  await b.page.evaluate(() => window.__visage());
  await b.avancer(500);
}

for (const [nom, ouvrirEcran] of [
  ['« Qui voulez-vous appeler ? »', (b) => b.toucher('#view-home .call-btn')],
  ['le décompte du SOS', (b) => b.toucher('#sos-btn')],
]) {
  test(`${nom} ouvert : la photo et le rappel attendent sa fermeture, rien n'est lu ni compté « vu » dessous`, async () => {
    const b = await tablette();
    try {
      await ouvrirEcran(b);
      await b.avancer(800);
      await b.vider();
      await arriventPendant(b);
      assert.deepStrictEqual(await ouverts(b), [], 'rien ne s’ouvre caché sous l’écran d’appel');
      const faits = (await b.appels()).map((a) => a.nom);
      for (const n of ['markSeen', 'seenReminder', 'speak', 'alert']) assert.ok(!faits.includes(n), `pas de ${n} pendant que l'écran d'appel est ouvert`);
      // L'écran se ferme (Accueil, ou « Annuler » du SOS) : le rappel vient, puis la photo.
      await b.page.evaluate(() => {
        const bt = [...document.querySelectorAll('.call-out button')].find((x) => /Accueil|Annuler/.test(x.textContent));
        bt.click();
      });
      await b.avancer(5000);
      if (nom === 'le décompte du SOS') { await b.toucher('.call-out'); await b.avancer(2000); } // « C'est annulé » : un toucher ferme
      assert.ok(await b.visible('#reminder-alert'), 'le rappel s’affiche à la fermeture');
      await b.toucher('#reminder-done');
      await b.avancer(4000);
      assert.ok(await b.visible('#overlay'), 'puis la photo de Marc');
      await sansErreur(b);
    } finally { await b.fermer(); }
  });
}

// La chaîne du SOS : Paul ne répond pas, et Julie (qui a reçu le SMS) rappelle pendant que la ligne se libère.
async function julieRappellePendantLeSos(b) {
  await b.toucher('#sos-btn');
  await b.avancer(5500);
  await b.android('onGsm', { etat: 'appel', ...PAUL });
  await b.avancer(19000); // 18 s sans réponse : la tablette raccroche
  await b.etat({ telephoneKo: true }); // la ligne n'est pas encore libre : phoneCall refusé
  await b.android('onGsm', { etat: 'fin', cause: 'raccroche', ...PAUL });
  await b.avancer(300);
  await b.android('onGsm', { etat: 'sonne', ...JULIE_APPELLE });
  // Avant la sonnerie : Paul, puis un premier essai vers Julie refusé (ligne pas encore libre).
  return (await numeros(b)).length;
}

test('SOS : Julie rappelle entre deux appels de la chaîne : sa sonnerie reste, plus personne n’est appelé, Mamie décroche', async () => {
  const b = await tablette();
  try {
    const avant = await julieRappellePendantLeSos(b);
    for (const t of [300, 1000, 3000, 6000]) {
      await b.avancer(t);
      assert.match(await ecran(b), /Julie\s*vous appelle\s*Décrocher/, `la sonnerie de Julie reste à l’écran (après ${t} ms)`);
    }
    assert.strictEqual((await numeros(b)).length, avant, 'plus aucun appel : ni Julie (qui appelle) ni Marc');
    assert.ok(!(await numeros(b)).includes('0611111111'), 'Marc pas appelé');
    const sonnerie = (await b.appels('ring')).map((a) => a.args[0]);
    assert.strictEqual(sonnerie[sonnerie.length - 1], true, 'la sonnerie n’est pas coupée');
    assert.ok((await journal(b)).some((l) => /Julie rappelle pendant le SOS/.test(l)), 'journal');
    await b.toucher('.call-answer');
    await b.android('onGsm', { etat: 'enLigne', ...JULIE_APPELLE });
    await b.avancer(60000);
    await b.android('onGsm', { etat: 'fin', cause: 'raccroche', ...JULIE_APPELLE });
    await b.avancer(15000);
    assert.ok(!(await b.visible('.call-out.sos-countdown')), 'décroché : le SOS ne repart pas');
    assert.strictEqual((await numeros(b)).length, avant, 'personne d’autre appelé');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('SOS : Julie rappelle entre deux appels, Mamie ne décroche pas : le SOS repart (nouveau décompte)', async () => {
  const b = await tablette();
  try {
    const avant = await julieRappellePendantLeSos(b);
    await b.avancer(20000);
    await b.etat({ telephoneKo: false });
    await b.android('onGsm', { etat: 'fin', cause: 'manque', ...JULIE_APPELLE });
    await b.avancer(5000);
    assert.ok(await b.visible('.call-out.sos-countdown'), 'le décompte du SOS est revenu');
    await b.avancer(5500);
    const tel = await numeros(b);
    assert.deepStrictEqual(tel.slice(avant), ['0700000000'], 'la chaîne repart (Paul, responsable, d’abord)');
    assert.strictEqual((await b.appels('sendSms')).length, 1, 'pas de 2e SMS (moins de 10 min)');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

for (const quoi of ['un message', 'un rappel']) {
  test(`la voix qui lit ${quoi} se tait quand un appel sonne`, async () => {
    const b = await tablette();
    try {
      if (quoi === 'un message') {
        b.posts.unshift(envoi({ type: 'message', image: null, authorName: 'Marc', authorUid: 'marc', text: 'Bonjour Maman, je passerai te voir samedi après-midi avec les enfants, gros bisous' }));
        await b.android('onPosts', lot(b.posts));
      } else {
        await b.android('onReminders', { reminders: [RAPPEL] });
        await b.page.clock.fastForward(60000);
      }
      await b.avancer(3000);
      await b.page.evaluate(() => window.__visage());
      await b.avancer(1500);
      assert.ok((await b.appels('speak')).length >= 1, 'la lecture a commencé');
      await b.vider();
      await b.android('onGsm', { etat: 'sonne', ...JULIE_APPELLE });
      await b.avancer(500);
      assert.ok((await b.appels('stopSpeaking')).length >= 1, 'la voix est arrêtée');
      await sansErreur(b);
    } finally { await b.fermer(); }
  });
}

test('Papote relancée la nuit (mise à jour à distance) : le logo du démarrage ne passe pas par-dessus l’écran noir', async () => {
  const b = await ouvrir('2026-12-14T03:00:00', { telephone: true, push: true });
  try {
    await b.avancer(500);
    await b.android('onStatus', { state: 'ok' });
    await b.android('onPosts', lot([envoi({ seen: true })]));
    await b.avancer(1500);
    assert.ok((await b.appels('setSleep')).some((a) => a.args[0] === true), 'veille de nuit');
    const dessus = await b.page.evaluate(() => { const e = document.elementFromPoint(640, 400); return getComputedStyle(e).backgroundColor; });
    assert.strictEqual(dessus, 'rgb(0, 0, 0)', 'écran noir, pas le logo sur fond crème');
    // Un toucher la réveille : la page normale revient (le logo, s'il est encore là, aussi).
    await b.page.evaluate(() => document.elementFromPoint(640, 400).dispatchEvent(new Event('touchstart', { cancelable: true })));
    await b.avancer(1500);
    assert.notStrictEqual(await b.page.evaluate(() => document.getElementById('boot') && document.getElementById('boot').style.visibility), 'hidden', 'logo plus caché une fois réveillée');
    await sansErreur(b);
  } finally { await b.fermer(); }
});
