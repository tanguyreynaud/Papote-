// Un appel passe avant tout, même avec une 2e famille en route (relecture du 30/12) : l'invitation d'une autre famille,
// la page où l'on est ou une liste de familles lue trop tôt laissaient la tablette sonner sans réponse.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');
const tablette = require('../tablette');

banc.brancher();

const JULIE = 'julie@exemple.fr';
async function julieEtMamie() {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: JULIE, prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === JULIE).id;
  const mamie = await tablette.ouvrir(fid, tab);
  return { julie, fid, uid, mamie };
}
// Une autre famille invite Julie par e-mail ; elle n'a pas encore répondu.
async function inviterAilleurs() {
  await banc.s.db.doc('families/autreFamille').set({ name: 'Papi Jean', createdBy: 'paul', code: 'ZZZZYYYY' });
  await banc.s.db.doc(`families/autreFamille/invitations/${JULIE}`)
    .set({ email: JULIE, fid: 'autreFamille', familyName: 'Papi Jean', invitedBy: 'Paul', createdAt: new Date() });
}
async function enLigne(t, mamie, cid) {
  await tablette.prendreReponse(mamie, cid);
  await t.page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor({ timeout: 20_000 });
}
// Le message du service worker quand la notification est touchée, l'appli déjà ouverte (web/sw.js).
const toucherNotification = (t, url) => t.page.evaluate((u) => {
  navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'appel-ouvert', url: u } }));
}, url);

test('invitation d\'une autre famille en attente : la notification d\'appel répond quand même, l\'invitation revient après', async () => {
  const { julie, fid, uid, mamie } = await julieEtMamie();
  await inviterAilleurs();
  await julie.page.goto(`${banc.origine}/manifest.webmanifest`); // appli fermée
  const cid = await tablette.appeler(mamie, { vers: uid });
  await g.ouvrir(julie, `?appel=${cid}&famille=${fid}`);
  await enLigne(julie, mamie, cid);
  await tablette.raccrocher(mamie, cid);
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  assert.strictEqual(await g.vue(julie), 'view-home');
  await g.ouvrir(julie);
  await g.attendreVue(julie, 'view-invited');

  // L'appli restée sur la page d'invitation : la notification touchée prend l'appel aussi.
  const cid2 = await tablette.appeler(mamie, { vers: uid });
  await toucherNotification(julie, `/?appel=${cid2}&famille=${fid}`);
  await enLigne(julie, mamie, cid2);
  await julie.page.click('#call-hangup');
  await mamie.arreterRelais();
});

test('écran d\'appel de l\'appli Android : l\'invitation d\'une autre famille ne le bloque pas', async () => {
  const { fid, uid, mamie } = await julieEtMamie();
  await inviterAilleurs();
  const jeton = await banc.admin.auth().createCustomToken(uid);
  const natif = await banc.telephone('Appel Android');
  await natif.context.addInitScript(() => { window.PapoteNatif = { etat() {}, fin() {} }; });
  const cid = await tablette.appeler(mamie, { vers: uid });
  await g.ouvrir(natif, `?famille=${fid}&appel=${cid}#connexion=${encodeURIComponent(jeton)}`);
  await enLigne(natif, mamie, cid);
  await tablette.raccrocher(mamie, cid);
  await mamie.arreterRelais();
});

test('acceptée dans une 2e famille pendant que l\'appli est ouverte : l\'appel de cette famille est pris', async () => {
  const { julie, fid, uid, mamie } = await julieEtMamie();
  const chezPapi = await g.familleInstallee(await banc.telephone('Paul'), { email: 'paul@exemple.fr', prenom: 'Paul' });
  const fiche = await g.lire(`families/${fid}/members/${uid}`);
  await banc.s.db.doc(`families/${chezPapi.fid}/members/${uid}`).set({ ...fiche, role: 'famille', status: 'active' });
  // Toutes les notifications de l'appli Android et iPhone s'ouvrent sans recharger la page (un appel en cours tenait).
  for (const lien of ['voir=photos&post=abc123', 'rappeler=1&sos=1&quand=1767100000000']) {
    assert.strictEqual(await julie.page.evaluate((u) => window.papoteOuvrir(u), `/?famille=${fid}&${lien}`), true, lien);
  }
  await julie.page.keyboard.press('Escape');
  const papi = await tablette.ouvrir(chezPapi.fid, chezPapi.tab);
  const cid = await tablette.appeler(papi, { vers: uid });
  await julie.page.evaluate((u) => window.papoteOuvrir(u), `/?appel=${cid}&famille=${chezPapi.fid}`);
  await enLigne(julie, papi, cid);
  await julie.page.click('#call-hangup');
  await papi.arreterRelais();
  await mamie.arreterRelais?.();
});

test('code d\'une autre famille retapé alors que la demande attend déjà : la demande est redite, pas une panne', async () => {
  const { julie } = await julieEtMamie();
  const paul = await banc.telephone('Paul');
  const chezPapi = await g.familleInstallee(paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  const { code } = await g.lire(`families/${chezPapi.fid}`);
  for (let i = 0; i < 2; i++) {
    await g.ouvrir(julie);
    await g.attendreVue(julie, 'view-home');
    await julie.page.evaluate(() => document.querySelector('[data-action="other-family"]').click());
    await g.attendreVue(julie, 'view-join');
    await julie.page.fill('#join-code', code);
    await julie.page.click('#form-join button[type=submit]');
    await g.attendreVue(julie, 'view-home');
    assert.strictEqual((await g.liste(`families/${chezPapi.fid}/members`)).find((m) => m.email === JULIE).status, 'pending');
  }
});

test('notification touchée pendant un appel : l\'appel continue, son écran ne repasse pas sur « Connexion »', async () => {
  const { julie, fid, uid, mamie } = await julieEtMamie();
  const cid = await tablette.appeler(mamie, { vers: uid });
  await toucherNotification(julie, `/?appel=${cid}&famille=${fid}`);
  await enLigne(julie, mamie, cid);
  const audio = await julie.page.locator('#call').evaluate((e) => e.classList.contains('audio'));
  // La même notification, restée en haut de l'écran, puis celle d'une autre famille.
  for (const url of [`/?appel=${cid}&famille=${fid}`, '/?voir=photos&famille=autreFamille']) {
    await toucherNotification(julie, url);
    await julie.page.waitForTimeout(500);
    assert.match(await julie.page.locator('#call-timer').innerText(), /0:\d\d/);
    assert.strictEqual(await julie.page.locator('#call').evaluate((e) => e.classList.contains('audio')), audio);
    assert.doesNotMatch(await julie.page.locator('#call').innerText(), /Connexion/);
    assert.strictEqual(await julie.page.evaluate(() => localStorage.getItem('papote.familyId') !== 'autreFamille'), true);
  }
  await julie.page.click('#call-hangup');
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  await mamie.arreterRelais();
});
