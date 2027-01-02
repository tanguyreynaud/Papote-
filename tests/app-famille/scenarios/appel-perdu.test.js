// Un SOS ou un appel de Mamie ne se perd jamais (3e passe des écrans d'appel, 01/01) : réponse qui rate, appel d'avant
// qui n'en finit pas, question restée ouverte, appel abandonné, notification qui se tait à tort. Chaque essai a d'abord
// été joué sur l'appli d'avant, où Mamie sonnait dans le vide.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');
const tablette = require('../tablette');

banc.brancher();

const { s } = banc;
const FENETRE = '.dialog-back:not(.closing):not(.sous-appel) .dialog';
const TUILE = '#tile-call:not([disabled]):not(.tile-off):not(.tile-occupee)';
const sonne = (t, delai = 8_000) => t.page.locator('#incoming').waitFor({ state: 'visible', timeout: delai });

async function famille() {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie', numeroTablette: false });
  const uid = (await g.lire(`families/${fid}`)).createdBy;
  return { julie, page: julie.page, fid, tab, uid };
}
const etatDe = async (mamie, cid) => (await tablette.ref(mamie, cid).get()).data();
/** Ce que la page répond au service worker : « sonnez-vous pour cet appel ? ». */
const sonnezVous = (page, fid, cid) => page.evaluate(([f, c]) => new Promise((ok) => {
  const canal = new MessageChannel();
  canal.port1.onmessage = (e) => ok(e.data);
  setTimeout(() => ok('sans réponse'), 690); // le service worker attend 700 ms (web/sw.js, appliSonne)
  navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'sonnez-vous', fid: f, cid: c }, ports: [canal.port2] }));
}), [fid, cid]);

test('réponse à un SOS qui rate (micro pris) : ça resonne, et la 2e réponse passe', { timeout: 120_000 }, async () => {
  const { julie, page, fid, tab } = await famille();
  const mamie = await tablette.ouvrir(fid, tab);
  await page.evaluate(() => {
    const vrai = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    let rates = 0;
    navigator.mediaDevices.getUserMedia = (c) => (rates++ ? vrai(c) : Promise.reject(new DOMException('pris', 'NotReadableError')));
  });
  const cid = await tablette.appeler(mamie, { sos: 1 });
  await sonne(julie);
  await page.click('#incoming-answer');
  await page.locator('#call-status', { hasText: 'déjà prise' }).waitFor();
  await sonne(julie);
  assert.strictEqual(await page.locator('.incoming-kind').first().innerText(), 'SOS');
  await page.click('#incoming-answer');
  await tablette.prendreReponse(mamie, cid);
  await page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();
  await page.locator('#call-hangup:not([disabled])').click({ timeout: 6_000 });
  await page.locator('#call').waitFor({ state: 'hidden' });
  await page.waitForTimeout(1500);
  assert.ok(await page.locator('#incoming').isHidden(), 'fini : ne resonne pas');
  await mamie.arreterRelais();
  julie.erreurs.length = 0;
});

test('SOS pendant un appel dont la liaison est perdue : il passe devant ; raccroché à la main, il sonne aussi', { timeout: 120_000 }, async () => {
  const { julie, page, fid, tab, uid } = await famille();
  const mamie = await tablette.ouvrir(fid, tab);
  const enLigne = async () => {
    const cid = await tablette.appeler(mamie, { vers: uid });
    await sonne(julie);
    await page.click('#incoming-answer');
    await tablette.prendreReponse(mamie, cid);
    await page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();
    await mamie.arreterRelais();
  };
  // La tablette a redémarré en plein appel, sans pouvoir le dire ; Mamie appuie sur SOS. Julie raccroche.
  await enLigne();
  const un = await tablette.appeler(mamie, { sos: 1 });
  await page.waitForTimeout(1500);
  await page.locator('#call-hangup:not([disabled])').click({ timeout: 6_000 });
  await sonne(julie);
  await tablette.raccrocher(mamie, un);
  await page.locator('#incoming').waitFor({ state: 'hidden' });
  // Julie attend sur « Reconnexion… » : le SOS prend la place tout de suite, pas après 30 s.
  await enLigne();
  await mamie.page.evaluate(() => window.pc.close());
  await page.locator('#call-status', { hasText: 'Reconnexion' }).waitFor({ timeout: 20_000 });
  const deux = await tablette.appeler(mamie, { sos: 1 });
  await sonne(julie, 6_000);
  await page.click('#incoming-answer');
  await tablette.prendreReponse(mamie, deux);
  await page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();
  assert.ok(await page.locator('#call-hangup').isVisible(), '« Raccrocher » visible');
  await tablette.raccrocher(mamie, deux);
  await page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
});

test('« Raccrocher » pendant « Connexion… » : le SOS continue de sonner chez les autres, et le 2e essai sonne ici', { timeout: 120_000 }, async () => {
  const { julie, page, fid, tab } = await famille();
  const mamie = await tablette.ouvrir(fid, tab);
  await page.evaluate(() => {
    const vrai = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => { await new Promise((ok) => { window.__micro = ok; }); return vrai(c); };
  });
  const un = await tablette.appeler(mamie, { sos: 1 });
  await sonne(julie);
  await page.click('#incoming-answer');
  await page.waitForFunction(() => window.__micro); // le micro est demandé : c'est là qu'on raccroche
  await page.locator('#call-hangup:not([disabled])').click({ timeout: 6_000 });
  await page.locator('#call').waitFor({ state: 'hidden' });
  await mamie.arreterRelais();
  const deux = await tablette.appeler(mamie, { sos: 2 });
  await sonne(julie, 6_000); // le micro du 1er n'est toujours pas ouvert : rien ne bloque
  await page.evaluate(() => { const ouvrir = window.__micro; window.__micro = null; ouvrir(); });
  await page.waitForTimeout(2500);
  const d = await etatDe(mamie, un);
  assert.strictEqual(d.state, 'ringing', 'personne n\'a parlé à Mamie : son SOS n\'est pas fini');
  assert.ok(!d.answer, 'aucune réponse écrite');
  assert.ok(await page.locator('#incoming').isVisible(), 'le 2e essai sonne toujours');
  await page.click('#incoming-answer');
  await page.waitForFunction(() => window.__micro);
  await page.evaluate(() => window.__micro());
  await tablette.prendreReponse(mamie, deux);
  await page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();
  assert.ok(await page.locator('#call-hangup').isVisible(), '« Raccrocher » visible');
  await tablette.raccrocher(mamie, deux);
  await page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
});

test('SOS par la carte SIM pendant « Appeler ? », « Rappeler ? » ou un appel : sa fenêtre s\'ouvre', { timeout: 120_000 }, async () => {
  const { page, fid, tab, uid, julie } = await famille();
  const fiche = (await g.liste(`families/${fid}/members`)).find((m) => m.role === 'tablette').id;
  const signaler = (debut, fin = '') => s.db.doc(`families/${fid}/members/${fiche}`).update({ sos: { debut, fin, uid: '', nom: '' } });
  const sos = page.locator('.dialog-back:not(.closing) .dialog-sos', { hasText: 'a appuyé sur SOS' });
  const plusTard = async () => { await g.repondre(julie, 'Plus tard'); await page.locator('.dialog-back').first().waitFor({ state: 'detached' }); };
  const depart = Date.now() - 5 * 60_000;

  await page.locator(TUILE).click();
  await page.locator(FENETRE, { hasText: 'Appeler Mamie Emma en vidéo ?' }).waitFor();
  await signaler(depart);
  await sos.waitFor({ timeout: 6_000 });
  assert.strictEqual(await page.locator(FENETRE).count(), 1, 'la question a laissé la place');
  await plusTard();

  await page.evaluate((f) => window.papoteOuvrir(`/?famille=${f}&rappeler=1`), fid);
  await page.locator(FENETRE, { hasText: 'Rappeler Mamie Emma en vidéo ?' }).waitFor();
  await signaler(depart + 60_000);
  await sos.waitFor({ timeout: 6_000 });
  await plusTard();

  // En ligne (liaison perdue sans le savoir) : la fenêtre attend la fin de l'appel, puis s'ouvre.
  const mamie = await tablette.ouvrir(fid, tab);
  const cid = await tablette.appeler(mamie, { vers: uid });
  await sonne(julie);
  await page.click('#incoming-answer');
  await tablette.prendreReponse(mamie, cid);
  await signaler(depart + 120_000);
  await page.waitForTimeout(1000);
  assert.strictEqual(await page.locator(FENETRE).count(), 0, 'rien par-dessus l\'appel');
  await tablette.raccrocher(mamie, cid);
  await sos.waitFor({ timeout: 8_000 });
});

test('deux appels sonnent à la fois : le plus récent ; la notification ne se tait que si l\'appli sonne pour cet appel', { timeout: 120_000 }, async () => {
  const { julie, page, fid, tab } = await famille();
  const appel = (id, quand, nom) => s.db.doc(`families/${fid}/calls/${id}`).set({
    callerUid: tab.callsUid, callerName: 'Mamie Emma', calleeUid: null, calleeName: nom, state: 'ringing', offer: null, answer: null,
    createdAt: s.Timestamp.fromMillis(Date.now() - quand), endedAt: null,
  });
  // L'appli est à l'écran, mais l'appel ne lui arrive pas (réseau de l'appli endormi) : la notification doit sonner.
  assert.strictEqual(await sonnezVous(page, fid, 'pas-arrive'), false, 'l\'appli ne sonne pas : elle le dit');
  // zz : resté « sonne » quand la tablette a redémarré ; aa : le SOS de maintenant.
  await appel('zz-ancien', 20_000, null);
  await sonne(julie);
  await appel('aa-sos', 0, 'SOS');
  await page.locator('#incoming .incoming-kind', { hasText: /^SOS$/i }).waitFor({ timeout: 4_000 });
  assert.strictEqual(await sonnezVous(page, fid, 'aa-sos'), true, 'l\'appli sonne : la notification se tait');
  await s.db.doc(`families/${fid}/calls/aa-sos`).update({ state: 'missed' });
  await s.db.doc(`families/${fid}/calls/zz-ancien`).update({ state: 'missed' });
  await page.locator('#incoming').waitFor({ state: 'hidden' });
});

test('appli Android aux notifications coupées : l\'appli ouverte sonne elle-même', { timeout: 120_000 }, async () => {
  const { julie, page, fid, tab, uid } = await famille();
  await page.evaluate(() => {
    localStorage.setItem('papote.natif', 'jeton-natif');
    localStorage.setItem('papote.natifMuet', '1');
    window.__notes = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...a) { if (Math.round(this.frequency.value) === 880) window.__notes += 1; return start.apply(this, a); };
  });
  const mamie = await tablette.ouvrir(fid, tab);
  const cid = await tablette.appeler(mamie, { vers: uid });
  await sonne(julie);
  await page.waitForFunction(() => window.__notes > 0, null, { timeout: 4_000 });
  await tablette.raccrocher(mamie, cid);
  await page.locator('#incoming').waitFor({ state: 'hidden' });
  // L'appli derrière (le téléphone sonne), puis rouverte par son icône : « vous appelle » est là.
  const visible = (v) => page.evaluate((x) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => x }); document.dispatchEvent(new Event('visibilitychange')); }, v);
  await visible('hidden');
  const deux = await tablette.appeler(mamie, { vers: uid });
  await page.waitForFunction(() => document.getElementById('incoming-name').textContent && !document.querySelector('.dialog-back'));
  await page.waitForTimeout(1500);
  assert.ok(await page.locator('#incoming').isHidden(), 'derrière : rien par-dessus l\'écran du téléphone');
  await visible('visible');
  await sonne(julie, 2_000);
  await tablette.raccrocher(mamie, deux);
  await page.locator('#incoming').waitFor({ state: 'hidden' });
});

test('réponse écrite mais réseau qui saute juste après : on parle à Mamie, jamais « Un autre proche a déjà répondu »', { timeout: 120_000 }, async () => {
  const { julie, page, fid, tab } = await famille();
  const mamie = await tablette.ouvrir(fid, tab);
  const cid = await tablette.appeler(mamie, { sos: 1 });
  await sonne(julie);
  // Le serveur enregistre la réponse, le téléphone ne reçoit pas son accord.
  let perdues = 0;
  await page.route(/:commit/, async (route) => {
    if (perdues || !/accepted/.test(route.request().postData() || '')) { await route.continue(); return; }
    perdues += 1;
    await route.fetch();
    await route.abort('connectionreset');
  });
  await page.click('#incoming-answer');
  await tablette.prendreReponse(mamie, cid);
  await page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();
  assert.strictEqual(perdues, 1, 'l\'accord du serveur a bien été perdu');
  await tablette.raccrocher(mamie, cid);
  await page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  julie.erreurs.length = 0;
});

test('SOS pendant la question « Autoriser la caméra » du téléphone : il sonne, et mon appel ne part pas', { timeout: 120_000 }, async () => {
  const { julie, page, fid, tab, uid } = await famille();
  const mamie = await tablette.ouvrir(fid, tab);
  await page.evaluate(() => {
    navigator.permissions.query = async () => ({ state: 'prompt' });
    const vrai = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    let premiere = true;
    navigator.mediaDevices.getUserMedia = async (c) => { if (premiere) { premiere = false; await new Promise((ok) => { window.__camera = ok; }); } return vrai(c); };
  });
  await page.locator(TUILE).click();
  await g.repondre(julie, 'Appeler');
  await page.waitForFunction(() => !!window.__camera);
  const cid = await tablette.appeler(mamie, { sos: 1 });
  await sonne(julie);
  await page.click('#incoming-answer');
  await tablette.prendreReponse(mamie, cid);
  await page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();
  await page.evaluate(() => window.__camera()); // la caméra de mon appel est donnée trop tard
  await page.waitForTimeout(2000);
  assert.ok(await page.locator('#call-timer', { hasText: /0:\d\d/ }).isVisible(), 'toujours en ligne avec Mamie');
  assert.strictEqual((await g.liste(`families/${fid}/calls`)).filter((c) => c.callerUid === uid).length, 0, 'mon appel n\'est pas parti');
  await tablette.raccrocher(mamie, cid);
  await page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
});

// Deux familles sur le même téléphone (01/01) : Mamie Emma est ouverte, Papi Jean appelle.
async function deuxFamilles() {
  const { julie, page, fid, tab, uid } = await famille();
  const chezPapi = await g.familleInstallee(await banc.telephone('Paul'), { email: 'paul@exemple.fr', prenom: 'Paul', nom: 'Papi Jean', genre: 'homme' });
  await s.db.doc(`families/${chezPapi.fid}/members/${uid}`).set({ ...await g.lire(`families/${fid}/members/${uid}`), role: 'famille', status: 'active' });
  const toucher = (suite) => page.evaluate((u) => window.papoteOuvrir(u), `/?${suite}&famille=${chezPapi.fid}`);
  return { julie, page, fid, tab, uid, autre: chezPapi.fid, tabPapi: chezPapi.tab, toucher };
}

test('deux familles : SOS de Papi pris pendant « Appeler Mamie ? », et juste après un appel avec Mamie', { timeout: 150_000 }, async () => {
  const { julie, page, fid, tab, uid, autre, tabPapi, toucher } = await deuxFamilles();
  const papi = await tablette.ouvrir(autre, tabPapi);
  await page.locator(TUILE).click();
  await page.locator(FENETRE, { hasText: 'Appeler Mamie Emma en vidéo ?' }).waitFor();
  const un = await tablette.appeler(papi, { sos: 1 });
  await toucher(`appel=${un}`);
  await tablette.prendreReponse(papi, un);
  await page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();
  assert.strictEqual(await page.locator(FENETRE).count(), 0, 'la question sur Mamie est partie');
  await tablette.raccrocher(papi, un);
  await page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  await papi.arreterRelais();

  // En ligne avec Mamie : rien ne coupe l'appel ; raccroché, celui de Papi est pris.
  await page.evaluate((u) => window.papoteOuvrir(u), `/?voir=photos&famille=${fid}`);
  await page.locator('#family-switch', { hasText: 'Pour Mamie Emma' }).waitFor({ state: 'attached' });
  const mamie = await tablette.ouvrir(fid, tab);
  const cid = await tablette.appeler(mamie, { vers: uid });
  await sonne(julie);
  await page.click('#incoming-answer');
  await tablette.prendreReponse(mamie, cid);
  await page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();
  const deux = await tablette.appeler(papi, { sos: 1 });
  await toucher(`appel=${deux}`);
  await page.waitForTimeout(1000);
  assert.strictEqual((await etatDe(mamie, cid)).state, 'accepted', 'l\'appel avec Mamie continue');
  await page.locator('#call-hangup:not([disabled])').click({ timeout: 6_000 });
  await tablette.prendreReponse(papi, deux);
  await page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();
  await tablette.raccrocher(papi, deux);
  await page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  await mamie.arreterRelais();
  julie.erreurs.length = 0;
});

test('deux familles : « Rappeler Mamie ? » ouverte, puis la notification de Papi : jamais l\'appel de l\'un avec le nom de l\'autre', { timeout: 120_000 }, async () => {
  const { page, fid, toucher } = await deuxFamilles();
  await page.evaluate((u) => window.papoteOuvrir(u), `/?rappeler=1&famille=${fid}`);
  await page.locator(FENETRE, { hasText: 'Rappeler Mamie Emma en vidéo ?' }).waitFor();
  await toucher('rappeler=1');
  await page.locator(FENETRE, { hasText: 'Rappeler Papi Jean' }).waitFor({ timeout: 12_000 });
  assert.strictEqual(await page.locator(FENETRE).count(), 1);
  // Un SOS manqué de Mamie à l'écran : celui de Papi s'ouvre quand même.
  await page.evaluate((u) => window.papoteOuvrir(u), `/?rappeler=1&sos=1&quand=${Date.now() - 400_000}&famille=${fid}`);
  await page.locator(FENETRE, { hasText: 'Mamie Emma a appuyé sur SOS' }).waitFor({ timeout: 12_000 });
  await toucher(`rappeler=1&sos=1&quand=${Date.now() - 300_000}`);
  await page.locator(FENETRE, { hasText: 'Papi Jean a appuyé sur SOS' }).waitFor({ timeout: 12_000 });
  assert.strictEqual(await page.locator(FENETRE).count(), 1);
});
