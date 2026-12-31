// Essais des écrans de la tablette, sans tablette (voir banc.js).
// Lancement : node --test android/tests/   (Playwright et Chromium nécessaires)
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, envoi, lot, ORIGIN } = require('./banc');

// Chaque essai vérifie aussi qu'aucune erreur JavaScript n'est passée.
// attendus : notes voulues dans le journal (logError) que l'essai vérifie lui-même (ex. « tablette pas reliée »).
async function sansErreur(b, attendus = []) {
  const erreurs = (await b.appels('erreurJS')).concat((await b.appels('logError'))
    .filter((a) => !attendus.some((m) => m.test(String(a.args && a.args[0])))));
  assert.deepStrictEqual(erreurs, [], 'erreurs JavaScript');
}

// La page reçoit les envois du plus récent au plus ancien (Sync.publishPosts).
const recentsDabord = (liste) => liste.slice().sort((a, c) => c.createdAt - a.createdAt);

test('file des envois : 5 au plus, du plus ancien au plus récent, OK passe au suivant', async () => {
  const b = await ouvrir();
  try {
    const envois = [];
    for (let i = 0; i < 7; i++) envois.push(envoi({ text: `Photo ${i + 1}` }));
    await b.android('onPosts', lot(recentsDabord(envois)));
    await b.avancer(800);
    // Les 2 plus anciennes ne s'affichent pas en grand (elles restent dans le diaporama).
    assert.match(await b.texte('#overlay-text'), /Photo 3/);
    for (let i = 3; i <= 7; i++) {
      assert.ok(await b.visible('#overlay'), `photo ${i} affichée`);
      assert.match(await b.texte('#overlay-text'), new RegExp(`Photo ${i}`));
      await b.toucher('#overlay-close');
      await b.avancer(800); // « OK » ne répond qu'après 0,7 s d'affichage (un doigt déjà parti ne ferme pas la suivante)
    }
    assert.ok(!(await b.visible('#overlay')), 'plus rien à montrer');
    const vus = (await b.appels('markSeen')).map((a) => a.args[0]);
    assert.deepStrictEqual(vus, envois.slice(2).map((e) => e.id));
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// Tanguy, 29/12 : un message écrit écarté de la file n'était nulle part ailleurs, Mamie ne le voyait jamais.
async function fileComplete(envois, attendus) {
  const b = await ouvrir();
  try {
    await b.android('onPosts', lot(recentsDabord(envois)));
    await b.avancer(800);
    for (const e of attendus) {
      assert.ok(await b.visible('#overlay'), `${e.id} affiché`);
      await b.toucher('#overlay-close');
      await b.avancer(800);
    }
    assert.ok(!(await b.visible('#overlay')), 'plus rien à montrer');
    assert.deepStrictEqual((await b.appels('markSeen')).map((a) => a.args[0]), attendus.map((e) => e.id));
    await sansErreur(b);
  } finally { await b.fermer(); }
}
const message = (n) => envoi({ type: 'message', image: null, text: `Mot ${n}` });

test('8 messages écrits d\'un coup : Mamie les voit tous, du plus ancien au plus récent', async () => {
  const mots = [];
  for (let i = 1; i <= 8; i++) mots.push(message(i));
  await fileComplete(mots, mots);
});

test('messages et photos mêlés : tous les messages, et les 5 dernières photos', async () => {
  const envois = [];
  for (let i = 1; i <= 7; i++) envois.push(message(i), envoi({ text: `Photo ${i}` }));
  await fileComplete(envois, envois.filter((e, i) => i % 2 === 0 || i >= 4));
});

test('un doigt déjà parti quand la photo s\'affiche (elle jouait, elle visait « Accueil ») : « OK » bouge, la photo reste et n\'est pas comptée vue', async () => {
  const b = await ouvrir();
  try {
    const e1 = envoi({ text: 'Première' });
    const e2 = envoi({ text: 'Deuxième' });
    await b.android('onPosts', lot(recentsDabord([e1, e2])));
    await b.avancer(200);
    assert.ok(await b.visible('#overlay'), 'photo affichée');
    await b.toucher('#overlay-close');
    await b.avancer(200);
    assert.ok(await b.visible('#overlay'), 'toujours affichée');
    assert.match(await b.texte('#overlay-text'), /Première/);
    assert.deepStrictEqual(await b.appels('markSeen'), [], 'pas comptée vue');
    assert.ok(await b.page.evaluate(() => document.getElementById('overlay-close').classList.contains('trop-tot')), 'le bouton a bougé : le toucher se voit');
    // Une fois la photo là depuis 0,7 s, « OK » ferme comme avant ; la suivante est protégée de la même façon
    // (double toucher sur « OK » : la deuxième ne part pas sans avoir été vue).
    await b.avancer(600);
    await b.page.evaluate(() => { const o = document.querySelector('#overlay-close'); o.click(); o.click(); });
    await b.avancer(300);
    assert.ok(await b.visible('#overlay'), 'la deuxième est affichée');
    assert.match(await b.texte('#overlay-text'), /Deuxième/);
    assert.deepStrictEqual((await b.appels('markSeen')).map((a) => a.args[0]), [e1.id]);
    await b.avancer(600);
    await b.toucher('#overlay-close');
    await b.avancer(300);
    assert.ok(!(await b.visible('#overlay')), 'plus rien à montrer');
    assert.deepStrictEqual((await b.appels('markSeen')).map((a) => a.args[0]), [e1.id, e2.id]);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('rappel qui s\'affiche sous le doigt : « C\'est fait » ne confirme pas dans la première demi-seconde', async () => {
  const b = await ouvrir('2026-10-26T10:29:58');
  try {
    await b.android('onPosts', lot([]));
    await b.android('onReminders', { reminders: [{ id: 'r1', title: 'Cachet du matin', kind: 'medicament', time: '10:30', repeat: 'daily', date: '', days: [], lastAck: '', avanceMin: 0, finLe: '' }] });
    for (let i = 0; i < 400 && !(await b.visible('#reminder-alert')); i++) await b.avancer(100);
    assert.ok(await b.visible('#reminder-alert'), 'rappel affiché');
    await b.toucher('#reminder-done');
    await b.avancer(100);
    assert.ok(await b.visible('#reminder-alert'), 'toujours affiché');
    assert.deepStrictEqual(await b.appels('ackReminder'), [], 'pas confirmé');
    await b.avancer(800);
    await b.toucher('#reminder-done');
    await b.avancer(1000);
    assert.ok(!(await b.visible('#reminder-alert')));
    assert.strictEqual((await b.appels('ackReminder')).length, 1, 'confirmé au toucher suivant');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('visage vu : « vu », lecture dans la voix du proche, puis fermeture à la fin des 5 minutes d\'affichage', async () => {
  const b = await ouvrir();
  try {
    const a = envoi({ text: 'Bisous de Lyon', voice: 'https://appassets.androidplatform.net/photos/a_voix.mp3', announce: 'https://appassets.androidplatform.net/photos/a_annonce.mp3' });
    const c = envoi({ text: 'Et une autre' });
    await b.android('onPosts', lot(recentsDabord([a, c])));
    await b.avancer(500);
    assert.deepStrictEqual(await b.appels('markSeen'), [], 'pas « vu » avant que Mamie regarde');
    await b.page.evaluate(() => window.__visage());
    await b.avancer(1000);
    assert.deepStrictEqual((await b.appels('markSeen')).map((x) => x.args[0]), [a.id]);
    assert.ok((await b.appels('seen')).length >= 1, 'présence notée pour la famille');
    const sons = (await b.appels('audio')).map((x) => x.args[0]);
    assert.deepStrictEqual(sons, [a.announce, a.voice], 'annonce « Julie vous écrit » puis le message');
    assert.deepStrictEqual(await b.appels('speak'), [], 'pas la voix de secours');
    assert.strictEqual(await b.page.evaluate(() => window.__surveillances.size), 0, 'visage vu : caméra éteinte tout de suite');
    await b.avancer(292000);
    assert.match(await b.texte('#overlay-text'), /Bisous de Lyon/, 'encore affiché avant 5 min');
    await b.avancer(8000);
    assert.match(await b.texte('#overlay-text'), /Et une autre/, 'fermé tout seul, au suivant');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('photo toute neuve : la lecture attend la voix du serveur au lieu de la voix de secours', async () => {
  const b = await ouvrir();
  try {
    const maintenant = await b.page.evaluate(() => Date.now());
    const p = envoi({ text: 'Regarde le chat', createdAt: maintenant - 5000 });
    await b.android('onPosts', lot([p]));
    await b.avancer(300);
    await b.page.evaluate(() => window.__visage());
    await b.avancer(3000);
    assert.deepStrictEqual(await b.appels('audio'), [], 'rien lu tant que la voix n\'est pas là');
    await b.android('onPosts', lot([{ ...p, voice: 'https://appassets.androidplatform.net/photos/p_voix.mp3' }]));
    await b.avancer(1000);
    assert.deepStrictEqual((await b.appels('audio')).map((x) => x.args[0]), ['https://appassets.androidplatform.net/photos/p_voix.mp3']);
    assert.deepStrictEqual(await b.appels('speak'), []);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('la nuit, un envoi attend : ni caméra, ni lecture, ni « vu » ; un toucher le montre', async () => {
  const b = await ouvrir('2026-10-26T23:30:00');
  try {
    // Sans réglages de la famille, la veille par défaut attend 10 s (les heures de la famille arrivent
    // en général avant : pas d'écran noir pour rien au démarrage).
    await b.avancer(1500);
    assert.deepStrictEqual(await b.appels('setSleep'), [], 'pas de veille avant les réglages de la famille');
    await b.avancer(10000);
    assert.deepStrictEqual((await b.appels('setSleep')).map((x) => x.args[0]), [true], 'écran en veille');
    await b.android('onPosts', lot([envoi({ text: 'Bonne nuit' })]));
    await b.avancer(1500);
    assert.strictEqual(await b.page.evaluate(() => window.__surveillances.size), 0, 'caméra éteinte la nuit');
    await b.page.evaluate(() => window.__visage());
    await b.avancer(1000);
    assert.deepStrictEqual(await b.appels('markSeen'), []);
    assert.deepStrictEqual(await b.appels('audio'), []);
    // Mamie touche l'écran : il se rallume et l'envoi s'affiche.
    await b.page.evaluate(() => {
      const voile = [...document.body.children].find((e) => e.style.zIndex === '1000');
      voile.dispatchEvent(new Event('touchstart', { bubbles: true, cancelable: true }));
    });
    await b.avancer(2500);
    assert.ok(await b.visible('#overlay'), 'affiché après le toucher');
    assert.match(await b.texte('#overlay-text'), /Bonne nuit/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// Tanguy, 11/12 : « C'est fait » dès l'annonce « Dans 15 minutes » vaut fait ; il ne sonne plus à l'heure (avant :
// « J'ai compris », puis il revenait à l'heure).
test('rappel : « C\'est fait » dès l\'annonce 15 minutes avant prévient la famille, il ne revient pas à l\'heure', async () => {
  const b = await ouvrir('2026-10-26T10:10:00');
  try {
    await b.android('onPosts', lot([]));
    await b.android('onReminders', { reminders: [{ id: 'r1', title: 'Cachet du matin', kind: 'medicament', time: '10:30', repeat: 'daily', date: '', days: [], lastAck: '', avanceMin: 15, finLe: '', enPauseJusquau: '', voice: '' }] });
    await b.avancer(1000);
    assert.ok(!(await b.visible('#reminder-alert')), 'rien à 10h10');
    await b.avancer(5 * 60000);
    assert.ok(await b.visible('#reminder-alert'), 'annonce à 10h15');
    assert.match(await b.texte('#reminder-when'), /Dans 15 minutes/);
    assert.match(await b.texte('#reminder-done'), /C'est fait/);
    await b.toucher('#reminder-done');
    await b.avancer(1000);
    assert.ok(!(await b.visible('#reminder-alert')));
    const acks = await b.appels('ackReminder');
    assert.strictEqual(acks.length, 1, 'fait dès l\'annonce');
    assert.strictEqual(acks[0].args[0], 'r1');
    assert.match(acks[0].args[1], /^2026-10-26 10:1\d$/);
    await b.avancer(45 * 60000);
    assert.ok(!(await b.visible('#reminder-alert')), 'ni à l\'heure, ni 15 minutes après');
    assert.strictEqual((await b.appels('ackReminder')).length, 1);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('rappel : annonce 15 minutes avant laissée sans toucher, puis « C\'est l\'heure », « C\'est fait » prévient la famille', async () => {
  const b = await ouvrir('2026-10-26T10:14:30');
  try {
    await b.android('onPosts', lot([]));
    await b.android('onReminders', { reminders: [{ id: 'r1', title: 'Cachet du matin', kind: 'medicament', time: '10:30', repeat: 'daily', date: '', days: [], lastAck: '', avanceMin: 15, finLe: '', enPauseJusquau: '', voice: '' }] });
    await b.avancer(60000);
    assert.ok(await b.visible('#reminder-alert'), 'annonce à 10h15');
    await b.avancer(14 * 60000);
    assert.deepStrictEqual(await b.appels('ackReminder'), [], 'l\'annonce seule n\'est pas « fait »');
    await b.avancer(2 * 60000);
    assert.ok(await b.visible('#reminder-alert'), 'à l\'heure');
    assert.match(await b.texte('#reminder-when'), /C'est l'heure/);
    await b.toucher('#reminder-done');
    await b.avancer(1000);
    const acks = await b.appels('ackReminder');
    assert.strictEqual(acks.length, 1);
    assert.match(acks[0].args[1], /^2026-10-26 10:3\d$/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('rappel pendant un appel : il attend la fin de l\'appel', async () => {
  const b = await ouvrir('2026-10-26T10:29:30');
  try {
    await b.android('onPosts', lot([]));
    await b.page.evaluate(() => { document.getElementById('call-ring').hidden = false; });
    await b.android('onReminders', { reminders: [{ id: 'r2', title: 'Kiné', kind: 'rdv', time: '10:30', repeat: 'daily', date: '', days: [], lastAck: '', avanceMin: 0, finLe: '', enPauseJusquau: '', voice: '' }] });
    await b.avancer(2 * 60000);
    assert.ok(!(await b.visible('#reminder-alert')), 'pas par-dessus l\'appel');
    await b.page.evaluate(() => { document.getElementById('call-ring').hidden = true; });
    await b.avancer(65000);
    assert.ok(await b.visible('#reminder-alert'), 'affiché après l\'appel');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('appel entrant pendant une photo : elle revient après l\'appel, sans être comptée comme vue', async () => {
  const b = await ouvrir();
  try {
    await b.android('onPosts', lot([envoi({ text: 'Au parc' })]));
    await b.avancer(500);
    await b.page.evaluate(() => { window.Papote.closeOverlayForCall(); document.getElementById('call-ring').hidden = false; });
    await b.avancer(3000);
    assert.ok(!(await b.visible('#overlay')));
    await b.page.evaluate(() => { document.getElementById('call-ring').hidden = true; });
    await b.avancer(3000);
    assert.ok(await b.visible('#overlay'));
    assert.match(await b.texte('#overlay-text'), /Au parc/);
    assert.deepStrictEqual(await b.appels('markSeen'), []);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('abonnement en pause : écran « Papote est en pause », aucun envoi affiché', async () => {
  const b = await ouvrir();
  try {
    await b.android('onPosts', lot([envoi()], { subscription: 'suspendu' }));
    await b.avancer(1000);
    assert.ok(await b.visible('.pause-screen'));
    assert.ok(!(await b.visible('#overlay')));
    await b.android('onPosts', lot([envoi({ id: 'apres' })], { subscription: 'actif' }));
    await b.avancer(1000);
    assert.ok(!(await b.visible('.pause-screen')));
    assert.ok(await b.visible('#overlay'));
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('tablette verrouillée : le SOS de l\'écran verrouillé lance le décompte, « Annuler » rend l\'écran verrouillé', async () => {
  const b = await ouvrir();
  try {
    await b.android('onPosts', lot([envoi({ seen: true })], { perdue: true }));
    await b.avancer(1000);
    assert.ok(await b.visible('.perdue-sos'), 'bouton SOS sur l\'écran verrouillé');
    await b.toucher('.perdue-sos');
    await b.avancer(500);
    assert.ok(await b.visible('.sos-countdown'), 'décompte du SOS');
    assert.ok(!(await b.visible('.perdue-screen')), 'écran verrouillé écarté pendant le SOS');
    assert.strictEqual(await b.page.evaluate(() => window.papoteSosEnCours), true);
    await b.toucher('.sos-cancel');
    await b.avancer(3500); // « C'est annulé » 3 s (19/11)
    assert.ok(await b.visible('.perdue-screen'), 'écran verrouillé revenu');
    assert.notStrictEqual(await b.page.evaluate(() => window.papoteSosEnCours), true);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('tablette verrouillée à distance (perdue) : écran « verrouillée », aucun toucher ne passe, pas d\'appel ; déverrouillage', async () => {
  const b = await ouvrir();
  try {
    await b.android('onPosts', lot([envoi()], { perdue: true }));
    await b.avancer(1000);
    assert.ok(await b.visible('.perdue-screen'));
    assert.match(await b.texte('.perdue-screen'), /Cette tablette est verrouillée[\s\S]*contact@mapapote.fr/);
    assert.ok(!(await b.visible('#overlay')), 'aucun envoi affiché');
    assert.strictEqual(await b.page.evaluate(() => window.papotePaused), true, 'les appels ne sonnent pas');
    // Le toucher atterrit sur l'écran de verrouillage, jamais sur ce qu'il y a dessous.
    const dessous = await b.page.evaluate(() => document.elementFromPoint(640, 400).closest('.perdue-screen') !== null);
    assert.ok(dessous, 'tout l\'écran est couvert');
    // Un vrai doigt sur le bouton SOS (sous l'écran de verrouillage) : rien ne part.
    const sos = await b.page.locator('#sos-btn').boundingBox();
    await b.page.mouse.click(sos.x + sos.width / 2, sos.y + sos.height / 2);
    await b.avancer(6000);
    assert.ok(!(await b.visible('.call-out')), 'le SOS ne part pas');
    // Déverrouillage : tout revient.
    await b.android('onPosts', lot([envoi({ id: 'apres' })], { perdue: false }));
    await b.avancer(1000);
    assert.ok(!(await b.visible('.perdue-screen')));
    assert.strictEqual(await b.page.evaluate(() => window.papotePaused), false);
    assert.ok(await b.visible('#overlay'));
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('SOS : décompte de 5 s, deux essais, puis « La famille est prévenue »', async () => {
  const b = await ouvrir();
  try {
    await b.page.evaluate(() => {
      window.__sos = [];
      window.papoteCallFamily = (o) => { window.__sos.push(o); return { hangup() {} }; };
    });
    await b.android('onPosts', lot([]));
    assert.ok(await b.visible('#sos-btn'), 'bouton SOS (option activée)');
    await b.toucher('#sos-btn');
    assert.match(await b.texte('.call-out'), /L’appel part dans 5 secondes/);
    await b.avancer(5200);
    assert.deepStrictEqual(await b.page.evaluate(() => window.__sos.map((o) => o.sos)), [1]);
    await b.page.evaluate(() => window.__sos[0].onState('missed'));
    assert.deepStrictEqual(await b.page.evaluate(() => window.__sos.map((o) => o.sos)), [1, 2], 'deuxième essai');
    await b.page.evaluate(() => window.__sos[1].onState('missed'));
    assert.match(await b.texte('.call-out'), /La famille est prévenue/);
    // Audit promesses (05/11) : rien ne garantit un rappel, on ne le promet pas à Mamie.
    assert.doesNotMatch(await b.texte('.call-out'), /va vous rappeler/);
    // Tanguy, 27/11 : personne n'a répondu, l'écran dit quoi faire. Ap16 (18/12) : il reste jusqu'à « Fermer »
    // (sans carte SIM, comme ici : pas de bouton du 15, la phrase reste).
    assert.match(await b.texte('.call-out'), /Si c’est grave, appelez le 15 avec un téléphone\./);
    await b.avancer(21000);
    assert.ok(await b.visible('.call-out'), 'encore à l\'écran après 21 s');
    await b.toucher('.urgence-fermer');
    assert.ok(!(await b.visible('.call-out')), 'retour à l\'accueil');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('SOS, « La famille est prévenue » avec deux visages : côte à côte sur toute la hauteur (pas de quart vide)', async () => {
  const b = await ouvrir();
  try {
    const PIX = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    await b.page.evaluate(() => {
      window.__sos = [];
      window.papoteCallFamily = (o) => { window.__sos.push(o); return { hangup() {} }; };
    });
    await b.android('onPosts', lot([]));
    await b.android('onFamily', { faces: { julie: PIX, paul: PIX }, birthdays: [], people: [{ uid: 'julie', name: 'Julie' }, { uid: 'paul', name: 'Paul' }] });
    await b.toucher('#sos-btn');
    await b.avancer(5200);
    await b.page.evaluate(() => window.__sos[0].onState('missed'));
    await b.page.evaluate(() => window.__sos[1].onState('missed'));
    assert.match(await b.texte('.call-out'), /La famille est prévenue/);
    const boites = await b.page.evaluate(() => [...document.querySelectorAll('.call-out .sos-face')].map((e) => e.getBoundingClientRect().height));
    const cadre = await b.page.evaluate(() => document.querySelector('.call-out .call-face.faces').clientHeight); // sans le cadre indigo
    assert.strictEqual(boites.length, 2);
    assert.ok(boites.every((h) => Math.abs(h - cadre) < 2), `deux visages pleine hauteur : ${boites.join(', ')} / ${cadre}`);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// Tanguy (12/11) : plus d'ancien parcours. À l'installation, la tablette ne montre ni QR code ni code à
// taper : elle se relie seule à la famille de la commande. Le seul QR est celui de la famille, sur l'accueil.
test('installation : jamais de QR code ni de code à taper, « On prépare votre tablette… » à la place', async () => {
  const b = await ouvrir();
  try {
    for (const s of [{ step: 'pair', code: 'ABCDEFGH' }, { step: 'pair', code: 'ABCDEFGH', joined: true, claimedName: 'Julie', etape: 'son' },
      { step: 'confirm', code: 'ABCDEFGH', claimedName: 'Julie' }, { step: 'prepare', restart: true }]) {
      await b.page.evaluate((st) => window.PapoteBienvenue.show(st), s);
      await b.avancer(300);
      const texte = await b.texte('.welcome');
      assert.ok(!(await b.page.locator('.welcome img.welcome-qr, .welcome .pair-card').count()), `${s.step} : pas de QR code`);
      assert.ok(!/ABCD|scannez|Recommencer|C'est bien vous/i.test(texte), `${s.step} : ni code, ni scan, ni ancien parcours : ${texte}`);
      assert.match(texte, /On prépare votre tablette/);
      await b.page.evaluate(() => window.PapoteBienvenue.hide());
    }
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// Seul Papote relie une tablette (décision de Tanguy, 12/11) : en attendant sa famille, la tablette ne demande
// ni de scanner ni de taper un code, et ne lit rien à voix haute.
test('attente de la famille : « On prépare votre tablette… », rien à scanner, aucun code, aucune voix', async () => {
  const b = await ouvrir();
  try {
    for (const statut of [
      { step: 'pair', code: 'ABCDEFGH' }, // code de jumelage écrit sur le serveur (interne)
      { step: 'pair', code: 'ABCDEFGH', claimedName: 'Julie', restart: true }, // ancien état : même écran
      { step: 'prepare', etape: 'son' }, // famille rejointe, réglages pas finis
    ]) {
      await b.vider();
      await b.android('onStatus', { state: 'welcome', ...statut });
      await b.avancer(500);
      assert.ok(await b.visible('.welcome'), `${statut.step} : écran d'attente`);
      const t = await b.texte('.welcome');
      assert.match(t, /On prépare votre tablette…/);
      assert.match(t, /La tablette retrouve sa famille/);
      assert.doesNotMatch(t, /scann|QR|code|app\.mapapote|téléphone|Recommencer|ABCD/i, `${statut.step} : rien à faire pour la famille`);
      assert.strictEqual(await b.page.locator('.welcome img:not(.welcome-logo)').count(), 0, 'aucun QR code');
      const voix = (await b.appels()).filter((a) => ['audio', 'speak', 'speakGuide'].includes(a.nom));
      assert.deepStrictEqual(voix, [], 'rien de lu à voix haute');
      assert.ok(!(await b.visible('.welcome .welcome-listen')), 'pas de haut-parleur « Réécouter »');
      await b.page.evaluate(() => window.PapoteBienvenue.hide());
    }
    // Pas encore d'internet pour écrire le code : le même écran que la recherche du réseau (09/12), sans bouton.
    await b.etat({ reseau: { wifi: '', internet: false, mobile: false, sim: true, signal: 1 } });
    await b.android('onStatus', { state: 'welcome', step: 'pair', sansInternet: true });
    await b.avancer(500);
    const t = await b.texte('.welcome');
    assert.match(t, /Je cherche le réseau…/);
    assert.doesNotMatch(t, /scann|code|Impossible|Retour|Étape/i);
    assert.strictEqual(await b.page.locator('.welcome button').count(), 0, 'rien à toucher');
    // Le réseau arrive : Android est réveillé, et l'attente de la famille reprend toute seule.
    await b.etat({ reseau: { wifi: '', internet: true, mobile: true, sim: true, via: 'mobile', signal: 3 } });
    await b.avancer(3500);
    assert.strictEqual((await b.appels('wifiDone')).length, 1, 'Android réveillé');
    assert.match(await b.texte('.welcome'), /On prépare votre tablette…/);
    assert.deepStrictEqual(await b.appels('welcomeBack'), [], 'plus de « Retour »');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('accueil sans photo : à droite le QR code de la famille (app.mapapote.fr/?code=…) pour qu\'un proche la rejoigne', async () => {
  const b = await ouvrir();
  try {
    await b.page.evaluate(() => {
      const qr = window.PapoteAndroid.qrCode;
      window.PapoteAndroid.qrCode = (url) => { window.__qr = url; return qr(url); };
    });
    await b.android('onPosts', lot([]));
    await b.avancer(500);
    assert.ok(await b.visible('#frame-empty .invite-qr'), 'QR code affiché');
    assert.strictEqual(await b.page.evaluate(() => window.__qr), 'https://app.mapapote.fr/?code=ABCD2345', 'lien d\'invitation de la famille');
    assert.match(await b.texte('#frame-empty'), /rejoindre la famille/);
    // Le panneau de droite de l'accueil.
    const droite = await b.page.evaluate(() => {
      const r = document.querySelector('#frame-empty .invite-qr').getBoundingClientRect();
      return r.left + r.width / 2 > window.innerWidth / 2;
    });
    assert.ok(droite, 'à droite de l\'écran');
    // Une photo arrive : le QR code laisse sa place.
    await b.android('onPosts', lot([envoi({ seen: true })]));
    await b.avancer(2000);
    assert.ok(!(await b.visible('#frame-empty')), 'plus de QR code avec une photo');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('SOS : pas de bouton tant qu\'aucun proche n\'est dans la famille, il apparaît dès qu\'un proche arrive', async () => {
  const b = await ouvrir();
  try {
    await b.android('onPosts', lot([]));
    // La famille n'a encore personne (seule la tablette, et une demande en attente, que Sync.java ne donne pas).
    await b.android('onFamily', { faces: {}, birthdays: [], people: [] });
    await b.avancer(500);
    assert.ok(!(await b.visible('#sos-btn')), 'pas de SOS sans proche');
    // Même pendant une pause de l'abonnement.
    await b.android('onPosts', lot([], { subscription: 'suspendu' }));
    await b.avancer(500);
    assert.ok(!(await b.visible('.pause-sos')), 'pas de SOS sur l\'écran de pause sans proche');
    await b.android('onPosts', lot([]));
    await b.avancer(500);
    // Julie entre dans l'appli.
    await b.android('onFamily', { faces: {}, birthdays: [], people: [{ uid: 'julie', name: 'Julie' }] });
    await b.avancer(500);
    assert.ok(await b.visible('#sos-btn'), 'SOS dès le premier proche');
    // Sans l'option de la famille, toujours pas de bouton, même avec des proches.
    await b.android('onPosts', lot([], { options: { lecture: true, sos: false } }));
    assert.ok(!(await b.visible('#sos-btn')));
    // Le dernier proche quitte la famille : le bouton repart.
    await b.android('onPosts', lot([]));
    assert.ok(await b.visible('#sos-btn'));
    await b.android('onFamily', { faces: {}, birthdays: [], people: [] });
    assert.ok(!(await b.visible('#sos-btn')), 'plus de proche : plus de SOS');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// Audit mise en route M0 (12/11) : la 4G arrive souvent 30 s à 2 min après l'allumage. Premier allumage chez le
// client (Tanguy, 09/12) : rien à toucher, le réseau mobile d'abord, la fenêtre pour seul conseil.
test('premier allumage sans réseau : « Je cherche le réseau… », à 90 s le niveau du réseau et la fenêtre, puis la suite toute seule', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { reseau: { wifi: '', internet: false, mobile: false, sim: true, signal: 0 } });
  try {
    await b.android('onStatus', { state: 'welcome', step: 'wifi' });
    await b.avancer(500);
    assert.match(await b.texte('.welcome-title'), /^Je cherche le réseau…$/);
    assert.ok(await b.visible('.welcome .welcome-spin'), 'on voit qu\'elle cherche');
    assert.strictEqual(await b.page.locator('.welcome button').count(), 0, 'rien à toucher pendant la recherche');
    assert.doesNotMatch(await b.texte('.welcome'), /Étape|Retour|Wi-Fi|Commencer/);
    await b.avancer(92000);
    assert.match(await b.texte('.welcome-title'), /^Je cherche encore le réseau…$/);
    assert.match(await b.texte('.welcome-notice'), /^Réseau mobile : aucun$/);
    assert.match(await b.texte('.welcome'), /Posez la tablette près d’une fenêtre\. Elle continue de chercher toute seule\./);
    assert.match(await b.texte('.welcome'), /Si rien ne change, écrivez-nous depuis l’appli Papote, rubrique Aide\./);
    assert.doesNotMatch(await b.texte('.welcome'), /Papote est prévenu|Étape|Retour/);
    assert.ok(await b.visible('.welcome .welcome-spin'), 'elle cherche toujours');
    assert.ok(await b.page.getByText('Vous avez une box ? Utiliser le Wi-Fi').isVisible(), 'le Wi-Fi, en simple lien');
    assert.deepStrictEqual(await b.appels('wifiDone'), [], 'toujours pas d\'internet : on attend');
    // Près de la fenêtre : le niveau affiché suit, sans rien toucher.
    await b.etat({ reseau: { wifi: '', internet: false, mobile: false, sim: true, signal: 1 } });
    await b.avancer(3500);
    assert.match(await b.texte('.welcome-notice'), /^Réseau mobile : faible$/);
    await b.etat({ reseau: { wifi: '', internet: true, mobile: true, sim: true, via: 'mobile', signal: 2 } });
    await b.avancer(3500);
    assert.strictEqual((await b.appels('wifiDone')).length, 1, 'la 4G est là : suite sans rien toucher');
    assert.ok((await b.appels('logError')).some((a) => /pas d.internet après 90 s/.test(a.args[0])), 'noté dans le journal pour Papote');
    await sansErreur(b, [/^Démarrage : pas d’internet après 90 s de recherche/]);
  } finally { await b.fermer(); }
});

test('premier allumage, des heures sans réseau : la tablette cherche toujours, l\'écran ne bouge pas, et passe dès que le réseau vient', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { reseau: { wifi: '', internet: false, mobile: false, sim: true, signal: 0 } });
  try {
    await b.android('onStatus', { state: 'welcome', step: 'wifi' });
    await b.avancer(3 * 3600000);
    assert.match(await b.texte('.welcome-title'), /^Je cherche encore le réseau…$/);
    assert.strictEqual((await b.appels('logError')).length, 1, 'noté une seule fois');
    await b.etat({ reseau: { wifi: '', internet: true, mobile: true, sim: true, via: 'mobile', signal: 2 } });
    await b.avancer(3500);
    assert.strictEqual((await b.appels('wifiDone')).length, 1);
    await sansErreur(b, [/^Démarrage : pas d’internet après 90 s de recherche/]);
  } finally { await b.fermer(); }
});

test('premier allumage, réseau mobile bon mais internet n\'arrive pas : on ne parle pas de fenêtre, on dit d\'écrire', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { reseau: { wifi: '', internet: false, mobile: false, sim: true, signal: 4 } });
  try {
    await b.android('onStatus', { state: 'welcome', step: 'wifi' });
    await b.avancer(92000);
    assert.match(await b.texte('.welcome-notice'), /^Réseau mobile : bon$/);
    assert.match(await b.texte('.welcome'), /Le réseau est bon mais internet n’arrive pas\. Écrivez-nous depuis l’appli Papote, rubrique Aide\./);
    assert.doesNotMatch(await b.texte('.welcome'), /fenêtre/);
    await sansErreur(b, [/^Démarrage : pas d’internet après 90 s de recherche/]);
  } finally { await b.fermer(); }
});

test('SOS : « Annuler » arrête tout, et sans l\'option il n\'y a pas de bouton', async () => {
  const b = await ouvrir();
  try {
    await b.page.evaluate(() => { window.__sos = []; window.papoteCallFamily = (o) => { window.__sos.push(o); return { hangup() {} }; }; });
    await b.android('onPosts', lot([]));
    await b.toucher('#sos-btn');
    await b.avancer(2000);
    await b.toucher('.sos-cancel');
    await b.avancer(6000);
    assert.deepStrictEqual(await b.page.evaluate(() => window.__sos.length), 0);
    await b.android('onPosts', lot([], { options: { lecture: true, sos: false } }));
    assert.ok(!(await b.visible('#sos-btn')));
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('radio retirée (07/12) : aucun bouton Radio, même si la famille l\'avait réglée ; « Appeler » garde sa taille', async () => {
  const b = await ouvrir();
  try {
    const radio = { lecture: true, sos: false, radio: { nom: 'France Bleu', url: 'https://radio.exemple/flux.mp3' } };
    await b.android('onPosts', lot([], { options: radio }));
    await b.avancer(31000);
    assert.ok(!(await b.visible('.radio-btn')), 'rien de visible à côté d\'« Appeler »');
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.home-actions.avec-radio').length), 0);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('anniversaire : en grand une fois, puis le bandeau de l\'accueil', async () => {
  const b = await ouvrir();
  try {
    await b.android('onPosts', lot([]));
    await b.android('onFamily', { faces: {}, people: [], birthdays: [{ id: 'b1', name: 'Léa', day: 26, month: 10, year: 2016 }] });
    await b.avancer(500);
    assert.ok(await b.visible('#bday-alert'));
    assert.match(await b.texte('#bday-text'), /anniversaire de Léa/);
    assert.match(await b.texte('#bday-age'), /10 ans/);
    await b.avancer(1000); // « OK » touché tout de suite ne compte pas (doigt déjà parti, 3e passe journée de Mamie)
    await b.toucher('#bday-ok');
    await b.avancer(31000);
    assert.ok(!(await b.visible('#bday-alert')), 'pas deux fois');
    assert.ok(await b.visible('#bday-banner'));
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// La carte d'anniversaire se dit à voix haute (Tanguy, 11/12 : « j'ai pas eu l'impression qu'elle a fait du bruit ») :
// la voix Google préparée pour CETTE phrase, sinon la voix d'Android ; une fois toute seule, encore si on la rouvre.
test('anniversaire : la carte se dit à voix haute (voix Google si c\'est la même phrase, sinon Android), une seule fois', async () => {
  for (const [texte, google] of [["Aujourd'hui, c'est l'anniversaire de Léa !", true], ["Aujourd'hui, c'est l'anniversaire de Lucie !", false]]) {
    const b = await ouvrir();
    try {
      await b.android('onPosts', lot([]));
      await b.android('onFamily', { faces: {}, people: [], birthdays: [{ id: 'b1', name: 'Léa', day: 26, month: 10, year: 2016, voix: 'file:///anniv.mp3', voixTexte: texte }] });
      await b.avancer(500);
      assert.ok(await b.visible('#bday-alert'));
      const joue = async () => (await b.appels('audio')).filter((a) => a.args[0] === 'file:///anniv.mp3').length;
      const android = async () => (await b.appels('speak')).filter((a) => /anniversaire de Léa/.test(a.args[0])).length;
      assert.strictEqual(await joue(), google ? 1 : 0, texte);
      assert.strictEqual(await android(), google ? 0 : 1, texte);
      await b.avancer(1000);
      await b.toucher('#bday-ok');
      await b.avancer(31000);
      assert.ok(!(await b.visible('#bday-alert')));
      assert.strictEqual(await joue() + await android(), 1, 'pas relue toute seule');
      await b.toucher('#bday-banner');
      await b.avancer(300);
      assert.ok(await b.visible('#bday-alert'), 'rouverte depuis le bandeau');
      assert.strictEqual(await joue() + await android(), 2, 'rouverte : dite encore');
      await sansErreur(b);
    } finally { await b.fermer(); }
  }
});

// Passe « dates et heures » (09/12) : un 29 février se fête le 28 février les années sans 29 (avant : jamais montré).
test('anniversaire du 29 février : le 28 février les années sans 29, le 29 les années bissextiles', async () => {
  const lea = { faces: {}, people: [], birthdays: [{ id: 'b29', name: 'Léa', day: 29, month: 2, year: 1940 }] };
  for (const [jour, attendu] of [['2027-02-28T10:00:00', true], ['2027-03-01T10:00:00', false], ['2028-02-28T10:00:00', false], ['2028-02-29T10:00:00', true]]) {
    const b = await ouvrir(jour);
    try {
      await b.android('onPosts', lot([]));
      await b.android('onFamily', lea);
      await b.avancer(500);
      assert.strictEqual(await b.visible('#bday-alert'), attendu, `${jour} : anniversaire ${attendu ? 'montré' : 'pas montré'}`);
      await sansErreur(b);
    } finally { await b.fermer(); }
  }
});

// Nuit du passage à l'heure d'été (28/03/2027, 2 h → 3 h) : un rappel de 2 h 30, heure qui n'existe pas, sonne à 3 h.
test('rappel posé dans l\'heure qui saute (heure d\'été) : il vient à 3 h', async () => {
  const b = await ouvrir('2027-03-28T01:55:00');
  try {
    await b.android('onPosts', lot([]));
    await b.android('onReminders', { reminders: [{ id: 'r230', title: 'Cachet de la nuit', kind: 'medicament', time: '02:30', repeat: 'daily', date: '', days: [], lastAck: '', avanceMin: 0, finLe: '', enPauseJusquau: '', voice: '' }] });
    for (let i = 0; i < 12 && !(await b.visible('#reminder-alert')); i++) await b.avancer(60000);
    assert.ok(await b.visible('#reminder-alert'), 'rappel affiché après le saut d\'heure');
    assert.strictEqual(await b.page.evaluate(() => new Date().getHours()), 3, 'il est 3 h passées');
    assert.match(await b.texte('#reminder-when'), /C'est l'heure/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// Nuit du passage à l'heure d'hiver (31/10/2027, 3 h → 2 h) : 2 h 30 arrive deux fois ; le rappel fait ne revient pas.
test('rappel de 2 h 30 la nuit de l\'heure d\'hiver : fait la première fois, il ne revient pas quand 2 h 30 repasse', async () => {
  const b = await ouvrir('2027-10-31T01:25:00'); // 2 h 25, heure d'été
  try {
    await b.android('onPosts', lot([]));
    await b.android('onReminders', { reminders: [{ id: 'r230', title: 'Cachet de la nuit', kind: 'medicament', time: '02:30', repeat: 'daily', date: '', days: [], lastAck: '', avanceMin: 0, finLe: '', enPauseJusquau: '', voice: '' }] });
    for (let i = 0; i < 8 && !(await b.visible('#reminder-alert')); i++) await b.avancer(60000);
    assert.ok(await b.visible('#reminder-alert'), 'rappel affiché à 2 h 30 (heure d\'été)');
    await b.avancer(1000);
    await b.toucher('#reminder-done');
    await b.avancer(1000);
    assert.strictEqual((await b.appels('ackReminder')).length, 1);
    for (let i = 0; i < 70; i++) { await b.avancer(60000); assert.ok(!(await b.visible('#reminder-alert')), `pas revenu (${i + 1} min plus tard)`); }
    assert.strictEqual(await b.page.evaluate(() => new Date().getHours()), 2, 'on est bien dans le 2e passage de 2 h');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('plus d\'internet depuis une minute : la carte « Pas d\'internet » remplace la photo', async () => {
  const b = await ouvrir();
  try {
    await b.android('onPosts', lot([]));
    await b.etat({ reseau: { wifi: '', internet: false, mobile: false, sim: false } });
    await b.avancer(100000);
    assert.ok(await b.visible('.net-banner'));
    await b.etat({ reseau: { wifi: 'Box', internet: true, mobile: false, sim: false } });
    await b.avancer(4000);
    assert.ok(!(await b.visible('.net-banner')), 'disparue en quelques secondes au retour du réseau');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// T-003 (13/11) : carte SIM avec code PIN, le kiosque cache la demande d'Android ; rien ne le disait.
test('carte SIM bloquée par un code, sans internet : l\'étiquette le dit simplement', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { reseau: { wifi: '', internet: false, mobile: false, sim: false, simBloquee: 'pin' } });
  try {
    await b.android('onPosts', lot([envoi({ seen: true })]));
    await b.avancer(17000);
    assert.ok(await b.visible('.net-banner'));
    assert.match(await b.texte('.net-banner'), /carte SIM à vérifier/);
    await b.etat({ reseau: { wifi: '', internet: false, mobile: false, sim: false, simBloquee: '' } });
    await b.avancer(4000);
    assert.doesNotMatch(await b.texte('.net-banner'), /carte SIM/, 'carte débloquée : texte habituel');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('démarrage sans internet avec des envois : la carte « Pas d\'internet » vient en moins de 20 s', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { reseau: { wifi: '', internet: false, mobile: false, sim: true } });
  try {
    await b.android('onPosts', lot([envoi({ seen: true })]));
    await b.avancer(17000);
    assert.ok(await b.visible('.net-banner'), 'carte affichée sans attendre une minute');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('redémarrage sans aucun réseau (heure inconnue) : une seule carte calme à gauche, les photos à droite', async () => {
  const b = await ouvrir('2025-04-11T10:00:00', { reseau: { wifi: '', internet: false, mobile: false, sim: true } });
  try {
    await b.android('onPosts', lot([envoi({ seen: true })]));
    await b.avancer(6000);
    assert.ok(await b.visible('.sans-reseau'), 'carte « Pas de réseau »');
    assert.ok(!(await b.visible('.home-time')), 'pas d\'heure');
    assert.ok(await b.visible('#frame-img'), 'la photo reste');
    await b.etat({ reseau: { wifi: 'Box', internet: true, mobile: false, sim: true } });
    await b.avancer(4000);
    assert.ok(!(await b.visible('.sans-reseau')), 'repartie au retour du réseau');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('horloge pas encore à l\'heure (date d\'usine) : jamais « il y a -568 jours »', async () => {
  const b = await ouvrir('2025-04-11T10:00:00');
  try {
    await b.android('onPosts', lot([envoi({ seen: true, createdAt: Date.parse('2026-10-31T09:00:00+01:00') })]));
    await b.avancer(2000);
    const legende = await b.texte('#frame-caption');
    assert.ok(!/-\d/.test(legende), 'pas de durée négative : ' + legende);
    assert.match(legende, /Julie/);
    // Ni heure ni date fausses à l'accueil tant que l'horloge n'est pas à l'heure.
    assert.strictEqual((await b.texte('#clock')).trim(), '');
    assert.match(await b.texte('#date'), /attend le réseau/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('démarrage sans internet : l\'écran du wifi s\'ouvre, puis se ferme seul quand internet revient', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { reseau: { wifi: '', internet: false, mobile: false, sim: false } });
  try {
    await b.avancer(21000);
    assert.ok(await b.visible('.welcome'), 'écran du wifi ouvert');
    await b.etat({ reseau: { wifi: 'Box', internet: true, mobile: false, sim: false } });
    await b.avancer(31000);
    assert.ok(!(await b.visible('.welcome')), 'refermé : la box est revenue');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('tablette débranchée : bandeau « Tablette débranchée » tout de suite, sans minute d\'attente (09/12)', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { secteur: false });
  try {
    await b.android('onPosts', lot([]));
    await b.avancer(6000);
    assert.ok(await b.visible('.power-banner'), 'dès le premier coup d\'œil au chargeur');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// Tanguy (T-003, 12/11) : débranchée depuis plus de 5 min et sans internet, « Pensez à rebrancher la
// tablette » (grande version) recouvrait « Pas d'internet ». Le test d'avant ne regardait qu'une étiquette.
test('débranchée longtemps et sans internet : les deux étiquettes se lisent, sans se chevaucher', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { secteur: false, reseau: { wifi: '', internet: false, mobile: false, sim: true } });
  try {
    await b.android('onPosts', lot([envoi({ seen: true })]));
    for (const attente of [80000, 300000]) {   // petite étiquette, puis la grande après 5 min
      await b.avancer(attente);
      const boites = await b.page.evaluate(() => [...document.querySelectorAll('.power-banner')]
        .filter((e) => !e.hasAttribute('hidden'))
        .map((e) => { const r = e.getBoundingClientRect(); return { net: e.classList.contains('net-banner'), haut: r.top, bas: r.bottom }; }));
      assert.strictEqual(boites.length, 2, 'les deux étiquettes affichées');
      const prise = boites.find((x) => !x.net);
      const net = boites.find((x) => x.net);
      assert.ok(net.haut >= prise.bas, `« Pas d'internet » sous « débranchée » (${net.haut} >= ${prise.bas})`);
    }
    assert.match(await b.texte('.power-banner.longtemps'), /rebrancher/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('diaporama : la photo de l\'accueil l\'ouvre, défilement toutes les 10 s, retour seul à l\'accueil', async () => {
  const b = await ouvrir();
  try {
    const vues = [envoi({ seen: true, text: 'Un' }), envoi({ seen: true, text: 'Deux' }), envoi({ seen: true, text: 'Trois' })];
    await b.android('onPosts', lot(recentsDabord(vues)));
    await b.avancer(500);
    await b.toucher('#home-frame');
    assert.ok(await b.visible('#view-photos'));
    const avant = await b.texte('#photo-text');
    await b.avancer(10500);
    assert.notStrictEqual(await b.texte('#photo-text'), avant, 'photo suivante');
    await b.avancer(5 * 60000);
    assert.ok(await b.visible('#view-home'), 'retour à l\'accueil');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// Relevé de l'essai d'endurance (13/11) : resetIdle() à chaque fin de vidéo, le diaporama avec des vidéos
// ne revenait jamais seul à l'accueil. Une vidéo qui se lit n'est pas coupée (retour à sa fin, 15 min au plus).
const videoEnLecture = (b, enCours) => b.page.evaluate((oui) => {
  const v = document.querySelector('#view-photos video.slide-vid');
  Object.defineProperty(v, 'paused', { configurable: true, get: () => !oui });
  Object.defineProperty(v, 'ended', { configurable: true, get: () => false });
  v.style.display = '';
}, enCours);

test('diaporama avec des vidéos : retour seul à l\'accueil après 5 min sans toucher', async () => {
  const b = await ouvrir();
  try {
    const posts = [
      envoi({ seen: true, type: 'video', image: null, video: `${ORIGIN}/photos/v1.mp4` }),
      envoi({ seen: true, text: 'Photo' }),
      envoi({ seen: true, type: 'video', image: null, video: `${ORIGIN}/photos/v2.mp4` }),
    ];
    await b.android('onPosts', lot(recentsDabord(posts)));
    await b.avancer(500);
    await b.toucher('#home-frame');
    assert.ok(await b.visible('#view-photos'));
    await b.avancer(4 * 60000);
    assert.ok(await b.visible('#view-photos'), 'toujours le diaporama à 4 min');
    await b.avancer(60000 + 16000);
    assert.ok(await b.visible('#view-home'), 'retour à l\'accueil malgré les vidéos');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('diaporama : une vidéo en cours de lecture n\'est pas coupée, retour à l\'accueil à sa fin (15 min au plus)', async () => {
  const b = await ouvrir();
  try {
    await b.android('onPosts', lot([envoi({ seen: true, type: 'video', image: null, video: `${ORIGIN}/photos/v1.mp4` })]));
    await b.avancer(500);
    await b.toucher('#home-frame');
    await b.avancer(4000);
    await videoEnLecture(b, true);
    await b.avancer(5 * 60000 + 20000);
    assert.ok(await b.visible('#view-photos'), 'vidéo en cours : pas coupée à 5 min');
    await videoEnLecture(b, false); // la vidéo se termine
    await b.avancer(16000);
    assert.ok(await b.visible('#view-home'), 'retour à l\'accueil à la fin de la vidéo');
    // Une vidéo qui ne finit jamais (lecture en boucle) : retour quand même au bout de 15 min.
    await b.toucher('#home-frame');
    await b.avancer(4000);
    await videoEnLecture(b, true);
    await b.avancer(14 * 60000);
    assert.ok(await b.visible('#view-photos'), 'toujours la vidéo à 14 min');
    await b.avancer(2 * 60000);
    assert.ok(await b.visible('#view-home'), 'retour au plus tard après 15 min');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('appels indisponibles au démarrage (pas d\'internet) : la page se recharge une fois quand internet revient', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { appelsKo: true, reseau: { wifi: 'Box', internet: false, mobile: false, sim: false } });
  try {
    await b.avancer(5000);
    await b.page.evaluate(() => { window.__marque = 1; });
    await b.etat({ reseau: { wifi: 'Box', internet: true, mobile: false, sim: false } });
    const rechargement = b.page.waitForEvent('load');
    await b.avancer(40000).catch(() => {}); // la page se recharge pendant l'attente
    await rechargement;
    await b.avancer(500);
    assert.strictEqual(await b.page.evaluate(() => window.__marque), undefined, 'page rechargée');
    // Toujours impossible après le rechargement (ici, internet reste bloqué) : pas de rechargements en boucle.
    await b.avancer(2000);
    await b.page.evaluate(() => { window.__marque = 2; });
    await b.etat({ reseau: { wifi: 'Box', internet: true, mobile: false, sim: false } });
    await b.avancer(5 * 60000);
    assert.strictEqual(await b.page.evaluate(() => window.__marque), 2, 'pas de nouveau rechargement avant 30 min');
  } finally { await b.fermer(); }
});

test('rappel fermé puis page rechargée : il ne revient pas (le lastAck n\'est pas encore relu)', async () => {
  const b = await ouvrir('2026-10-26T10:30:00');
  const rappel = { reminders: [{ id: 'r9', title: 'Cachet', kind: 'medicament', time: '10:20', repeat: 'daily', date: '', days: [], lastAck: '', avanceMin: 0, finLe: '', enPauseJusquau: '', voice: '' }] };
  try {
    await b.android('onPosts', lot([]));
    await b.android('onReminders', rappel);
    await b.avancer(31000);
    assert.ok(await b.visible('#reminder-alert'));
    await b.toucher('#reminder-done');
    await b.avancer(1000);
    await b.page.reload();
    await b.avancer(100);
    await b.android('onPosts', lot([]));
    await b.android('onReminders', rappel); // Android renvoie les rappels connus, sans le « fait » pas encore relu
    await b.avancer(31000);
    assert.ok(!(await b.visible('#reminder-alert')), 'pas une deuxième fois');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('carillon d\'un nouvel envoi : pas par-dessus une fenêtre ouverte, normal sur l\'accueil, « Appeler » et le diaporama', async () => {
  const b = await ouvrir('2026-10-26T10:10:00');
  try {
    const fenetre = async () => { await b.avancer(1100); return b.page.evaluate(() => window.__fenetre); };
    await b.android('onPosts', lot([envoi({ seen: true, text: 'Vue' })]));
    assert.strictEqual(await fenetre(), false, 'accueil');
    // Deux nouvelles photos : la première s'affiche, Android est prévenu qu'une fenêtre est ouverte.
    const deux = [envoi({ text: 'Photo 1' }), envoi({ text: 'Photo 2' })];
    await b.android('onPosts', lot(recentsDabord(deux)));
    await b.avancer(500);
    assert.ok(await b.visible('#overlay'));
    assert.strictEqual(await fenetre(), true, 'nouvel envoi affiché');
    await b.toucher('#overlay-close');
    await b.avancer(300);
    assert.strictEqual(await fenetre(), true, 'la photo suivante prend la place');
    await b.toucher('#overlay-close');
    assert.strictEqual(await fenetre(), false, 'retour à l\'accueil');
    // Rappel à l'heure : fenêtre ouverte.
    await b.android('onReminders', { reminders: [{ id: 'r1', title: 'Cachet', kind: 'medicament', time: '10:20', repeat: 'daily', date: '', days: [], lastAck: '', avanceMin: 0, finLe: '', enPauseJusquau: '', voice: '' }] });
    await b.avancer(11 * 60000); // 10 h 21 : le rappel de 10 h 20 est affiché (il se ferme seul au bout de 3 minutes)
    assert.ok(await b.visible('#reminder-alert'));
    assert.strictEqual(await fenetre(), true, 'rappel');
    await b.toucher('#reminder-done');
    assert.strictEqual(await fenetre(), false, 'rappel fermé');
    // « Appeler » (choix de la personne) : lié à l'accueil, le carillon reste normal.
    await b.android('onFamily', { faces: {}, birthdays: [], people: [{ uid: 'julie', name: 'Julie', tel: '0612345678' }] });
    await b.toucher('#view-home .call-btn');
    assert.match(await b.texte('.call-out'), /Qui voulez-vous appeler/);
    assert.strictEqual(await fenetre(), false, '« Appeler »');
    await b.toucher('.call-back');
    // SOS (décompte) : fenêtre ouverte ; « Annuler » : accueil.
    await b.page.evaluate(() => { window.papoteCallFamily = () => ({ hangup() {} }); });
    await b.toucher('#sos-btn');
    assert.strictEqual(await fenetre(), true, 'SOS');
    await b.toucher('.sos-cancel');
    // « C'est annulé » reste 3 s (banc utilisateurs du 19/11), puis l'accueil.
    assert.ok(await b.visible('.sos-annule'), '« C’est annulé » affiché');
    await b.avancer(2500);
    assert.strictEqual(await fenetre(), false, 'SOS annulé');
    await b.toucher('#home-frame');
    assert.ok(await b.visible('#view-photos'));
    assert.strictEqual(await fenetre(), false, 'diaporama');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

const affichee = (b) => b.page.evaluate(() => document.querySelector('#overlay-img').getAttribute('data-url') || document.querySelector('#overlay-img').getAttribute('src'));

test('envoi de 3 photos : elles passent l\'une après l\'autre en grand, toutes les 10 s, en boucle', async () => {
  const b = await ouvrir();
  try {
    const e = envoi({ text: 'Trois photos' });
    e.images = [`${e.image}?2`, `${e.image}?3`];
    await b.android('onPosts', lot([e]));
    await b.avancer(500);
    const vues = [await affichee(b)];
    assert.strictEqual(await b.texte('#overlay-close'), 'Suivante', 'des photos restent à voir');
    await b.avancer(6000);
    assert.strictEqual(await affichee(b), e.image, 'pas avant 10 s (6 s, c\'était trop vite)');
    await b.avancer(4000); vues.push(await affichee(b));
    await b.avancer(10000); vues.push(await affichee(b));
    assert.strictEqual(await b.texte('#overlay-close'), 'OK', 'toutes vues : OK');
    // Retour à la 1re : jusqu'à 1 s de marge (la CI du 17/11 l'a relevée quelques ms avant la bascule).
    await b.avancer(10000);
    for (let i = 0; i < 4 && (await affichee(b)) !== e.image; i++) await b.avancer(250);
    vues.push(await affichee(b));
    assert.deepStrictEqual(vues, [e.image, e.images[0], e.images[1], e.image], 'les 3 photos, en boucle');
    await b.toucher('#overlay-close');
    await b.avancer(6500);
    assert.ok(!(await b.visible('#overlay')), 'OK ferme');
    // Diaporama : chaque photo garde la légende du proche (pas « Photo 1 sur 3 »).
    await b.toucher('#home-frame');
    for (let i = 0; i < 3; i++) {
      assert.strictEqual(await b.texte('#photo-text'), 'Trois photos');
      await b.toucher('#photo-next');
    }
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// Tanguy (11/11) : OK touché sur la 1re photo fermait tout, les 2 autres jamais vues.
test('envoi de 3 photos : « Suivante » montre la suivante, double toucher compris ; OK ne ferme qu\'une fois toutes vues', async () => {
  const b = await ouvrir();
  try {
    const e = envoi({ text: 'Trois photos' });
    e.images = [`${e.image}?2`, `${e.image}?3`];
    await b.android('onPosts', lot([e]));
    await b.avancer(800);
    // Double toucher : une seule photo passée, pas deux.
    await b.page.evaluate(() => { const o = document.querySelector('#overlay-close'); o.click(); o.click(); });
    await b.avancer(300);
    assert.strictEqual(await affichee(b), e.images[0], '2e photo, pas la 3e');
    assert.ok(await b.visible('#overlay'), 'pas fermé');
    // Le défilement repart de zéro après « Suivante » : 9 s plus tard, toujours la 2e.
    await b.avancer(9000);
    assert.strictEqual(await affichee(b), e.images[0]);
    await b.toucher('#overlay-close');
    await b.avancer(300);
    assert.strictEqual(await affichee(b), e.images[1], '3e photo');
    assert.strictEqual(await b.texte('#overlay-close'), 'OK');
    assert.ok(await b.visible('#overlay'), 'toujours ouvert sur la dernière');
    assert.deepStrictEqual((await b.appels('markSeen')).map((a) => a.args[0]).filter((id) => id === e.id), [e.id], 'un toucher sur « Suivante » compte vu (Tanguy, 24/11)');
    // Double toucher sur la dernière « Suivante » : le second toucher ne ferme pas aussitôt.
    await b.avancer(1200);
    await b.toucher('#overlay-close');
    await b.avancer(6500);
    assert.ok(!(await b.visible('#overlay')), 'OK ferme une fois toutes vues');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// Tanguy (24/11) : toucher n'importe où (sauf un bouton) montre la photo suivante, sans jamais fermer ; ce toucher compte « vu ».
test('envoi de 3 photos : un toucher sur la photo montre la suivante, en boucle, sans fermer ; le haut-parleur ne fait rien passer', async () => {
  const b = await ouvrir();
  try {
    const e = envoi({ text: 'Trois photos' });
    e.images = [`${e.image}?2`, `${e.image}?3`];
    await b.android('onPosts', lot([e]));
    await b.avancer(500);
    const premiere = await affichee(b);
    await b.page.evaluate(() => { const o = document.querySelector('#overlay .ln-media'); o.click(); o.click(); });
    await b.avancer(300);
    assert.strictEqual(await affichee(b), e.images[0], 'double toucher : 2e photo, pas la 3e');
    await b.avancer(1200);
    await b.page.evaluate(() => { const l = document.querySelector('#overlay-actions .listen'); if (l) l.click(); });
    await b.avancer(300);
    assert.strictEqual(await affichee(b), e.images[0], 'le haut-parleur ne change pas de photo');
    await b.avancer(1200);
    await b.toucher('#overlay-text');
    await b.avancer(300);
    assert.strictEqual(await affichee(b), e.images[1], '3e photo en touchant le mot');
    assert.strictEqual(await b.texte('#overlay-close'), 'OK');
    await b.avancer(1200);
    await b.toucher('#overlay .ln-media');
    await b.avancer(300);
    assert.strictEqual(await affichee(b), premiere, 'retour à la 1re : en boucle');
    assert.ok(await b.visible('#overlay'), 'jamais fermé par un toucher hors bouton');
    assert.deepStrictEqual((await b.appels('markSeen')).map((a) => a.args[0]).filter((id) => id === e.id), [e.id], 'un toucher compte vu, une seule fois');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// Audit « mauvais jours » (5/11) : Mamie ne lit jamais un mot d'argent ou de problème à régler, et après un arrêt
// (déménagement, fin voulue) l'écran ne promet pas que « tout reviendra ». Le bouton SOS reste sur l'écran (F-a).
test('pause : jamais « réglé » sous les yeux de Mamie ; après un arrêt, pas de « tout reviendra » ; SOS présent', async () => {
  const b = await ouvrir();
  try {
    for (const statut of ['suspendu', 'resilie', 'aucun']) {
      await b.android('onPosts', lot([], { subscription: statut }));
      await b.avancer(500);
      assert.ok(await b.visible('.pause-screen'), statut);
      const texte = await b.texte('.pause-screen .pause-box p:not(.pause-sos)');
      const tout = await b.texte('.pause-screen');
      assert.doesNotMatch(tout, /régl|paiement|abonnement|pay/i, `${statut} : « ${tout} »`);
      if (statut === 'resilie') assert.doesNotMatch(tout, /reviendr/i, `résilié : « ${tout} »`);
      assert.ok(texte.length > 0);
      assert.ok(await b.visible('.pause-sos'), `${statut} : bouton SOS`);
    }
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// Photo du proche à côté de son message (Tanguy, 11/12) : grand rond à gauche s'il a une photo de profil ; sinon le mot seul.
test('message : la photo de profil du proche est à gauche du mot, rien ne déborde ; sans photo, le mot seul', async () => {
  const b = await ouvrir();
  try {
    const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    const long = 'Bonjour Mamie ! Nous sommes bien arrivés à Lyon hier soir. Les enfants ont dormi dans la voiture. On t’appelle dimanche pour te raconter tout ça. Gros bisous.';
    const e = envoi({ type: 'message', image: null, text: long });
    await b.android('onFamily', { people: [], faces: { [e.authorUid]: PIXEL } });
    await b.android('onPosts', lot([e]));
    await b.avancer(3000);
    const m = await b.page.evaluate(() => {
      const r = (id) => document.getElementById(id).getBoundingClientRect();
      const p = r('overlay-portrait'), t = r('overlay-text'), s = r('overlay-from'), c = document.querySelector('#overlay .ln-note').getBoundingClientRect(), ok = r('overlay-close');
      return { vu: !document.getElementById('overlay-portrait').hidden && p.width > 100, gauche: p.right <= t.left, dedans: t.top >= c.top && s.bottom <= ok.top && t.right <= c.right + 1 };
    });
    assert.ok(m.vu, 'portrait affiché');
    assert.ok(m.gauche, 'portrait à gauche du mot');
    assert.ok(m.dedans, 'mot et signature dans la carte, au-dessus de OK');
    await b.toucher('#overlay-close');
    await b.avancer(1500);
    await b.android('onFamily', { people: [], faces: {} });
    await b.android('onPosts', lot([envoi({ type: 'message', image: null, text: 'Coucou Mamie !' })]));
    await b.avancer(3000);
    assert.ok(await b.page.evaluate(() => document.getElementById('overlay-portrait').hidden), 'sans photo de profil : pas de portrait');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// Sens du diaporama (Tanguy, 11/12) : flèche de droite ou doigt vers la gauche = plus ancienne ; flèche de gauche ou doigt vers la droite = plus récente.
test('diaporama : la flèche de droite va vers les plus anciennes, celle de gauche revient vers les plus récentes, le doigt aussi', async () => {
  const b = await ouvrir();
  try {
    const envois = [1, 2, 3].map((i) => envoi({ text: `Photo ${i}`, seen: true }));
    await b.android('onPosts', lot(recentsDabord(envois)));
    await b.avancer(800);
    await b.toucher('#home-frame');
    await b.avancer(800);
    const glisser = (dx) => b.page.evaluate((d) => {
      const s = document.getElementById('photo-stage');
      const t = (type, x) => { const e = new Event(type, { bubbles: true }); e.touches = [{ clientX: x }]; e.changedTouches = [{ clientX: x }]; s.dispatchEvent(e); };
      t('touchstart', 600); t('touchend', 600 + d);
    }, dx);
    assert.strictEqual(await b.texte('#photo-text'), 'Photo 3', 'on commence par la plus récente');
    await b.toucher('#photo-next'); await b.avancer(800);
    assert.strictEqual(await b.texte('#photo-text'), 'Photo 2', 'flèche de droite : plus ancienne');
    await glisser(-200); await b.avancer(800);
    assert.strictEqual(await b.texte('#photo-text'), 'Photo 1', 'doigt vers la gauche : plus ancienne');
    await b.toucher('#photo-prev'); await b.avancer(800);
    assert.strictEqual(await b.texte('#photo-text'), 'Photo 2', 'flèche de gauche : plus récente');
    await glisser(200); await b.avancer(800);
    assert.strictEqual(await b.texte('#photo-text'), 'Photo 3', 'doigt vers la droite : plus récente');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// Flèches et « Accueil » effacés après 4 s (Tanguy, 11/12) : le toucher tombait quand même sur le bouton caché à cet
// endroit. Le premier toucher ne fait que les faire revenir ; le suivant agit.
test('diaporama, flèches et « Accueil » effacés : le premier toucher les fait seulement revenir, le deuxième agit', async () => {
  const b = await ouvrir();
  try {
    const envois = [1, 2, 3].map((i) => envoi({ text: `Photo ${i}`, seen: true }));
    await b.android('onPosts', lot(recentsDabord(envois)));
    await b.avancer(800);
    await b.toucher('#home-frame');
    await b.avancer(800);
    // Le doigt comme sur la tablette : touchstart et touchend sur ce qui est à cet endroit, puis le clic sur ce qui s'y
    // trouve alors (le bouton, revenu entre-temps).
    const doigt = async (sel) => {
      const [x, y, pris] = await b.page.evaluate((s) => {
        const r = document.querySelector(s).getBoundingClientRect();
        const p = [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)];
        const sous = document.elementFromPoint(p[0], p[1]);
        for (const type of ['touchstart', 'touchend']) {
          const e = new Event(type, { bubbles: true, cancelable: true });
          e.touches = type === 'touchstart' ? [{ clientX: p[0], clientY: p[1] }] : [];
          e.changedTouches = [{ clientX: p[0], clientY: p[1] }];
          sous.dispatchEvent(e);
          if (type === 'touchend') p.push(e.defaultPrevented);
        }
        return p;
      }, sel);
      await new Promise((r) => setTimeout(r, 150)); // le clic vient un instant après (le bouton est redevenu visible)
      if (pris) return; // lever retenu par la page (appui.js donne lui-même le clic) : le navigateur ne donne pas le sien
      await b.page.evaluate(([px, py]) => document.elementFromPoint(px, py).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })), [x, y]);
    };
    const efface = (sel) => b.page.evaluate((s) => getComputedStyle(document.querySelector(s)).visibility === 'hidden', sel);
    for (const [bouton, apres] of [['#photo-next', 'Photo 2'], ['#photo-prev', 'Photo 3']]) {
      const avant = await b.texte('#photo-text');
      await b.avancer(4500); // 4 s sans toucher
      await new Promise((r) => setTimeout(r, 900)); // le fondu : 0,6 s de vrai temps (il ne suit pas l'horloge imitée)
      assert.ok(await efface(bouton) && await efface('.photo-home'), 'flèches et « Accueil » effacés');
      await doigt(bouton);
      await b.avancer(800);
      assert.ok(!(await efface(bouton)) && !(await efface('.photo-home')), 'premier toucher : ils reviennent');
      assert.strictEqual(await b.texte('#photo-text'), avant, 'premier toucher : la photo ne change pas');
      await doigt(bouton);
      await b.avancer(800);
      assert.strictEqual(await b.texte('#photo-text'), apres, 'deuxième toucher : la flèche agit');
    }
    // Pareil pour « Accueil » : le premier toucher ne quitte pas le diaporama.
    await b.avancer(4500);
    await new Promise((r) => setTimeout(r, 900));
    assert.ok(await efface('.photo-home'), '« Accueil » effacé');
    await doigt('.photo-home');
    await b.avancer(800);
    assert.ok(await b.visible('#view-photos'), 'premier toucher : toujours le diaporama');
    await doigt('.photo-home');
    await b.avancer(800);
    assert.ok(await b.visible('#view-home'), 'deuxième toucher : retour à l\'accueil');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// Emojis (Tanguy, 07/11) : affichés en entier dans le message (famille ZWJ comprise), rien de coupé ni caché.
test('message avec emojis 👍❤️🎉👨‍👩‍👧 : affiché en entier, sans caractère coupé', async () => {
  const b = await ouvrir();
  try {
    const texte = 'Bravo Mamie 👍❤️🎉 toute la famille 👨‍👩‍👧';
    await b.android('onPosts', lot([envoi({ type: 'message', image: null, text: texte })]));
    await b.avancer(3000);
    assert.ok(await b.visible('#overlay'), 'message affiché');
    const affiche = await b.page.evaluate(() => document.getElementById('overlay-text').textContent);
    assert.ok(affiche.includes('👍❤️🎉'), `emojis présents : « ${affiche} »`);
    assert.ok(affiche.includes('👨‍👩‍👧'), `famille entière (pas coupée au liant) : « ${affiche} »`);
    assert.doesNotMatch(affiche, /�|…/, 'ni caractère de remplacement ni texte coupé');
    // Rien ne déborde du cadre du message (pas de texte caché).
    const deborde = await b.page.evaluate(() => { const e = document.getElementById('overlay-text'); return e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1; });
    assert.ok(!deborde, 'le message tient dans son cadre');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// M0 (audit premier jour 05/11, mise en route 12/11) : sans box, la carte SIM trouve internet 30 s à 2 min
// après l'allumage.
test('premier allumage sans box : « Je cherche le réseau… », puis la carte SIM arrive et l\'écran passe tout seul', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { reseau: { wifi: '', internet: false, mobile: false, sim: true } });
  try {
    await b.android('onStatus', { state: 'welcome', step: 'wifi' });
    await b.avancer(500);
    assert.ok(await b.visible('.welcome'), 'écran affiché');
    assert.match(await b.texte('.welcome-title'), /Je cherche le réseau…/);
    assert.deepStrictEqual(await b.appels('wifiDone'), [], 'pas encore d\'internet : on attend');
    await b.avancer(40000);
    assert.match(await b.texte('.welcome-title'), /^Je cherche le réseau…$/, 'toujours en recherche après 40 s');
    await b.etat({ reseau: { wifi: '', internet: true, mobile: true, sim: true, via: 'mobile' } });
    await b.avancer(3500);
    assert.strictEqual((await b.appels('wifiDone')).length, 1, 'la 4G est là : suite sans rien toucher');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('premier allumage sans réseau, liste des Wi-Fi ouverte : la 4G qui arrive ne la ferme pas sous les doigts', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { reseau: { wifi: '', internet: false, mobile: false, sim: true } });
  try {
    await b.android('onStatus', { state: 'welcome', step: 'wifi' });
    await b.avancer(91000);
    assert.strictEqual(await b.page.locator('.welcome .welcome-error').count(), 0, 'pas de texte d\'erreur en rouge');
    assert.strictEqual(await b.page.evaluate(() => getComputedStyle(document.querySelector('.welcome-notice')).color), 'rgb(79, 70, 229)', 'indigo, pas rouge');
    await b.page.getByText('Vous avez une box ? Utiliser le Wi-Fi').click();
    assert.ok(await b.visible('.welcome-modal'), 'liste des réseaux ouverte');
    await b.etat({ reseau: { wifi: '', internet: true, mobile: true, sim: true, via: 'mobile' } });
    await b.avancer(6500);
    assert.deepStrictEqual(await b.appels('wifiDone'), [], 'liste ouverte : on ne passe pas');
    await b.page.locator('.welcome-modal .welcome-btn.no', { hasText: 'Fermer' }).click(); // pas le « Fermer » caché de « Vérifier la caméra » (14/12)
    await b.avancer(3500);
    assert.strictEqual((await b.appels('wifiDone')).length, 1, 'liste fermée, 4G là : suite');
    await sansErreur(b, [/^Démarrage : pas d’internet après 90 s de recherche/]);
  } finally { await b.fermer(); }
});

test('premier allumage avec une box déjà connue qui répond : la suite toute seule, sans « Continuer »', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { reseau: { wifi: '', internet: false, mobile: false, sim: true } });
  try {
    await b.android('onStatus', { state: 'welcome', step: 'wifi' });
    await b.avancer(500);
    await b.etat({ reseau: { wifi: 'Livebox', internet: true, mobile: false, sim: true, via: 'wifi' } });
    await b.avancer(3500);
    assert.strictEqual((await b.appels('wifiDone')).length, 1, 'internet par la box : suite sans rien toucher');
    assert.strictEqual(await b.page.getByText('Continuer').count(), 0);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('sans carte SIM ni internet (chez Papote, avant de poser la carte) : le choix du Wi-Fi tout de suite', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { reseau: { wifi: '', internet: false, mobile: false, sim: false } });
  try {
    await b.android('onStatus', { state: 'welcome', step: 'wifi' });
    await b.avancer(500);
    assert.match(await b.texte('.welcome-title'), /Connexion à internet/);
    assert.match(await b.texte('.welcome'), /Choisissez le Wi-Fi de votre box/);
    assert.ok(await b.page.getByText('Choisir un réseau').isVisible());
    assert.doesNotMatch(await b.texte('.welcome'), /Étape|Retour|Réseau mobile/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// Règle de Tanguy (24/12) : jamais de défilement au doigt, toujours des boutons.
test('installation : la liste des Wi-Fi se tourne par pages de quatre, le meilleur signal d\'abord, rien ne défile', async () => {
  const css = require('node:fs').readFileSync(require('node:path').join(__dirname, '../app/src/main/assets/bienvenue.css'), 'utf8');
  assert.doesNotMatch(css, /overflow(-[xy])?\s*:\s*(auto|scroll)|overflow-scrolling/);
  const reseaux = Array.from({ length: 13 }, (_, i) => ({ ssid: i === 2 ? 'Un nom de réseau de 32 caractères' : 'Livebox-' + i, secure: true, level: Math.max(0, 3 - Math.floor(i / 4)) }));
  const b = await ouvrir('2026-10-26T10:00:00', { reseau: { wifi: '', internet: false, mobile: false, sim: false } });
  const noms = () => b.page.evaluate(() => [...document.querySelectorAll('.network-name')].map((e) => e.textContent));
  try {
    await b.page.evaluate((r) => { window.__etat.reseaux = r; }, reseaux);
    await b.android('onStatus', { state: 'welcome', step: 'wifi' });
    await b.avancer(500);
    await b.toucher('.welcome-btn.primary');
    await b.avancer(3000);
    const vus = [];
    let fleche = '';
    for (let p = 1; p <= 4; p++) {
      // Les deux flèches restent à leur place ; au bout de la liste, elles ne font plus rien.
      assert.deepStrictEqual(await b.page.evaluate(() => ['.page-haut', '.page-bas'].map((s) => document.querySelector(s).disabled)), [p === 1, p === 4]);
      const ou = await b.page.evaluate(() => JSON.stringify(document.querySelector('.page-bas').getBoundingClientRect()));
      assert.strictEqual(ou, fleche = fleche || ou, 'les flèches ne bougent pas');
      assert.doesNotMatch(await b.texte('.welcome-sheet'), /Suivant|Précédent|\d sur \d/, 'rien qui ressemble à une étape');
      vus.push(...await noms());
      assert.ok(await b.page.evaluate(() => {
        const s = document.querySelector('.welcome-sheet').getBoundingClientRect(), l = document.querySelector('.welcome-list');
        return s.top >= 0 && s.bottom <= innerHeight && l.scrollHeight <= l.clientHeight + 1 && l.getBoundingClientRect().bottom <= document.querySelector('.welcome-sheet-actions').getBoundingClientRect().top;
      }), 'tout tient, page ' + p);
      if (p < 4) await b.toucher('.page-bas'); // sans attendre : on tourne vite plusieurs pages
    }
    assert.deepStrictEqual(vus, reseaux.map((r) => r.ssid), 'tous les réseaux, dans l\'ordre du signal');
    for (let i = 0; i < 3; i++) await b.toucher('.page-haut');
    await b.toucher('.network');
    await b.avancer(500);
    assert.match(await b.texte('.welcome-title'), /Livebox-0/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// Ancien écran « Bienvenue / Commencer » (retiré le 09/12) : même si Android l'envoyait encore, pas de bouton.
test('plus d\'écran « Bienvenue / Commencer » : l\'étape « start » montre la recherche du réseau', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { reseau: { wifi: '', internet: false, mobile: false, sim: true } });
  try {
    await b.android('onStatus', { state: 'welcome', step: 'start' });
    await b.avancer(500);
    assert.match(await b.texte('.welcome-title'), /Je cherche le réseau…/);
    assert.strictEqual(await b.page.getByText('Commencer').count(), 0);
    assert.deepStrictEqual(await b.appels('welcomeSeen'), []);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// « Redire Bonjour » (admin, 10/12) : T-003 est entrée dans sa famille avant que « Bonjour » existe. À la remise, Papote
// le redemande : Android remet bonjourADire, la page le montre au « ok » suivant, même après un premier « Bonjour ».
test('« Redire Bonjour » demandé par Papote : redit sur l\'accueil, une fois ; attend la fin d\'un appel', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { bonjour: true });
  try {
    await b.android('onPosts', { ...lot([]), familyName: 'Mamie Emma' });
    await b.android('onFamily', { people: [{ uid: 'julie', name: 'Julie', tel: '0600000000', responsable: true }], faces: {} });
    await b.android('onStatus', { state: 'ok' });
    await b.avancer(7000);
    assert.ok(!(await b.visible('.welcome')), 'premier « Bonjour » fini');
    // L'ordre arrive : bonjourADire revient, le « ok » est republié.
    await b.page.evaluate(() => { window.__etat.bonjour = true; });
    await b.android('onStatus', { state: 'ok' });
    await b.avancer(300);
    assert.match(await b.texte('.bonjour-titre'), /^Bonjour Mamie Emma$/);
    await b.avancer(6500);
    assert.ok(!(await b.visible('.welcome')), 'l\'accueil revient');
    assert.strictEqual((await b.appels('bonjourDit')).length, 2);
    // Pendant un appel : rien par-dessus ; il vient au « ok » d'après.
    await b.page.evaluate(() => { window.__etat.bonjour = true; });
    await b.page.evaluate(() => { document.getElementById('call-view').removeAttribute('hidden'); document.getElementById('call-view').style.display = 'block'; });
    await b.android('onStatus', { state: 'ok' });
    await b.avancer(500);
    assert.ok(!(await b.visible('.bonjour')), 'pas par-dessus l\'appel');
    await b.page.evaluate(() => { document.getElementById('call-view').setAttribute('hidden', ''); document.getElementById('call-view').style.display = ''; });
    // Relecture du lot v : il vient dès la fin de l'appel, sans attendre que le réseau tombe et revienne.
    await b.avancer(3500);
    assert.ok(await b.visible('.bonjour'), 'après l\'appel');
    await b.avancer(6500);
    assert.ok(!(await b.visible('.welcome')), 'l\'accueil revient');
    // Appel par la carte SIM qui sonne (l'écran d'appel de la page, pas la visio) : rien par-dessus non plus.
    await b.page.evaluate(() => { window.__etat.bonjour = true; });
    await b.android('onGsm', { etat: 'sonne', sortant: false, numero: '0600000000', uid: 'julie', name: 'Julie' });
    await b.avancer(300);
    await b.android('onStatus', { state: 'offline' });
    await b.android('onStatus', { state: 'ok' });
    await b.avancer(500);
    assert.ok(!(await b.visible('.bonjour')), 'pas par-dessus l\'appel par la carte SIM');
    assert.ok(await b.visible('.call-out'), '« Julie vous appelle » reste à l\'écran');
    await b.android('onGsm', { etat: 'fin', sortant: false, numero: '0600000000', cause: 'manque' });
    await b.avancer(9000);
    assert.ok(await b.visible('.bonjour'), 'après l\'appel par la carte SIM');
    await b.avancer(6500);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// « Bonjour Emma » (Tanguy, 09/12, piste A) : une fois, quand la tablette entre dans sa famille. Rien à toucher :
// 6 s puis l'accueil ; Android ne l'oublie qu'une fois l'écran vu jusqu'au bout.
test('entrée dans la famille : « Bonjour Emma » avec le proche, sans voix, 6 s, puis l\'accueil ; une seule fois', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { bonjour: true });
  try {
    await b.android('onStatus', { state: 'welcome', step: 'prepare', etape: '' });
    await b.avancer(500);
    await b.android('onStatus', { state: 'ok' });
    await b.avancer(300);
    assert.match(await b.texte('.welcome'), /On prépare votre tablette…/, 'l\'attente reste jusqu\'au prénom');
    await b.android('onPosts', { ...lot([]), familyName: 'Emma' });
    await b.android('onFamily', { people: [{ uid: 'julie', name: 'Julie', tel: '0600000000', responsable: true }], faces: {} });
    await b.avancer(300);
    assert.match(await b.texte('.bonjour-titre'), /^Bonjour Emma$/);
    assert.strictEqual(await b.page.evaluate(() => getComputedStyle(document.querySelector('.bonjour-titre b')).color), 'rgb(79, 70, 229)', 'prénom en bleu');
    assert.match(await b.texte('.bonjour'), /Votre famille vous souhaite la bienvenue\./);
    assert.match(await b.texte('.bonjour-noms'), /^Julie pense à vous\.$/);
    assert.strictEqual(await b.page.locator('.bonjour-visage').count(), 1);
    assert.strictEqual(await b.page.locator('.welcome button').count(), 0, 'aucun bouton');
    assert.deepStrictEqual((await b.appels()).filter((a) => ['audio', 'speak', 'speakGuide'].includes(a.nom)), [], 'rien dit à voix haute (Tanguy, 23/12)');
    assert.deepStrictEqual(await b.appels('bonjourDit'), [], 'pas encore oublié');
    await b.avancer(5000);
    assert.ok(await b.visible('.bonjour'), 'encore là à 5 s');
    await b.avancer(1500);
    assert.ok(!(await b.visible('.welcome')), 'l\'accueil');
    assert.strictEqual((await b.appels('bonjourDit')).length, 1);
    // Un autre tour de synchronisation : pas de deuxième « Bonjour ».
    await b.android('onStatus', { state: 'offline' });
    await b.android('onStatus', { state: 'ok' });
    await b.avancer(6000);
    assert.ok(!(await b.visible('.welcome')));
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// Plus de voix au « Bonjour » (Tanguy, 23/12 : au premier allumage, une voix « fait plus peur qu'autre chose ») :
// même avec la voix Google préparée par le serveur pour ce texte, rien n'est joué.
test('« Bonjour Emma » : même avec la voix Google préparée, rien n\'est dit à voix haute', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { bonjour: true });
  try {
    await b.android('onStatus', { state: 'ok' });
    await b.android('onPosts', { ...lot([]), familyName: 'Emma', bonjourVoix: 'file:///bonjour.mp3', bonjourTexte: 'Bonjour Emma. Votre famille vous souhaite la bienvenue.' });
    await b.android('onFamily', { people: [{ uid: 'julie', name: 'Julie', tel: '0600000000', responsable: true }], faces: {} });
    await b.avancer(300);
    assert.match(await b.texte('.bonjour-titre'), /^Bonjour Emma$/);
    assert.deepStrictEqual((await b.appels()).filter((a) => ['audio', 'speak', 'speakGuide'].includes(a.nom)), [], 'ni voix Google ni voix d\'Android');
    await b.avancer(6500);
    assert.ok(!(await b.visible('.welcome')), 'l\'accueil');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('« Bonjour » sans prénom ni proche connus au bout de 5 s : « Bienvenue sur Papote », pas de rond vide ; un toucher va à l\'accueil', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { bonjour: true });
  try {
    await b.android('onStatus', { state: 'ok' });
    await b.avancer(5200);
    assert.match(await b.texte('.bonjour-titre'), /^Bienvenue sur Papote$/);
    assert.strictEqual(await b.page.locator('.bonjour-visage').count(), 0);
    await b.avancer(1200);
    await b.page.locator('.bonjour').click();
    await b.avancer(100);
    assert.ok(!(await b.visible('.welcome')), 'toucher : l\'accueil tout de suite');
    assert.strictEqual((await b.appels('bonjourDit')).length, 1);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('« Bonjour » alors que le nom du proche n\'est pas encore donné dans l\'appli : « Bienvenue sur Papote », jamais « Bonjour Votre proche »', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { bonjour: true });
  try {
    await b.android('onPosts', { ...lot([]), familyName: 'Votre proche' });
    await b.android('onFamily', { people: [{ uid: 'julie', name: 'Julie' }], faces: {} });
    await b.android('onStatus', { state: 'ok' });
    await b.avancer(300);
    assert.match(await b.texte('.bonjour-titre'), /^Bienvenue sur Papote$/);
    assert.match(await b.texte('.bonjour-noms'), /^Julie pense à vous\.$/);
    assert.ok((await b.appels('speakGuide')).every((a) => !/Votre proche/.test(a.args[0])));
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('« Bonjour » à plusieurs : les prénoms de la famille', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { bonjour: true });
  try {
    await b.android('onPosts', { ...lot([]), familyName: 'Emma' });
    await b.android('onFamily', { people: [{ uid: 'a', name: 'Julie' }, { uid: 'b', name: 'Marc' }, { uid: 'c', name: 'Léa' }], faces: {} });
    await b.android('onStatus', { state: 'ok' });
    await b.avancer(300);
    assert.match(await b.texte('.bonjour-noms'), /^Julie, Marc et Léa sont là\.$/);
    assert.strictEqual(await b.page.locator('.bonjour-visage').count(), 3);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// Tanguy (17/11) : plus de zoom lent sur la photo de l'accueil ; relancé toutes les 12 s, il faisait
// redessiner l'écran 60 fois par seconde toute la journée (plus de 2 cœurs sur T-003).
test('accueil : la photo change en fondu, sans zoom', async () => {
  const b = await ouvrir();
  try {
    await b.android('onPosts', lot([envoi({ seen: true, text: 'Un' }), envoi({ seen: true, text: 'Deux' })]));
    await b.avancer(30000);
    const zoom = await b.page.evaluate(() => ['frame-img', 'frame-img-b'].map((id) => {
      const e = document.getElementById(id);
      return e ? getComputedStyle(e).transform + ' | ' + e.style.transition : '';
    }));
    for (const z of zoom) assert.ok(!/matrix|scale|transform/.test(z), `pas de zoom : ${z}`);
    await sansErreur(b);
  } finally { await b.fermer(); }
});
// ---------- Horloge : heure fausse, sauts, changement d'heure (Tanguy, 19/11) ----------
const sauter = (b, iso) => b.page.clock.setSystemTime(new Date(iso));
const ATTEND = /attend le réseau/;

test('horloge partie 5 ans dans le futur puis revenue : l\'heure juste, confirmée par un serveur, est affichée de nouveau', async () => {
  const b = await ouvrir('2026-11-20T10:00:00');
  try {
    await b.android('onPosts', lot([]));
    await b.avancer(2000);
    assert.strictEqual((await b.texte('#clock')).trim(), '10:00');
    await sauter(b, '2031-11-20T10:00:00+01:00');
    await b.avancer(11 * 60_000); // la page retient cette heure comme « la dernière vue »
    await sauter(b, '2026-11-20T10:15:00+01:00');
    await b.etat({ ecartHeure: 0 }); // un serveur a répondu : l'heure de la tablette est juste
    await b.avancer(62_000);
    assert.strictEqual((await b.texte('#clock')).trim(), '10:16', 'heure juste affichée');
    assert.doesNotMatch(await b.texte('#date'), ATTEND);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('horloge contredite par un serveur (1 h de trop) : ni heure ni rappel, puis tout revient quand elle est remise', async () => {
  const b = await ouvrir('2026-11-20T10:00:00');
  try {
    await b.android('onPosts', lot([]));
    await b.avancer(2000);
    assert.strictEqual((await b.texte('#clock')).trim(), '10:00');
    await b.etat({ ecartHeure: -3600_000 });
    await b.avancer(62_000);
    assert.strictEqual((await b.texte('#clock')).trim(), '', 'heure fausse : pas affichée');
    assert.match(await b.texte('#date'), ATTEND);
    await b.etat({ ecartHeure: 800 });
    await b.avancer(62_000);
    assert.strictEqual((await b.texte('#clock')).trim(), '10:02');
    assert.doesNotMatch(await b.texte('#date'), ATTEND);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('redémarrage sans réseau en 1970 (batterie vidée) : ni heure ni veille, puis l\'heure revient seule avec le réseau', async () => {
  const b = await ouvrir('1970-01-02T03:00:00', { reseau: { wifi: '', internet: false, mobile: false, sim: true } });
  try {
    await b.android('onPosts', lot([]));
    await b.avancer(15_000);
    assert.strictEqual((await b.texte('#clock')).trim(), '');
    assert.match(await b.texte('#date'), ATTEND);
    assert.deepStrictEqual(await b.appels('setSleep'), [], '3 h du matin en 1970 : pas de veille sur une heure fausse');
    // Le réseau revient : Android remet l'heure, un serveur la confirme.
    await sauter(b, '2026-11-20T15:30:00+01:00');
    await b.etat({ reseau: { wifi: '', internet: true, mobile: true, sim: true, via: 'mobile' }, ecartHeure: 0 });
    await b.avancer(62_000);
    assert.strictEqual((await b.texte('#clock')).trim(), '15:31');
    assert.doesNotMatch(await b.texte('#date'), ATTEND);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('passage à l\'heure d\'été (28 mars 2027) : 1 h 59 puis 3 h, l\'horloge suit sans s\'arrêter', async () => {
  const b = await ouvrir('2027-03-28T01:58:00');
  try {
    await b.android('onPosts', lot([], { veille: { active: false, de: 23 * 60, a: 7 * 60 } }));
    await b.avancer(2000);
    assert.strictEqual((await b.texte('#clock')).trim(), '1:58');
    await b.avancer(3 * 60_000);
    assert.strictEqual((await b.texte('#clock')).trim(), '3:01');
    assert.doesNotMatch(await b.texte('#date'), ATTEND);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('passage à l\'heure d\'hiver (31 octobre 2027) : 2 h 59 puis 2 h, l\'horloge recule d\'une heure sans être prise pour fausse', async () => {
  const b = await ouvrir('2027-10-31T01:58:00'); // 2 h 58, heure d'été
  try {
    await b.android('onPosts', lot([], { veille: { active: false, de: 23 * 60, a: 7 * 60 } }));
    await b.avancer(2000);
    assert.strictEqual((await b.texte('#clock')).trim(), '2:58');
    await b.avancer(3 * 60_000);
    assert.strictEqual((await b.texte('#clock')).trim(), '2:01');
    await b.avancer(30 * 60_000);
    assert.strictEqual((await b.texte('#clock')).trim(), '2:31');
    assert.doesNotMatch(await b.texte('#date'), ATTEND);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// Tanguy, 03/12 : « La date peut se mettre sur 2 lignes, la tablette a-t-elle toujours la place ? »
// Le pire cas mesuré : « Mercredi 1er septembre » sur 2 lignes, un appel manqué, 2 anniversaires aux prénoms
// composés, débranchée et sans internet, pas encore de photo. Tout reste dans l'écran, rien ne se chevauche,
// et « Marie-Christine » ne se coupe jamais au tiret.
test('date sur 2 lignes + appel manqué + 2 anniversaires + étiquettes : tout tient dans l\'écran', async () => {
  const jour = '2027-09-01T10:00:00';
  const t = new Date(jour + '+01:00');
  const b = await ouvrir(jour, { telephone: true, secteur: false, reseau: { wifi: '', internet: false, mobile: false, sim: false, via: 'aucun' } });
  try {
    await b.page.evaluate((h) => localStorage.setItem('papote.essaisAppel', JSON.stringify([{ uid: 'mc', name: 'Marie-Christine', a: h - 60000 }, { uid: 'jb', name: 'Jean-Baptiste', a: h - 30000 }])), t.getTime());
    await b.page.reload();
    await b.avancer(100);
    await b.android('onPosts', lot([], { options: { lecture: true, sos: true, meteo: true } }));
    await b.android('onFamily', { faces: {}, people: [
      { uid: 'mc', name: 'Marie-Christine', tel: '0612345678', responsable: true },
      { uid: 'jb', name: 'Jean-Baptiste', tel: '0700000000', responsable: false }],
    birthdays: [{ id: 'b1', name: 'Marie-Christine', day: 1, month: 9, year: 1950 }, { id: 'b2', name: 'Jean-Baptiste', day: 1, month: 9, year: 1950 }] });
    // Avec les chiffres de l'heure (25/12), la date la plus longue tient tout juste sur une ligne : on la serre ici, pour
    // garder l'essai du cas le plus haut (police de secours, texte agrandi).
    await b.page.addStyleTag({ content: '#date { max-width: 7em; }' });
    await b.avancer(90000);
    for (let k = 0; k < 4 && await b.visible('#bday-ok'); k++) { await b.toucher('#bday-ok'); await b.avancer(3000); }
    assert.ok(await b.visible('#essai-appel'));
    assert.ok(await b.visible('#bday-banner'));
    const m = await b.page.evaluate(() => {
      const r = (s) => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const x = e.getBoundingClientRect(); return { l: x.left, t: x.top, r: x.right, b: x.bottom, h: x.height }; };
      const lh = (s) => parseFloat(getComputedStyle(document.querySelector(s)).fontSize) * 1.2;
      const noms = Array.prototype.map.call(document.querySelectorAll('#view-home .nom-entier'), (e) => e.getClientRects().length);
      return { w: innerWidth, h: innerHeight, date: r('#date'), lhDate: lh('#date'), sos: r('#view-home .sos-btn') || r('#sos-btn'), heure: r('#clock'),
        essai: r('#essai-appel'), anniv: r('#bday-banner'), appeler: r('#view-home .call-btn'), titre: r('.invite-titre'),
        etiquettes: [r('.power-banner:not(.net-banner)'), r('.net-banner')], noms };
    });
    assert.ok(m.date.h > 1.5 * m.lhDate, 'la date est bien sur 2 lignes');
    const colonne = [['SOS', m.sos], ['heure', m.heure], ['date', m.date], ['appel manqué', m.essai], ['anniversaire', m.anniv], ['Appeler', m.appeler]];
    for (const [nom, x] of colonne) {
      assert.ok(x, nom + ' affiché');
      assert.ok(x.t >= 0 && x.b <= m.h && x.l >= 0 && x.r <= m.w, nom + ' dans l\'écran : ' + JSON.stringify(x));
    }
    for (let i = 1; i < colonne.length; i++) assert.ok(colonne[i][1].t >= colonne[i - 1][1].b - 1, colonne[i][0] + ' sous ' + colonne[i - 1][0]);
    assert.ok(m.noms.length >= 3 && m.noms.every((n) => n === 1), 'prénoms composés jamais coupés : ' + m.noms);
    for (const e of m.etiquettes) {
      assert.ok(e, 'étiquette affichée');
      assert.ok(m.titre.t >= e.b || m.titre.r <= e.l, 'le texte d\'accueil ne passe pas sous l\'étiquette');
    }
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('« Qui voulez-vous appeler ? » : un prénom ne se coupe jamais au milieu, il rapetisse (« Emmanu / el » chez Mamie, 13/12)', async () => {
  const b = await ouvrir();
  try {
    await b.android('onPosts', lot([]));
    const noms = async (people) => {
      await b.android('onFamily', { faces: {}, birthdays: [], people: people.map((name, i) => ({ uid: 'p' + i, name, tel: '061234567' + i })) });
      await b.toucher('#view-home .call-btn');
      await b.page.evaluate(() => document.fonts.ready);
      await b.toucher('.call-back'); // rouvert une fois les polices là : les mesures sont celles de la vraie écriture
      await b.toucher('#view-home .call-btn');
      const m = await b.page.evaluate(() => [...document.querySelectorAll('.call-person-name')].map((e) => {
        const r = e.getBoundingClientRect(), bo = e.parentNode.getBoundingClientRect(), cs = getComputedStyle(e);
        // Nombre de lignes : une ligne par hauteur de rectangle de texte distincte.
        const range = document.createRange(); range.selectNodeContents(e);
        const lignes = new Set([...range.getClientRects()].map((x) => Math.round(x.top))).size;
        return { nom: e.textContent, taille: parseFloat(cs.fontSize), lignes, dedans: r.left >= bo.left - 1 && r.right <= bo.right + 1, coupe: /nom-coupe/.test(e.className) };
      }));
      await b.toucher('.call-back');
      return m;
    };
    // La famille de Mamie : « Emmanuel » tenait sur deux lignes, coupé après « Emmanu ».
    let m = await noms(['Tanguy', 'Christian', 'Emmanuel', 'Paul']);
    assert.deepStrictEqual(m.map((x) => x.lignes), [1, 1, 1], JSON.stringify(m));
    assert.ok(m.every((x) => x.dedans && !x.coupe), 'chaque prénom entier dans sa carte : ' + JSON.stringify(m));
    assert.strictEqual(new Set(m.map((x) => x.taille)).size, 1, 'les trois prénoms à la même taille : ' + JSON.stringify(m));
    // Prénoms composés : coupés au trait d'union seulement ; un prénom de 10 lettres reste d'un bloc.
    m = await noms(['Marie-Françoise', 'Jean-Christophe', 'Maximilien']);
    assert.deepStrictEqual(m.map((x) => x.lignes), [2, 2, 1], JSON.stringify(m));
    assert.ok(m.every((x) => x.dedans && !x.coupe), JSON.stringify(m));
    // Prénom démesuré d'un seul mot : le seul cas encore coupé, il reste dans sa carte sur deux lignes au plus.
    m = await noms(['Abcdefghijklmnopqrstuvwxyzabcdefghijklmn', 'Léa']);
    assert.ok(m[0].coupe && m[0].dedans && m[0].lignes <= 2, JSON.stringify(m));
    assert.ok(m[1].taille > m[0].taille * 2, '« Léa » ne rapetisse pas à cause du prénom démesuré : ' + JSON.stringify(m));
  } finally { await b.fermer(); }
});

// 31/12 (Tanguy) : sur un message écrit, « Écouter » se lit en toutes lettres et les boutons sont au milieu de la carte ;
// à côté d'une photo, le haut-parleur reste seul. Le SOS n'a plus le cœur de « J'adore ».
test('message : « Écouter » écrit, boutons au milieu ; photo : haut-parleur seul ; SOS sans cœur', async () => {
  const { ouvrir, envoi, lot } = require('./banc');
  for (const photo of [false, true]) {
    const b = await ouvrir();
    try {
      await b.android('onPosts', lot([photo ? envoi({ text: 'La plage' }) : envoi({ type: 'message', image: null, text: 'Coucou Mamie, on pense fort à toi !' })]));
      await b.avancer(1500);
      for (const etat of ['idle', 'loading', 'speaking']) {
        if (etat !== 'idle') { await b.android('onSpeech', etat); await b.avancer(300); }
        const r = await b.page.evaluate(() => {
          const l = [...document.querySelectorAll('#overlay-actions .ln-btn')].map((e) => e.getBoundingClientRect()).filter((x) => x.width);
          const mot = document.querySelector('#overlay-listen span');
          return { mot: getComputedStyle(mot).display !== 'none', texte: mot.textContent, g: Math.min(...l.map((x) => x.left)), d: Math.max(...l.map((x) => x.right)), n: l.length, large: innerWidth,
            chevauche: l.some((x, i) => l.some((y, j) => j > i && x.left < y.right && y.left < x.right)) };
        });
        assert.strictEqual(r.mot, !photo, `${etat} : ${r.texte}`);
        assert.ok(!r.chevauche && r.g > 0 && r.d < r.large, JSON.stringify(r));
        if (!photo) assert.ok(Math.abs((r.g + r.d) / 2 - r.large / 2) < 4, 'au milieu : ' + JSON.stringify(r));
      }
      const dessins = await b.page.evaluate(() => ['#sos-btn svg path', '#overlay-coeur svg path'].map((s) => document.querySelector(s).getAttribute('d')));
      assert.notStrictEqual(dessins[0], dessins[1]);
    } finally { await b.fermer(); }
  }
});

// 31/12 : quand les proches étaient relus pendant un message vocal, son prénom s'ajoutait en double (en noir sur noir le soir).
test('message vocal : les proches relus pendant son affichage n’ajoutent pas un deuxième prénom', async () => {
  const b = await ouvrir('2026-12-31T20:30:00');
  try {
    await b.android('onStatus', { state: 'ok' });
    await b.android('onPosts', lot([envoi({ authorName: 'Julie', type: 'voice', image: null, createdAt: Date.parse('2026-12-31T20:20:00+01:00'), audio: 'https://appassets.androidplatform.net/photos/v.mp3', duration: 12 })]));
    await b.avancer(1000);
    assert.match(await b.texte('#overlay-text'), /message vocal de Julie/);
    await b.android('onFamily', { faces: {}, birthdays: [], people: [{ uid: 'julie', name: 'Julie', tel: '0612345678' }] });
    await b.avancer(500);
    assert.strictEqual(await b.texte('#overlay-head'), '');
  } finally { await b.fermer(); }
});
