// Appui long = appui normal (Tanguy, 11/12) : sur la vraie tablette, un doigt resté posé sur un bouton ne faisait
// rien. Ici un vrai doigt (toucher de Chromium, pas un clic imité) reste posé 1,5 s, glisse un peu, puis se lève.
// Lancement : node --test android/tests/appui-long.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, envoi, lot } = require('./banc');

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

async function tactile(b) {
  const c = await b.page.context().newCDPSession(b.page);
  await c.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  // Tous les clics reçus par la page (les nôtres et ceux du navigateur), et les menus d'appui long.
  await b.page.evaluate(() => {
    window.__clics = []; window.__menus = 0;
    window.addEventListener('click', (e) => { const el = e.target.closest('button, [id]') || e.target; window.__clics.push((el.id || el.className || el.nodeName) + (e.isTrusted ? ' (navigateur)' : '')); });
    window.addEventListener('contextmenu', (e) => { if (!e.defaultPrevented) window.__menus++; });
  });
  return c;
}
const centre = (b, sel) => b.page.evaluate((s) => {
  const r = document.querySelector(s).getBoundingClientRect();
  return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)];
}, sel);
const clics = (b) => b.page.evaluate(() => { const l = window.__clics; window.__clics = []; return l; });

// Le doigt se pose sur sel, y reste poseMs, glisse de (dx, dy), puis se lève.
async function appui(b, c, sel, { poseMs = 1500, dx = 0, dy = 0 } = {}) {
  const [x, y] = await centre(b, sel);
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await attendre(poseMs); // vrai temps : c'est Chromium qui décide que l'appui est « long »
  if (dx || dy) {
    for (let i = 1; i <= 4; i++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * i) / 4, y: y + (dy * i) / 4 }] });
  }
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await attendre(150); // un clic du navigateur en retard aurait le temps d'arriver
}

// Le logo du démarrage couvre l'accueil une bonne seconde : on attend qu'il soit parti.
async function sansLogo(b) {
  for (let i = 0; i < 50 && (await b.page.evaluate(() => !!document.getElementById('boot'))); i++) await b.avancer(200);
  assert.ok(!(await b.page.evaluate(() => !!document.getElementById('boot'))), 'logo du démarrage parti');
}

async function sansErreur(b) {
  assert.deepStrictEqual((await b.appels('erreurJS')).concat(await b.appels('logError')), [], 'erreurs JavaScript');
}

test('appui long sur « OK » d\'un envoi : fermé, compté vu, une seule fois (le suivant reste)', async () => {
  const b = await ouvrir();
  try {
    const c = await tactile(b);
    const e1 = envoi({ text: 'Première' });
    const e2 = envoi({ text: 'Deuxième' });
    await b.android('onPosts', lot([e2, e1]));
    await b.avancer(1000);
    assert.match(await b.texte('#overlay-text'), /Première/);
    await appui(b, c, '#overlay-close', { dx: 12, dy: 9 });
    await b.avancer(300);
    assert.deepStrictEqual(await clics(b), ['overlay-close'], 'un clic, un seul');
    assert.deepStrictEqual((await b.appels('markSeen')).map((a) => a.args[0]), [e1.id]);
    assert.match(await b.texte('#overlay-text'), /Deuxième/, 'la suivante est là, pas fermée du même geste');
    // Appui bref et immobile : comme avant, une seule fois aussi.
    await b.avancer(800);
    await appui(b, c, '#overlay-close', { poseMs: 60 });
    await b.avancer(300);
    assert.deepStrictEqual(await clics(b), ['overlay-close']);
    assert.ok(!(await b.visible('#overlay')), 'plus rien à montrer');
    assert.deepStrictEqual((await b.appels('markSeen')).map((a) => a.args[0]), [e1.id, e2.id]);
    assert.strictEqual(await b.page.evaluate(() => window.__menus), 0, 'aucun menu d\'appui long');
    assert.strictEqual(await b.page.evaluate(() => String(window.getSelection())), '', 'aucun texte sélectionné');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('appui long sur « C\'est fait » d\'un rappel : confirmé une seule fois', async () => {
  const b = await ouvrir('2026-10-26T10:29:58');
  try {
    const c = await tactile(b);
    await b.android('onPosts', lot([]));
    await b.android('onReminders', { reminders: [{ id: 'r1', title: 'Cachet du matin', kind: 'medicament', time: '10:30', repeat: 'daily', date: '', days: [], lastAck: '', avanceMin: 0, finLe: '' }] });
    for (let i = 0; i < 400 && !(await b.visible('#reminder-alert')); i++) await b.avancer(100);
    assert.ok(await b.visible('#reminder-alert'), 'rappel affiché');
    await b.avancer(1000);
    await appui(b, c, '#reminder-done', { poseMs: 2500, dx: -15, dy: 10 });
    await b.avancer(1000);
    assert.deepStrictEqual(await clics(b), ['reminder-done']);
    assert.ok(!(await b.visible('#reminder-alert')), 'rappel fermé');
    assert.strictEqual((await b.appels('ackReminder')).length, 1, 'confirmé une fois');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('appui long sur « Appeler » de l\'accueil, puis sur le retour : chaque appui compte une fois', async () => {
  const b = await ouvrir();
  try {
    const c = await tactile(b);
    await b.android('onPosts', lot([]));
    await b.android('onFamily', { faces: {}, birthdays: [], people: [{ uid: 'julie', name: 'Julie', tel: '0612345678' }] });
    await sansLogo(b);
    await appui(b, c, '#view-home .call-btn', { dx: 20, dy: -14 });
    await b.avancer(300);
    assert.strictEqual((await clics(b)).length, 1, 'un clic, un seul');
    assert.match(await b.texte('.call-out'), /Qui voulez-vous appeler/);
    await appui(b, c, '.call-back');
    await b.avancer(300);
    assert.strictEqual((await clics(b)).length, 1);
    assert.ok(!(await b.visible('.call-out')), 'retour à l\'accueil');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('un vrai glissement n\'est pas un appui : diaporama (photo suivante, pas de clic) et doigt parti loin d\'un bouton', async () => {
  const b = await ouvrir();
  try {
    const c = await tactile(b);
    const envois = [envoi({ text: 'Un' }), envoi({ text: 'Deux' }), envoi({ text: 'Trois' })];
    await b.android('onPosts', lot(envois, { seen: true }));
    await b.avancer(500);
    for (let i = 0; i < 5 && (await b.visible('#overlay')); i++) { await b.toucher('#overlay-close'); await b.avancer(900); }
    await b.toucher('#home-frame');
    await b.avancer(300);
    assert.ok(await b.visible('#view-photos'), 'diaporama ouvert');
    const avant = await b.page.evaluate(() => document.querySelector('#photo-stage').innerHTML);
    await clics(b);
    await appui(b, c, '#photo-stage', { poseMs: 100, dx: -200 });
    await b.avancer(300);
    assert.deepStrictEqual(await clics(b), [], 'glisser ne clique pas');
    assert.notStrictEqual(await b.page.evaluate(() => document.querySelector('#photo-stage').innerHTML), avant, 'la photo a changé');
    // Doigt posé sur « Accueil » puis parti loin : pas d'appui.
    await appui(b, c, '#view-photos [data-home]', { poseMs: 800, dx: 0, dy: -120 });
    await b.avancer(300);
    assert.deepStrictEqual(await clics(b), []);
    assert.ok(await b.visible('#view-photos'), 'toujours le diaporama');
    // Appui long dessus, doigt qui tremble : retour à l'accueil.
    await appui(b, c, '#view-photos [data-home]', { dx: 8, dy: 8 });
    await b.avancer(300);
    assert.strictEqual((await clics(b)).length, 1);
    assert.ok(await b.visible('#view-home'), 'accueil');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('une fenêtre arrivée sous le doigt pendant l\'appui : pas de clic à travers', async () => {
  const b = await ouvrir();
  try {
    const c = await tactile(b);
    await b.android('onPosts', lot([]));
    await b.android('onFamily', { faces: {}, birthdays: [], people: [{ uid: 'julie', name: 'Julie', tel: '0612345678' }] });
    await sansLogo(b);
    const [x, y] = await centre(b, '#view-home .call-btn');
    await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await b.android('onPosts', lot([envoi({ text: 'Coucou' })]));
    await b.avancer(1000);
    assert.ok(await b.visible('#overlay'), 'envoi affiché pendant l\'appui');
    await attendre(700);
    await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await attendre(150);
    await b.avancer(300);
    assert.deepStrictEqual(await clics(b), []);
    assert.ok(await b.visible('#overlay'), 'l\'envoi est toujours là');
    assert.ok(!(await b.visible('.call-out')), '« Appeler » n\'a pas été touché à travers');
    await sansErreur(b);
  } finally { await b.fermer(); }
});
