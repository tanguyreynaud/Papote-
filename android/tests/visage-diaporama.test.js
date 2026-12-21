// « Vu » pendant le diaporama (Tanguy, 16/12 et 19/12) : une photo jamais vue qui passe sur l'accueil ou dans le
// diaporama qui défile tout seul allume la caméra pendant qu'elle est à l'écran ; visage vu = l'envoi passe « vu ».
// Une photo déjà vue n'allume jamais la caméra ; le diaporama qui défile seul ne compte plus « vu » sans visage.
// Vraie surveillance d'appels.js, détecteur imité (etat.visage = 'faux' : il voit un visage quand l'essai le dit).
// Lancement : node --test android/tests/visage-diaporama.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot, envoi } = require('./banc');

const famille = () => ({
  firebase: true,
  visage: 'faux',
  code: 'ABCD2345',
  base: {
    'invites/ABCD2345': { fid: 'F1', kind: 'tablette' },
    'families/F1': { name: 'Mamie' },
    'families/F1/members/julie': { name: 'Julie', role: 'famille', status: 'active' },
  },
});

async function tablette() {
  const b = await ouvrir('2026-10-26T10:00:00', famille());
  await b.page.evaluate(() => {
    const vraie = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    window.__camera = 0;
    navigator.mediaDevices.getUserMedia = (c) => { window.__camera += 1; return vraie(c); };
  });
  return b;
}
const vus = async (b) => (await b.appels('markSeen')).map((a) => a.args[0]);
async function vuEnMoinsDe(b, id, max) {
  for (let t = 0; t < max; t += 500) {
    if ((await vus(b)).includes(id)) return true;
    await b.patienter(500);
  }
  return (await vus(b)).includes(id);
}

// « Sans sonner » (diaporama: true) : la photo n'est jamais montrée en grand, l'accueil est sa seule chance.
test('accueil : photo jamais vue, personne devant puis Mamie devant : « vu » seulement quand son visage est vu', async () => {
  const b = await tablette();
  try {
    await b.android('onPosts', lot([envoi({ id: 'p1', diaporama: true })]));
    await b.patienter(8000);
    assert.ok(await b.visible('#frame-img'), 'la photo est sur l\'accueil');
    assert.ok(await b.page.evaluate(() => window.__camera) >= 1, 'la caméra regarde pendant la photo jamais vue');
    assert.deepStrictEqual(await vus(b), [], 'personne devant : pas « vu »');
    await b.etat({ visageVu: true });
    assert.ok(await vuEnMoinsDe(b, 'p1', 10000), 'visage vu : la photo passe « vu »');
  } finally { await b.fermer(); }
});

test('accueil : photo déjà vue, la caméra ne s\'allume pas', async () => {
  const b = await tablette();
  try {
    await b.android('onPosts', lot([envoi({ id: 'p1', seen: true }), envoi({ id: 'p2', seen: true })]));
    await b.patienter(40000); // trois photos de l'accueil (12 s chacune), avant le coup d'œil de présence (1 min)
    assert.strictEqual(await b.page.evaluate(() => window.__camera), 0, 'aucune caméra pour des photos déjà vues');
  } finally { await b.fermer(); }
});

test('accueil : visage vu sous un rappel affiché par-dessus, la photo n\'est pas comptée « vue », puis l\'est une fois le rappel fermé', async () => {
  const b = await tablette();
  try {
    await b.android('onPosts', lot([envoi({ id: 'p1', diaporama: true })]));
    await b.patienter(6000);
    await b.android('onReminders', { reminders: [{ id: 'r1', title: 'Prendre les médicaments', kind: 'medicament', time: '10:00', repeat: 'daily', date: '', days: [], lastAck: '', avanceMin: 0, finLe: '', enPauseJusquau: '', voice: '' }] });
    await b.patienter(2000);
    assert.ok(await b.visible('#reminder-alert'), 'rappel par-dessus l\'accueil');
    await b.etat({ visageVu: true });
    await b.patienter(6000);
    assert.ok(!(await vus(b)).includes('p1'), 'la photo cachée par le rappel n\'est pas « vue »');
    // Le rappel fermé, la même photo est de nouveau à l'écran : la caméra reprend pour elle.
    await b.toucher('#reminder-done');
    await b.patienter(1000);
    assert.ok(!(await b.visible('#reminder-alert')), 'rappel fermé');
    assert.ok(await vuEnMoinsDe(b, 'p1', 8000), 'photo revenue à l\'écran, visage vu : « vue »');
  } finally { await b.fermer(); }
});

test('diaporama : la photo touchée est « vue », la suivante (défilement seul) attend le visage', async () => {
  const b = await tablette();
  try {
    // La plus récente d'abord : p2 (vue) sur l'accueil, p1 (jamais vue) vient ensuite dans le diaporama.
    await b.android('onPosts', lot([envoi({ id: 'p2', seen: true, createdAt: Date.parse('2026-10-26T09:30:00+01:00') }),
      envoi({ id: 'p1', diaporama: true, createdAt: Date.parse('2026-10-26T09:00:00+01:00') })]));
    await b.patienter(1000);
    await b.toucher('#home-frame');
    await b.patienter(1000);
    assert.ok(await b.visible('#view-photos'), 'diaporama ouvert par un toucher');
    await b.patienter(11000); // défilement tout seul : p1 à l'écran
    assert.deepStrictEqual(await vus(b), [], 'défilement seul, personne devant : p1 pas « vue »');
    await b.etat({ visageVu: true });
    assert.ok(await vuEnMoinsDe(b, 'p1', 8000), 'visage vu pendant p1 : « vue »');
  } finally { await b.fermer(); }
});

test('diaporama : ouvert par un toucher sur une photo jamais vue, elle est « vue » tout de suite', async () => {
  const b = await tablette();
  try {
    await b.android('onPosts', lot([envoi({ id: 'p1', diaporama: true })]));
    await b.patienter(1000);
    await b.toucher('#home-frame');
    await b.patienter(500);
    assert.deepStrictEqual(await vus(b), ['p1'], 'elle a touché : elle est là');
  } finally { await b.fermer(); }
});
