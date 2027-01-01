// Appels et SOS, 4e passe (01/01) : ce qui restait bloqué ou sans issue une fois l'appel fini, ou en rappelant Mamie
// pendant son SOS. Chaque essai a d'abord été joué sur l'appli d'avant.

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

async function famille(numeroTablette = false, verifier = true) {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie', numeroTablette, verifier });
  const uid = (await g.lire(`families/${fid}`)).createdBy;
  return { julie, page: julie.page, fid, tab, uid };
}
const sosSurLaFiche = async (fid, tab, plus = {}) => s.db.doc(`families/${fid}/members/${tab.tabletUid}`)
  .update({ sos: { debut: Date.now() - 60_000, fin: '', uid: '', nom: '' }, ...plus });

test('deux familles : notification de Papi touchée en plein appel, Mamie raccroche bien plus tard : « Appel terminé » se ferme', { timeout: 120_000 }, async () => {
  const { page, fid, tab, uid } = await famille();
  const chezPapi = await g.familleInstallee(await banc.telephone('Paul'), { email: 'paul@exemple.fr', prenom: 'Paul', nom: 'Papi Jean', genre: 'homme' });
  await s.db.doc(`families/${chezPapi.fid}/members/${uid}`).set({ ...await g.lire(`families/${fid}/members/${uid}`), role: 'famille', status: 'active' });
  const mamie = await tablette.ouvrir(fid, tab);
  await page.locator(TUILE).click();
  await page.locator(`${FENETRE} button:text-is("Appeler")`).click();
  const appel = await g.attendreBase(async () => (await g.liste(`families/${fid}/calls`)).find((c) => c.callerUid === uid), 'appel écrit');
  await tablette.decrocher(mamie, appel.id);
  await page.waitForFunction(() => !document.getElementById('call').classList.contains('sonne'), null, { timeout: 20_000 });
  await page.evaluate((u) => window.papoteOuvrir(u), `/?appel=fini&famille=${chezPapi.fid}`);
  await page.evaluate(() => { const vrai = Date.now; Date.now = () => vrai() + 180_000; }); // trois minutes de plus
  await tablette.raccrocher(mamie, appel.id);
  await page.locator('#call-status', { hasText: 'Appel terminé' }).waitFor();
  await page.locator('#call').waitFor({ state: 'hidden', timeout: 6_000 });
  assert.match(await page.locator('#family-title').innerText().catch(() => '') + await page.locator('#family-switch').innerText(), /Mamie Emma/, 'on reste chez Mamie');
});

test('SOS en cours, la tablette compose déjà (carte SIM) : « Rappeler » compose le numéro, pas « déjà en appel »', { timeout: 120_000 }, async () => {
  const { julie, page, fid, tab } = await famille(true);
  await s.db.doc(`families/${fid}/members/${tab.tabletUid}`).update({ telephone: '06 98 76 54 32' });
  await page.locator('#tile-phone').waitFor({ state: 'visible' });
  const navigations = await g.espionnerNavigation(julie);
  await sosSurLaFiche(fid, tab, { callable: { occupe: true, depuis: s.Timestamp.now() } });
  await page.locator(FENETRE, { hasText: 'a appuyé sur SOS' }).waitFor();
  await page.locator('#tile-phone.tile-occupee').waitFor({ state: 'attached' });
  await g.repondre(julie, 'Rappeler Mamie Emma');
  await page.waitForTimeout(1500);
  assert.strictEqual(navigations.filter((u) => u.startsWith('tel:')).length, 1, `numéro composé une fois ; à l'écran : ${await page.locator('#toast').innerText().catch(() => '')}`);
});

test('proche sans numéro de portable (à l\'étranger) : « Rappeler » un SOS lance l\'appel vidéo, pas la demande de numéro', { timeout: 120_000 }, async () => {
  const { julie, page, fid, tab, uid } = await famille(true);
  await s.db.doc(`families/${fid}/members/${tab.tabletUid}`).update({ telephone: '06 98 76 54 32' });
  await s.db.doc(`families/${fid}/members/${uid}`).update({ telephone: s.FieldValue.delete(), telephoneAVerifier: s.FieldValue.delete(), sansTelephone: true });
  await page.waitForFunction(() => document.getElementById('tile-phone').dataset.sansNumero === '1');
  await sosSurLaFiche(fid, tab);
  await page.locator(FENETRE, { hasText: 'a appuyé sur SOS' }).waitFor();
  await g.repondre(julie, 'Rappeler Mamie Emma');
  await page.locator('#call').waitFor({ state: 'visible', timeout: 6_000 });
  await g.attendreBase(async () => (await g.liste(`families/${fid}/calls`)).find((c) => c.callerUid === uid), 'appel écrit');
  await page.click('#call-hangup');
});

test('« Vidéo » touché juste quand Mamie raccroche : la caméra s\'éteint, sans message d\'erreur', { timeout: 120_000 }, async () => {
  const { julie, page, fid, tab, uid } = await famille();
  const mamie = await tablette.ouvrir(fid, tab);
  const cid = await tablette.appeler(mamie, { vers: uid });
  await sonne(julie);
  await page.click('#incoming-answer');
  await tablette.prendreReponse(mamie, cid);
  await page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();
  await page.evaluate(() => {
    const vrai = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => {
      const flux = await vrai(c);
      if (c.video) { window.__flux = flux; await new Promise((ok) => { window.__donner = ok; }); }
      return flux;
    };
  });
  await page.click('#call-video');
  await page.waitForFunction(() => !!window.__donner);
  await tablette.raccrocher(mamie, cid);
  await page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  await page.evaluate(() => window.__donner());
  await page.waitForTimeout(800);
  assert.deepStrictEqual(await page.evaluate(() => window.__flux.getTracks().map((p) => p.readyState)), ['ended'], 'caméra éteinte');
  assert.strictEqual(await page.locator(FENETRE).count(), 0, 'aucune fenêtre');
});

test('notification du SOS touchée, appli fermée : rien ne s\'ouvre par-dessus « Connexion… »', { timeout: 120_000 }, async () => {
  const { julie, page, fid, tab } = await famille();
  const mamie = await tablette.ouvrir(fid, tab);
  await page.goto(`${banc.origine}/manifest.webmanifest`); // appli fermée
  await julie.context.addInitScript(() => {
    window.__dessus = 0;
    const voir = () => {
      const call = document.getElementById('call');
      if (call && !call.hidden && [...document.querySelectorAll('.dialog-back:not(.closing):not(.sous-appel) .dialog-sos')].length) window.__dessus += 1;
    };
    new MutationObserver(voir).observe(document, { childList: true, subtree: true });
  });
  await sosSurLaFiche(fid, tab);
  const cid = await tablette.appeler(mamie, { sos: 1 });
  await g.ouvrir(julie, `?appel=${cid}&famille=${fid}`);
  await tablette.prendreReponse(mamie, cid);
  await page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();
  assert.strictEqual(await page.evaluate(() => window.__dessus), 0, 'fenêtre SOS par-dessus l\'appel qui se prend');
  await tablette.raccrocher(mamie, cid);
  await page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  julie.erreurs.length = 0;
});

test('notification touchée, l\'appel n\'arrive jamais : la fenêtre du SOS attend, puis s\'ouvre', { timeout: 120_000 }, async () => {
  const { julie, page, fid, tab } = await famille();
  await s.db.doc(`families/${fid}/calls/pour-paul`).set({
    callerUid: tab.callsUid, callerName: 'Mamie Emma', calleeUid: 'paul', calleeName: null, state: 'ringing', offer: null, answer: null,
    createdAt: s.Timestamp.now(), endedAt: null,
  });
  await page.evaluate((u) => window.papoteOuvrir(u), `/?appel=pour-paul&famille=${fid}`);
  await page.locator('#call').waitFor({ state: 'visible' });
  await sosSurLaFiche(fid, tab);
  await page.waitForTimeout(2000);
  assert.strictEqual(await page.locator(FENETRE).count(), 0, 'rien par-dessus « Connexion… »');
  await page.locator(FENETRE, { hasText: 'a appuyé sur SOS' }).waitFor({ timeout: 20_000 });
  assert.ok(await page.locator('#call').isHidden());
  julie.erreurs.length = 0;
});

test('« Je m\'en occupe » sans réponse du serveur, puis un nouveau SOS : le bouton marche pour le nouveau', { timeout: 120_000 }, async () => {
  const { julie, page, fid, tab } = await famille();
  const demandes = [];
  await page.route(/sosJeMenOccupe/, (route) => { if (route.request().method() === 'POST') demandes.push(route.request().postData()); else route.fallback(); });
  await sosSurLaFiche(fid, tab);
  await page.locator('.sos-prendre').click();
  await page.locator('.sos-prendre', { hasText: 'Un instant' }).waitFor();
  await s.db.doc(`families/${fid}/members/${tab.tabletUid}`).update({ 'sos.debut': Date.now() });
  await page.locator('.sos-prendre:not([disabled])', { hasText: 'Je m\'en occupe' }).waitFor();
  await page.waitForTimeout(800); // boutons tout neufs : un double toucher ne compte pas
  await page.click('.sos-prendre');
  await page.locator('.sos-prendre', { hasText: 'Un instant' }).waitFor({ timeout: 2_000 });
  assert.strictEqual(demandes.length, 2);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  julie.erreurs.length = 0;
});

test('appli Android : la réponse a raté dans son écran d\'appel, Mamie sonne encore : « vous appelle » au retour', { timeout: 120_000 }, async () => {
  const julie = await banc.telephone('Julie');
  const { page } = julie;
  await g.ouvrirParApp(julie, '?quitter=1&cle=c1e5ecrete');
  const jeton = page.waitForResponse((r) => r.url().includes('jetonAppelNatif'), { timeout: 60_000 });
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await jeton;
  const mamie = await tablette.ouvrir(fid, tab);
  const demandes = await g.espionnerNavigation(julie);
  const visible = (v) => page.evaluate((x) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => x }); document.dispatchEvent(new Event('visibilitychange')); }, v);
  const cid = await tablette.appeler(mamie, { sos: 1 });
  await sonne(julie);
  await page.click('#incoming-answer');
  for (let i = 0; i < 50 && !demandes.length; i++) await page.waitForTimeout(100);
  assert.ok(demandes.some((u) => u.startsWith('intent://appel?')), 'passé à l\'écran d\'appel Android');
  await visible('hidden');
  await page.waitForTimeout(500);
  assert.ok(await page.locator('#incoming').isHidden());
  await visible('visible');
  await sonne(julie, 2_000);
  await tablette.raccrocher(mamie, cid);
  await page.locator('#incoming').waitFor({ state: 'hidden' });
});
