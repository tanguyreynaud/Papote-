// Journée de Mamie rejouée, 5e passe (10/12/2026) : « Redire Bonjour » (ajouté au lot v pour la remise du 13/12) croisé
// avec le reste de la journée. Défauts vus ce jour-là :
//  1. un proche appelle (carte SIM) pendant « Bonjour » : la sonnerie restait CACHÉE sous l'écran Bonjour (jusqu'à 6 s),
//     la voix « Bonjour Mamie… » parlait par-dessus la sonnerie. Le jour de la remise, la famille appelle justement ;
//  2. un envoi, le rappel de 10 h ou la carte d'anniversaire arrivant pendant « Bonjour » s'ouvraient DESSOUS : lus à
//     voix haute en même temps que « Bonjour », le rappel sonnait sans se voir ;
//  3. « Redire Bonjour » touché le soir : dit à voix haute dans le noir, écran éteint, puis oublié (Mamie ne le voyait jamais) ;
//  4. « Redire Bonjour » pendant qu'une photo, un rappel ou la carte d'anniversaire est à l'écran : il la couvrait 6 s.
// Lancement : node --test android/tests/journee-mamie-5.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot, envoi } = require('./banc');

const PROCHES = {
  faces: {}, birthdays: [],
  people: [
    { uid: 'julie', name: 'Julie', tel: '0612345678' },
    { uid: 'paul', name: 'Paul', tel: '0700000000', responsable: true },
  ],
};
const RAPPEL = { id: 'r1', title: 'Prendre les comprimés', kind: 'medicament', time: '10:00', repeat: 'daily', date: '', days: [], lastAck: '', avanceMin: 0, finLe: '', enPauseJusquau: '', voice: '' };
const JULIE_APPELLE = { sortant: false, numero: '0612345678', uid: 'julie', name: 'Julie' };

async function tablette(heure, famille = PROCHES) {
  const b = await ouvrir(heure, { telephone: true, push: true });
  await b.android('onStatus', { state: 'ok' });
  const posts = [envoi({ seen: true })];
  await b.android('onPosts', lot(posts));
  await b.android('onFamily', famille);
  await b.avancer(8000);
  await b.page.evaluate(() => { window.papoteCallFamily = () => ({ hangup() {} }); });
  b.posts = posts;
  return b;
}
// Papote demande « Bonjour » (ordre « Redire Bonjour » de l'admin), comme Sync.java : bonjourADire puis un état « ok ».
async function redireBonjour(b) {
  await b.etat({ bonjour: true });
  await b.android('onStatus', { state: 'ok' });
}
const bonjourAffiche = (b) => b.page.evaluate(() => { const e = document.querySelector('.bonjour'); return !!e && !e.closest('[hidden]'); });
// Ce qui est vraiment au-dessus, au milieu de l'écran (le premier enfant de <body> qui le porte).
const dessus = (b) => b.page.evaluate(() => {
  let t = document.elementFromPoint(640, 400);
  while (t && t.parentElement && t.parentElement !== document.body) t = t.parentElement;
  return t ? (t.id || String(t.className)) : '';
});
// Bonjour vient dans les ms qui suivent (il dure 6 s) : regardé chaque seconde.
async function bonjourVient(b, ms) {
  for (let t = 0; t < ms; t += 1000) { if (await bonjourAffiche(b)) return true; await b.avancer(1000); }
  return bonjourAffiche(b);
}
const nouvelEnvoi = async (b) => {
  b.posts.unshift(envoi({ authorName: 'Paul', authorUid: 'paul', text: 'Bienvenue Mamie !' }));
  await b.android('onPosts', lot(b.posts));
};

test('un proche appelle pendant « Bonjour » : la sonnerie passe devant tout de suite, la voix se tait, Bonjour revient après', async () => {
  const b = await tablette('2026-12-13T10:30:00');
  try {
    await redireBonjour(b);
    await b.avancer(1000);
    assert.ok(await bonjourAffiche(b), 'Bonjour à l\'écran');
    await b.vider();
    await b.android('onGsm', { etat: 'sonne', ...JULIE_APPELLE });
    await b.avancer(300);
    assert.match(await dessus(b), /gsm-ring/, 'la sonnerie est au-dessus, pas cachée sous Bonjour');
    assert.ok((await b.appels('stopSpeaking')).length > 0, 'la voix de Bonjour se tait');
    await b.avancer(6000);
    assert.ok(!(await b.appels('bonjourDit')).length, 'Bonjour pas compté comme dit : Mamie ne l\'a pas vu');
    await b.android('onGsm', { etat: 'enLigne', ...JULIE_APPELLE });
    await b.avancer(30000);
    await b.android('onGsm', { etat: 'fin', cause: 'raccroche', ...JULIE_APPELLE });
    assert.ok(await bonjourVient(b, 20000), 'Bonjour redit après l\'appel');
  } finally { await b.fermer(); }
});

test('pendant « Bonjour », l\'envoi et le rappel de 10 h attendent sa fin, puis viennent l\'un après l\'autre', async () => {
  const b = await tablette('2026-12-13T09:59:57');
  try {
    await redireBonjour(b);
    await b.avancer(500);
    await nouvelEnvoi(b);
    await b.android('onReminders', { reminders: [RAPPEL] });
    await b.avancer(3000); // 10 h passe
    assert.ok(await bonjourAffiche(b));
    assert.ok(!(await b.visible('#overlay')) && !(await b.visible('#reminder-alert')), 'rien ne s\'ouvre sous Bonjour');
    assert.ok(!(await b.appels('alert')).length, 'le rappel ne sonne pas sous Bonjour');
    await b.avancer(6000); // fin de Bonjour
    assert.ok(!(await bonjourAffiche(b)));
    assert.ok((await b.appels('bonjourDit')).length, 'Bonjour dit');
    assert.ok(await b.visible('#reminder-alert'), 'le rappel vient juste après Bonjour');
    await b.page.evaluate(() => window.__visage());
    await b.avancer(1000);
    await b.toucher('#reminder-done');
    await b.avancer(3000);
    assert.ok(await b.visible('#overlay'), 'puis la photo de Paul');
  } finally { await b.fermer(); }
});

test('« Redire Bonjour » le soir : rien dit dans le noir, Bonjour vient au réveil du matin', async () => {
  const b = await tablette('2026-12-12T23:30:00');
  try {
    await b.avancer(60000);
    assert.ok((await b.appels('setSleep')).some((a) => a.args[0] === true), 'la tablette dort');
    await b.vider();
    await redireBonjour(b);
    await b.avancer(10000);
    assert.ok(!(await b.appels('speakGuide')).length && !(await b.appels('speak')).length, 'rien dit à voix haute dans le noir');
    assert.ok(!(await b.appels('bonjourDit')).length, 'pas oublié');
    await b.avancer(20 * 60000);
    assert.ok(!(await b.appels('bonjourDit')).length, 'toujours pas oublié 20 minutes plus tard');
    // Le lendemain matin, l'écran se rallume (fin de la veille à 7 h) : Bonjour.
    await b.page.clock.setSystemTime(new Date('2026-12-13T07:00:30+01:00'));
    assert.ok(await bonjourVient(b, 70000), 'Bonjour au réveil');
  } finally { await b.fermer(); }
});

test('« Redire Bonjour » pendant qu\'une photo est à l\'écran : il attend « OK » au lieu de la couvrir', async () => {
  const b = await tablette('2026-12-13T10:30:00');
  try {
    await nouvelEnvoi(b);
    await b.avancer(3000);
    assert.ok(await b.visible('#overlay'));
    await redireBonjour(b);
    await b.avancer(2000);
    assert.ok(!(await bonjourAffiche(b)), 'la photo n\'est pas couverte');
    assert.strictEqual(await dessus(b), 'overlay');
    await b.page.evaluate(() => window.__visage());
    await b.avancer(1000);
    await b.toucher('#overlay-close');
    assert.ok(await bonjourVient(b, 5000), 'Bonjour vient juste après');
  } finally { await b.fermer(); }
});

test('Papote relancée la nuit (mise à jour) avec « Bonjour » encore à dire : rien dit avant de savoir qu\'il fait nuit', async () => {
  const b = await ouvrir('2026-12-13T02:00:00', { telephone: true, push: true, bonjour: true });
  try {
    // Android donne l'état « ok » avant les envois (et donc avant les heures de veille de la famille).
    await b.android('onStatus', { state: 'ok' });
    await b.avancer(2000);
    await b.android('onPosts', lot([envoi({ seen: true })]));
    await b.android('onFamily', PROCHES);
    await b.avancer(15000);
    assert.ok(!(await b.appels('speakGuide')).length, 'rien dit à voix haute à 2 h du matin');
    assert.ok(!(await b.appels('bonjourDit')).length, 'Bonjour gardé pour le matin');
  } finally { await b.fermer(); }
});

// Parcours de Mamie rouge la nuit, vert le jour (12/12, CI de 0 h 26 et 1 h 51) : tablette qui entre dans sa famille
// entre 23 h et 5 h, veille coupée par la famille. « Bonjour » attendait les heures de veille de la famille ; pendant
// ce temps, l'écran d'attente de l'installation armait sa fermeture (300 ms après les premiers envois), qui tombait
// ensuite EN PLEIN « Bonjour » : effacé sans être fini, il restait « ouvert » pour toujours et plus aucun envoi ne
// s'affichait (jusqu'au redémarrage de la page). Le jour, « Bonjour » partait avant que cette fermeture soit armée.
// Depuis le 15/12 (Tanguy), la nuit ne se coupe plus : le cas se rejoue l'après-midi, l'écran allumé, avec un ancien
// « active: false » sur la famille (plus suivi).
test('entrée dans la famille, écran allumé : « Bonjour » jusqu\'au bout (pas effacé par la fin de l\'attente), puis l\'envoi s\'affiche', async () => {
  const b = await ouvrir('2026-12-12T15:58:00', { telephone: true, push: true, bonjour: true });
  const champs = { familyName: 'Emma', veille: { active: false, de: 21 * 60, a: 6 * 60 + 30 } };
  const posts = [];
  try {
    await b.android('onStatus', { state: 'welcome', step: 'prepare', etape: '' });
    await b.avancer(500);
    // Comme Sync.java : « ok », puis les premiers envois (avec les heures de veille), puis « ok » republié.
    await b.android('onStatus', { state: 'ok' });
    await b.avancer(100);
    await b.android('onPosts', lot(posts, champs));
    await b.android('onFamily', PROCHES);
    await b.avancer(100);
    await b.android('onStatus', { state: 'ok' });
    await b.avancer(100);
    assert.ok(await bonjourAffiche(b), 'Bonjour à l\'écran : l\'après-midi, l\'écran est allumé');
    await b.avancer(5000);
    assert.ok(await bonjourAffiche(b), 'encore là 5 s après : pas effacé par la fin de l\'écran d\'attente');
    await b.avancer(2000);
    assert.ok(!(await bonjourAffiche(b)), 'fini au bout de 6 s');
    assert.strictEqual((await b.appels('bonjourDit')).length, 1, 'Bonjour dit, oublié par Android');
    posts.unshift(envoi({ authorName: 'Paul', authorUid: 'paul', text: 'Bienvenue Mamie !' }));
    await b.android('onPosts', lot(posts, champs));
    await b.avancer(3000);
    assert.ok(await b.visible('#overlay'), 'la photo de Paul s\'affiche');
  } finally { await b.fermer(); }
});

// Filet : « Bonjour » effacé par autre chose que sa propre fin (ici l'écran d'attente rappelé par Android, puis
// l'accueil) ne retient pas les envois pour toujours.
test('« Bonjour » effacé sans avoir fini : les envois ne sont pas retenus pour toujours', async () => {
  const b = await tablette('2026-12-13T10:30:00');
  try {
    await redireBonjour(b);
    await b.avancer(1000);
    assert.ok(await bonjourAffiche(b), 'Bonjour à l\'écran');
    await b.page.evaluate(() => window.PapoteBienvenue.hide());
    await nouvelEnvoi(b);
    await b.avancer(15000);
    assert.ok(await b.visible('#overlay'), 'la photo de Paul finit par s\'afficher');
  } finally { await b.fermer(); }
});
