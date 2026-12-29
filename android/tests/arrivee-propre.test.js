// Arrivée propre chez le client (Tanguy, 29/12) : « Bonjour », puis l'accueil. Rien de ce qui attendait ne s'ouvre en
// grand (photo, rappel, anniversaire) ; ce qui vient après s'affiche comme d'habitude ; un appel sonne toujours.
// Lancement : node --test android/tests/arrivee-propre.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot, envoi } = require('./banc');

const JOUR = '2026-12-30';
const VOYAGE = { state: 'welcome', step: 'voyage', nom: 'Emma', ref: 'T-004', motif: 'preparation' };
const rappel = (id, time, plus = {}) => ({ id, title: `Rappel ${id}`, time, days: [], date: JOUR, kind: 'autre', ...plus });
const image = async (b, nom) => {
  if (!process.env.CAPTURES) return;
  await new Promise((r) => setTimeout(r, 1000));
  await b.page.screenshot({ path: `${process.env.CAPTURES}/${nom}.png` });
};
const grands = ['#overlay', '#reminder-alert', '#bday-alert'];
async function rienEnGrand(b, quand) {
  for (const g of grands) assert.ok(!(await b.visible(g)), `${g} ${quand}`);
}

// Arrivée à « heure », avec tout ce qui attend déjà.
async function arriver(heure, { rappels = [], anniversaires = [], posts = [], secteur = true } = {}) {
  const b = await ouvrir(`${JOUR}T${heure}`, { bonjour: true });
  await b.etat({ secteur });
  // Comme Sync.java au chargement de la page : le statut d'abord, la famille ensuite.
  await b.android('onStatus', VOYAGE);
  await b.android('onFamily', { people: ['Julie', 'Thomas'].map((name) => ({ uid: name.toLowerCase(), name, tel: '0600000000' })), faces: {}, birthdays: anniversaires });
  await b.avancer(2500);
  await b.android('onReminders', { reminders: rappels });
  await b.android('onPosts', { ...lot(posts), familyName: 'Emma' });
  await b.android('onStatus', { state: 'ok' });
  return b;
}

test('tout attendait : « Bonjour », puis l’accueil, et rien ne s’ouvre dans l’heure qui suit', async () => {
  const b = await arriver('10:00:20', {
    rappels: [rappel('matin', '09:30'), rappel('pile', '10:00'), rappel('bientot', '10:10', { avanceMin: 15 })],
    anniversaires: [{ id: 'a1', name: 'Julie', day: 30, month: 12 }],
    posts: [envoi({ diaporama: true }), envoi({ diaporama: true, type: 'video', image: null, video: '/v.mp4' })],
  });
  try {
    await b.avancer(500);
    assert.ok(await b.visible('.bonjour'));
    await b.avancer(8000);
    assert.ok(!(await b.visible('.welcome')), 'l’accueil');
    await rienEnGrand(b, 'à l’arrivée');
    assert.ok(await b.visible('#bday-banner'), 'l’anniversaire est écrit sur l’accueil');
    assert.strictEqual((await b.appels('markSeen')).length, 0);
    await image(b, 'accueil-arrivee');
    // La page se recharge juste après (mise à jour) : toujours rien.
    await b.page.reload(); await b.avancer(100);
    await b.etat({ bonjour: false });
    await b.android('onReminders', { reminders: [rappel('matin', '09:30'), rappel('pile', '10:00'), rappel('bientot', '10:10', { avanceMin: 15 })] });
    await b.android('onFamily', { people: [], faces: {}, birthdays: [{ id: 'a1', name: 'Julie', day: 30, month: 12 }] });
    await b.android('onPosts', { ...lot([]), familyName: 'Emma' });
    await b.android('onStatus', { state: 'ok' });
    await b.avancer(5 * 60000);
    await rienEnGrand(b, 'après un rechargement');
    // Le rappel de 10 h 10 vient à son heure, sans avoir été annoncé.
    await b.avancer(5 * 60000);
    assert.ok(await b.visible('#reminder-alert'));
    assert.strictEqual(await b.texte('#reminder-title'), 'Rappel bientot');
    assert.match(await b.texte('#reminder-when'), /C'est l'heure/);
    assert.deepStrictEqual(await b.appels('erreurJS'), []);
  } finally { await b.fermer(); }
});

test('après l’arrivée : une nouvelle photo s’ouvre en grand, et le lendemain tout est comme d’habitude', async () => {
  const b = await arriver('10:00:20', { rappels: [rappel('demain', '09:30', { date: '2026-12-31' })], anniversaires: [{ id: 'a2', name: 'Thomas', day: 31, month: 12 }] });
  try {
    await b.avancer(9000);
    await b.android('onPosts', { ...lot([envoi()]), familyName: 'Emma' });
    await b.avancer(1000);
    assert.ok(await b.visible('#overlay'));
    await b.avancer(1000); await b.toucher('#overlay-close'); await b.avancer(1000);
    await b.page.clock.fastForward(23 * 3600000); // 9 h 00 le 31
    await b.avancer(2 * 60000);
    assert.ok(await b.visible('#bday-alert'), 'la carte d’anniversaire du lendemain');
    await b.avancer(40 * 60000);
    assert.ok((await b.appels('seenReminder')).length || await b.visible('#reminder-alert') || (await b.page.evaluate(() => localStorage.getItem('papote.rappelsEssais') || '')).includes('demain'), 'le rappel du lendemain');
  } finally { await b.fermer(); }
});

test('arrivée à 8 h : l’anniversaire du jour s’ouvre à 9 h, comme tous les matins', async () => {
  const b = await arriver('08:00:20', { anniversaires: [{ id: 'a1', name: 'Julie', day: 30, month: 12 }] });
  try {
    await b.avancer(10000);
    await rienEnGrand(b, 'à 8 h');
    await b.page.clock.fastForward(60 * 60000); await b.avancer(2 * 60000);
    assert.ok(await b.visible('#bday-alert'));
  } finally { await b.fermer(); }
});

test('« Redire Bonjour » un autre jour ne cache pas le rappel en cours', async () => {
  const b = await ouvrir(`${JOUR}T10:00:20`, { bonjour: true });
  try {
    await b.page.evaluate(() => localStorage.setItem('papote.arriveeLe', String(Date.now() - 3 * 86400000)));
    await b.page.reload(); await b.avancer(100);
    await b.android('onPosts', { ...lot([]), familyName: 'Emma' });
    await b.android('onReminders', { reminders: [rappel('midi', '10:01')] });
    await b.android('onStatus', { state: 'ok' });
    await b.avancer(70000);
    assert.ok(await b.visible('#reminder-alert'));
  } finally { await b.fermer(); }
});

// Tanguy, 29/12 : vérifier qu'elle est branchée, sinon le demander.
test('pas branchée à la fin de l’arrivée : « Branchez la tablette », SOS reste libre, et tout part au branchement', async () => {
  const b = await arriver('10:00:20', { posts: [envoi({ diaporama: true })], secteur: false });
  try {
    await b.avancer(500);
    assert.ok(!(await b.visible('.a-brancher')), 'pas pendant « Bonjour »');
    await b.avancer(8000);
    assert.match(await b.texte('.a-brancher'), /Branchez la tablette.*support/);
    assert.ok(!(await b.visible('.power-banner')), 'dit une seule fois');
    await image(b, 'a-brancher');
    const libre = await b.page.evaluate(() => {
      const c = document.querySelector('.a-brancher').getBoundingClientRect();
      return ['#clock', '.sos-btn, .home-sos, [id*=sos]'].every((s) => [...document.querySelectorAll('#view-home ' + s.split(', ').join(', #view-home '))].filter((e) => e.offsetWidth).every((e) => e.getBoundingClientRect().right <= c.left + 1));
    });
    assert.ok(libre, 'heure et SOS jamais couverts');
    await b.etat({ secteur: true }); await b.android('onPower', { plugged: true }); await b.avancer(700);
    assert.ok(!(await b.visible('.a-brancher')));
    // Débranchée ensuite : l'étiquette habituelle, pas le grand écran.
    await b.etat({ secteur: false }); await b.android('onPower', { plugged: false }); await b.avancer(700);
    assert.ok(!(await b.visible('.a-brancher')));
    assert.ok(await b.visible('.power-banner'));
    assert.deepStrictEqual(await b.appels('erreurJS'), []);
  } finally { await b.fermer(); }
});

test('jamais branchée (câble perdu) : au bout de 10 minutes les photos reviennent, l’étiquette reste', async () => {
  const b = await arriver('10:00:20', { posts: [envoi({ diaporama: true })], secteur: false });
  try {
    await b.avancer(9000);
    assert.ok(await b.visible('.a-brancher'));
    await b.avancer(11 * 60000);
    assert.ok(!(await b.visible('.a-brancher')));
    assert.match(await b.texte('.power-banner'), /rebrancher/);
  } finally { await b.fermer(); }
});

test('déjà branchée à l’arrivée : rien de plus', async () => {
  const b = await arriver('10:00:20', { posts: [envoi({ diaporama: true })] });
  try {
    await b.avancer(9000);
    assert.ok(!(await b.visible('.a-brancher')));
  } finally { await b.fermer(); }
});
