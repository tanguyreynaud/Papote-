// Rappel affiché : la caméra doit VRAIMENT se mettre à regarder (essai réel de Tanguy du 11/12, tablette 2.99.135 :
// « Prendre les médicaments » sonnait, il était devant, rien n'a été lu à voix haute et l'appli ne disait pas « vu »).
// Ici tourne la vraie surveillance d'appels.js (caméra imitée par Chromium, partage entre un envoi et un rappel,
// minuteries) ; seul le détecteur est imité (etat.visage = 'faux' : il voit un visage quand l'essai le dit).
// Lancement : node --test android/tests/visage-rappel.test.js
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
const rappel = (heure, avanceMin = 0) => ({ reminders: [{ id: 'r1', title: 'Prendre les médicaments', kind: 'medicament', time: heure, repeat: 'daily', date: '', days: [], lastAck: '', avanceMin, finLe: '', enPauseJusquau: '', voice: '' }] });

async function tablette(etat) {
  const b = await ouvrir('2026-10-26T10:00:00', etat);
  await b.android('onPosts', lot([]));
  // Combien de fois la caméra est demandée (et, avec __cameraKo, combien de fois elle est encore refusée).
  await b.page.evaluate(() => {
    const vraie = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    window.__camera = 0;
    window.__cameraKo = 0;
    navigator.mediaDevices.getUserMedia = (c) => {
      window.__camera += 1;
      if (window.__cameraKo > 0) { window.__cameraKo -= 1; return Promise.reject(new DOMException('Could not start video source', 'NotReadableError')); }
      return vraie(c);
    };
  });
  return b;
}
// Attend (vrai temps et heure de la page) que le rappel ait été vu, au plus `max` ms.
async function vuEnMoinsDe(b, max) {
  for (let t = 0; t < max; t += 500) {
    if ((await b.appels('seenReminder')).length) return true;
    await b.patienter(500);
  }
  return (await b.appels('seenReminder')).length > 0;
}
async function vuEtLu(b, quoi) {
  const vus = await b.appels('seenReminder');
  assert.strictEqual(vus.length, 1, `${quoi} : « vu » dit une fois à la famille`);
  assert.strictEqual(vus[0].args[0], 'r1');
  assert.deepStrictEqual((await b.appels('speak')).map((a) => a.args[0]), ['Prendre les médicaments'], `${quoi} : le rappel est lu à voix haute`);
}

test('rappel à l\'heure, Mamie devant : la caméra regarde, le rappel est lu et « vu » part à la famille', async () => {
  const b = await tablette(famille());
  try {
    await b.patienter(30000);
    await b.android('onReminders', rappel('10:01'));
    await b.patienter(32000);
    assert.ok(await b.visible('#reminder-alert'), 'rappel affiché à 10 h 01');
    assert.deepStrictEqual(await b.appels('seenReminder'), [], 'personne devant : pas « vu »');
    await b.etat({ visageVu: true });
    assert.ok(await vuEnMoinsDe(b, 15000), 'visage vu en quelques secondes');
    await vuEtLu(b, 'rappel à l\'heure');
  } finally { await b.fermer(); }
});

test('annonce 15 minutes avant pas vue, puis « C\'est l\'heure » : la caméra regarde encore', async () => {
  const b = await tablette(famille());
  try {
    await b.patienter(25000);
    await b.android('onReminders', rappel('10:16', 15));
    await b.patienter(40000);
    assert.match(await b.texte('#reminder-when'), /Dans 15 minutes/);
    await b.avancer(15 * 60000);
    assert.match(await b.texte('#reminder-when'), /C'est l'heure/);
    await b.etat({ visageVu: true });
    assert.ok(await vuEnMoinsDe(b, 15000), 'visage vu à l\'heure');
    await vuEtLu(b, 'à l\'heure après l\'annonce');
  } finally { await b.fermer(); }
});

// Papote vient de démarrer (mise à jour, relance) : le détecteur se prépare encore. Un envoi est regardé, le rappel
// prend sa place. Avant : la caméra de l'envoi était éteinte et le rappel n'en recevait jamais, jusqu'à sa fermeture.
test('rappel qui prend la place d\'un envoi pendant que le détecteur se prépare : il est quand même regardé', async () => {
  const b = await tablette(famille({ visageRetenu: true }));
  try {
    await b.patienter(2000);
    await b.android('onPosts', lot([envoi({ type: 'message', text: 'Coucou', image: null })]));
    await b.patienter(3000);
    assert.ok(await b.visible('#overlay'), 'envoi affiché, caméra demandée');
    await b.android('onReminders', rappel('10:00'));
    await b.patienter(3000);
    assert.ok(await b.visible('#reminder-alert'), 'le rappel a pris la place');
    await b.page.evaluate(() => { window.__etat.visageRetenu = false; if (window.__lacherVisage) window.__lacherVisage(); });
    await b.etat({ visageVu: true });
    assert.ok(await vuEnMoinsDe(b, 15000), 'rappel vu une fois le détecteur prêt');
    await vuEtLu(b, 'rappel après un envoi');
  } finally { await b.fermer(); }
});

// Avant : un seul échec du détecteur, et plus aucun essai pendant 30 minutes (trois rappels de suite jamais regardés).
test('détecteur de visage qui ne démarre pas du premier coup : nouvel essai pendant que le rappel est affiché', async () => {
  const b = await tablette(famille({ visageKo: true }));
  try {
    await b.patienter(25000);
    await b.android('onReminders', rappel('10:01'));
    await b.patienter(40000);
    assert.ok(await b.visible('#reminder-alert'), 'rappel affiché');
    await b.etat({ visageKo: false, visageVu: true });
    assert.ok(await vuEnMoinsDe(b, 90000), 'vu dans la minute et demie, pas 30 minutes plus tard');
    assert.ok(await b.visible('#reminder-alert'), 'toujours le même affichage du rappel');
    await vuEtLu(b, 'rappel après une panne du détecteur');
  } finally { await b.fermer(); }
});

// La caméra refuse une fois (encore tenue par l'appel ou la sonnerie qui vient de finir). Avant : aucun nouvel essai.
test('caméra refusée au moment du rappel : elle est redemandée quelques secondes plus tard', async () => {
  const b = await tablette(famille());
  try {
    await b.patienter(100000); // le coup d'œil de l'accueil (à 1 min, 30 s) est passé : il ne peut pas aider
    await b.page.evaluate(() => { window.__cameraKo = 1; });
    await b.android('onReminders', rappel('10:02'));
    await b.patienter(22000);
    assert.ok(await b.visible('#reminder-alert'), 'rappel affiché à 10 h 02');
    await b.etat({ visageVu: true });
    assert.ok(await vuEnMoinsDe(b, 20000), 'caméra redemandée, visage vu');
    await vuEtLu(b, 'rappel après un refus de la caméra');
  } finally { await b.fermer(); }
});

// Papote se relance (mise à jour) avec un rappel à l'écran : il se rouvre avant que la page des appels, qui tient la
// caméra, soit chargée. Avant : « Caméra : pas de détection de visage », et il n'était jamais regardé.
test('rappel ouvert avant que la page des appels soit chargée : regardé dès qu\'elle arrive', async () => {
  const b = await tablette(famille({ appelsRetard: 4000 }));
  try {
    await b.android('onReminders', rappel('10:00'));
    await b.avancer(500);
    assert.ok(await b.visible('#reminder-alert'), 'rappel affiché tout de suite');
    assert.strictEqual(await b.page.evaluate(() => typeof window.papoteWatchPresence), 'undefined', 'la page des appels n\'est pas encore là');
    await b.etat({ visageVu: true });
    assert.ok(await vuEnMoinsDe(b, 30000), 'vu une fois la page des appels chargée');
    await vuEtLu(b, 'rappel rouvert au démarrage');
  } finally { await b.fermer(); }
});

// Sans caméra du tout, la famille sait quand même : « C'est fait » touché sur l'annonce compte comme fait (Tanguy, 11/12).
test('« C\'est fait » touché sur l\'annonce : « fait » part à la famille sans caméra', async () => {
  const b = await ouvrir('2026-10-26T10:14:00');
  try {
    await b.android('onPosts', lot([]));
    await b.android('onReminders', rappel('10:30', 15));
    await b.avancer(61000);
    assert.match(await b.texte('#reminder-when'), /Dans 15 minutes/);
    await b.avancer(2000);
    await b.toucher('#reminder-done');
    await b.avancer(1000);
    assert.ok(!(await b.visible('#reminder-alert')), 'annonce fermée');
    const faits = await b.appels('ackReminder');
    assert.strictEqual(faits.length, 1, '« fait » dit à la famille');
    assert.deepStrictEqual(faits[0].args, ['r1', '2026-10-26 10:15']);
  } finally { await b.fermer(); }
});
