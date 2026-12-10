// Journée de Mamie rejouée, 4e passe (10/12/2026) : tous les écrans et événements deux à deux, et la file d'attente
// qu'ont créée les passes 2 et 3 (rien ne reste bloqué pour toujours, l'ordre est gardé, « vu » seulement quand vraiment vu).
// Défauts vus ce jour-là :
//  1. la carte d'anniversaire ne se fermait jamais seule : Mamie absente à 9 h, tous les envois de la journée attendaient
//     derrière elle (la famille voyait « pas encore vu »), toute la nuit, et la carte de la veille était encore là au réveil ;
//  2. abonnement mis en pause (ou tablette verrouillée) pendant la vidéo ou le vocal d'un envoi : la vidéo continuait
//     par-dessus l'écran de pause (le lecteur d'Android passe au-dessus de la page), la caméra regardait encore, et un
//     rappel ouvert restait lu et compté « vu » sous l'écran de pause jusqu'à la minute suivante ;
//  3. Papote relancée (mise à jour à distance, coupure de courant) : l'envoi ou le rappel s'ouvrait SOUS le logo du
//     démarrage (jusqu'à 20 s), était lu à voix haute et compté « vu » sans que Mamie le voie ;
//  4. un envoi effacé par le proche pendant qu'il attendait son tour s'affichait quand même ensuite (et restait à l'écran
//     s'il était déjà affiché) ; pareil pour un rappel supprimé pendant qu'il était mis de côté par un appel ;
//  5. « Redémarrer la tablette ? » ou un appel qui sonne par-dessus un rappel ouvert : le rappel restait regardé par la
//     caméra et lu à voix haute dessous jusqu'à la minute suivante (compté « vu » sans être vu).
// Lancement : node --test android/tests/journee-mamie-4.test.js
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
const surveillances = (b) => b.page.evaluate(() => window.__surveillances.size);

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
  const p = envoi({ authorName: 'Marc', authorUid: 'marc', text: 'Bisous de nous trois', ...champs });
  b.posts.unshift(p);
  await b.android('onPosts', lot(b.posts));
  return p;
}

test('carte d\'anniversaire jamais touchée : elle se ferme seule, les envois ne restent pas bloqués derrière elle', async () => {
  const b = await tablette('2026-12-14T09:00:05', ANNIV);
  try {
    await b.avancer(3000);
    assert.ok(await ouvert(b, 'bday-alert'), 'la carte s\'ouvre à 9 h');
    await nouvelEnvoi(b);
    await b.avancer(3000);
    assert.ok(!(await ouvert(b, 'overlay')), 'l\'envoi attend la carte');
    // Mamie n'est pas là. La carte se ferme après la durée d'affichage (5 min sans réglage), sans alerte du filet.
    for (let i = 0; i < 6; i++) await b.avancer(60000);
    assert.ok(!(await ouvert(b, 'bday-alert')), 'la carte s\'est fermée seule');
    assert.ok(!(await b.appels('gardeFou')).some((x) => x.args[1] === true), 'pas d\'alerte urgente « fenêtre restée ouverte »');
    assert.ok(await ouvert(b, 'overlay'), 'l\'envoi qui attendait s\'affiche');
    // Le bandeau de l'accueil la rouvre toujours.
    assert.ok(await b.visible('#bday-banner'), 'le bandeau d\'anniversaire reste sur l\'accueil');
  } finally { await b.fermer(); }
});

test('carte d\'anniversaire ouverte au coucher : elle ne reste pas jusqu\'au lendemain', async () => {
  const b = await tablette('2026-12-14T22:59:00', ANNIV);
  try {
    // Ouverte par le bandeau juste avant 23 h, puis la nuit tombe.
    await b.page.evaluate(() => document.getElementById('bday-banner').click());
    await b.avancer(1000);
    assert.ok(await ouvert(b, 'bday-alert'));
    for (let i = 0; i < 3; i++) await b.avancer(60000);
    assert.ok(!(await ouvert(b, 'bday-alert')), 'pas de carte sous l\'écran de nuit');
  } finally { await b.fermer(); }
});

for (const etat of [{ subscription: 'suspendu' }, { perdue: true }]) {
  test(`${etat.perdue ? 'tablette verrouillée' : 'abonnement en pause'} pendant la vidéo d'un envoi : la vidéo s'arrête, la caméra aussi`, async () => {
    const b = await tablette('2026-12-14T11:00:00');
    try {
      await nouvelEnvoi(b, { type: 'video', image: null, video: `${ORIGIN}/photos/v.mp4`, text: '' });
      await b.avancer(2000);
      await b.page.evaluate(() => window.__visage());
      await b.avancer(3000);
      assert.ok((await noms(b)).some((n) => /^playVideo/.test(n)), 'la vidéo joue');
      await b.vider();
      await b.android('onPosts', lot(b.posts, etat));
      await b.avancer(1000);
      assert.ok((await noms(b)).includes('stopVideo'), 'la vidéo s\'arrête sous l\'écran de pause');
      assert.strictEqual(await surveillances(b), 0, 'la caméra ne regarde plus');
    } finally { await b.fermer(); }
  });
}

test('abonnement en pause pendant un rappel : il se cache tout de suite, ni lu ni « vu » dessous', async () => {
  const b = await tablette('2026-12-14T09:59:58');
  try {
    await b.android('onReminders', { reminders: [RAPPEL] });
    await b.avancer(3000);
    assert.ok(await ouvert(b, 'reminder-alert'));
    await b.android('onPosts', lot(b.posts, { subscription: 'suspendu' }));
    await b.vider();
    await b.avancer(1000);
    await b.page.evaluate(() => window.__visage());
    await b.avancer(3000);
    assert.ok(!(await ouvert(b, 'reminder-alert')), 'rappel caché');
    for (const n of ['seenReminder', 'speak']) assert.ok(!(await noms(b)).includes(n), `pas de ${n} sous la pause`);
  } finally { await b.fermer(); }
});

test('Papote relancée : un rappel ou un envoi ne s\'ouvre jamais sous le logo du démarrage, le logo lui laisse la place', async () => {
  const b = await ouvrir('2026-12-14T10:00:10', { telephone: true, push: true });
  const logoLa = () => b.page.evaluate(() => { const e = document.getElementById('boot'); return !!e && !/\bgone\b/.test(e.className); });
  try {
    await b.android('onStatus', { state: 'ok' });
    await b.android('onReminders', { reminders: [RAPPEL] });
    await b.android('onPosts', lot([envoi({ authorName: 'Marc', text: 'Coucou' })]));
    await b.avancer(300);
    // Proches pas encore arrivés : avant, le logo restait 6 s de plus, le rappel ouvert et regardé dessous.
    assert.ok(await ouvert(b, 'reminder-alert'), 'le rappel est ouvert');
    assert.ok(!(await logoLa()), 'le logo s\'en va : le rappel n\'est pas caché dessous');
    await b.avancer(1000);
    await b.toucher('#reminder-done');
    await b.avancer(3000);
    assert.ok(await ouvert(b, 'overlay'), 'puis l\'envoi');
  } finally { await b.fermer(); }
});

test('envoi effacé par le proche pendant qu\'il attend son tour : il ne s\'affiche pas', async () => {
  const b = await tablette('2026-12-14T11:00:00');
  try {
    const a = await nouvelEnvoi(b, { text: 'Premier' });
    const c = await nouvelEnvoi(b, { text: 'Second' });
    await b.avancer(2000);
    assert.ok(await ouvert(b, 'overlay'));
    assert.match(await b.texte('#overlay-text'), /Premier/);
    // Marc efface le second.
    b.posts = b.posts.filter((p) => p !== c);
    await b.android('onPosts', lot(b.posts));
    await b.avancer(1000);
    await b.toucher('#overlay-close');
    await b.avancer(3000);
    assert.ok(!(await ouvert(b, 'overlay')), 'l\'envoi effacé ne vient pas');
    // Effacé pendant qu'il est affiché : il s'en va.
    const d = await nouvelEnvoi(b, { text: 'Troisième' });
    await b.avancer(3000);
    assert.match(await b.texte('#overlay-text'), /Troisième/);
    b.posts = b.posts.filter((p) => p !== d);
    await b.android('onPosts', lot(b.posts));
    await b.avancer(3000);
    assert.ok(!(await ouvert(b, 'overlay')), 'l\'envoi effacé quitte l\'écran');
    assert.ok(!(await b.appels('markSeen')).some((x) => x.args[0] === d.id || x.args[0] === c.id), 'jamais « vu »');
    void a;
  } finally { await b.fermer(); }
});

test('rappel supprimé par la famille pendant qu\'il est mis de côté : il ne revient pas', async () => {
  const b = await tablette('2026-12-14T09:59:58');
  try {
    await b.android('onReminders', { reminders: [RAPPEL] });
    await b.avancer(3000);
    assert.ok(await ouvert(b, 'reminder-alert'));
    await b.android('demanderRedemarrage', {});
    await b.avancer(61000);
    assert.ok(!(await ouvert(b, 'reminder-alert')), 'mis de côté sous « Redémarrer ? »');
    await b.android('onReminders', { reminders: [] });
    await b.toucher('#redemarrer-non');
    await b.avancer(65000);
    assert.ok(!(await ouvert(b, 'reminder-alert')), 'le rappel supprimé ne revient pas');
  } finally { await b.fermer(); }
});

test('« Redémarrer la tablette ? » par-dessus un rappel : le rappel est mis de côté tout de suite, ni lu ni « vu »', async () => {
  const b = await tablette('2026-12-14T09:59:58');
  try {
    await b.android('onReminders', { reminders: [RAPPEL] });
    await b.avancer(3000);
    assert.ok(await ouvert(b, 'reminder-alert'));
    await b.android('demanderRedemarrage', {});
    await b.vider();
    await b.avancer(1000);
    await b.page.evaluate(() => window.__visage());
    await b.avancer(2000);
    for (const n of ['seenReminder', 'speak']) assert.ok(!(await noms(b)).includes(n), `pas de ${n} sous la fenêtre`);
    await b.toucher('#redemarrer-non');
    await b.avancer(65000);
    assert.ok(await ouvert(b, 'reminder-alert'), 'le rappel revient après « Non »');
  } finally { await b.fermer(); }
});
