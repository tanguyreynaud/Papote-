// Deux familles sur le même téléphone (01/01) : Paul, chez Mamie Emma et chez Papi Jean, passe de l'une à l'autre au
// milieu de ce qu'il fait. Rien ne part chez l'autre, rien n'est perdu, et l'appli reste sur la famille qu'il regarde.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;
banc.brancher();

const RESEAU = /ERR_|net::|WebChannel|Could not reach|permission|insufficient|Essai de sonnerie|E-mail d'invitation|Failed to load/i;
const fenetre = (t) => t.page.locator('.dialog-back:not(.closing) .dialog');
const toucherNotification = (t, url) => t.page.evaluate((u) => {
  navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'appel-ouvert', url: u } }));
}, url);
const chez = (t, nom) => t.page.locator('#family-switch', { hasText: `Pour ${nom}` }).waitFor({ state: 'attached', timeout: 20_000 });

async function paulDansDeuxFamilles() {
  const julie = await banc.telephone('Julie');
  const { fid: emma, tab: tabEmma } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  const { fid: jean, tab: tabJean } = await g.familleInstallee(paul, { email: 'paul@exemple.fr', prenom: 'Paul', nom: 'Papi Jean', genre: 'homme' });
  const { id: uid, ...champs } = (await g.liste(`families/${jean}/members`)).find((m) => m.email === 'paul@exemple.fr');
  await s.db.doc(`families/${emma}/members/${uid}`).set(champs);
  await s.db.doc(`families/${emma}`).update({ admins: [uid] });
  banc.tolerer(paul, RESEAU);
  const sur = async (fid, nom) => {
    await toucherNotification(paul, `/?famille=${fid}`);
    await chez(paul, nom);
    await g.attendreVue(paul, 'view-home');
    await g.fermerAccueil(paul);
  };
  const versEmma = () => sur(emma, 'Mamie Emma');
  const versJean = () => sur(jean, 'Papi Jean');
  await versEmma();
  return { paul, uid, emma, jean, tabEmma, tabJean, versEmma, versJean };
}

test('Deux onglets, une famille chacun : l\'onglet rechargé reste sur la sienne', async () => {
  const { paul, jean } = await paulDansDeuxFamilles();
  const autre = await paul.context.newPage();
  await autre.goto(`${banc.origine}/?famille=${jean}`);
  await autre.locator('#family-switch', { hasText: 'Pour Papi Jean' }).waitFor({ state: 'attached' });
  await paul.page.reload();
  await g.attendreVue(paul, 'view-home');
  assert.match(await paul.page.locator('#family-switch').textContent(), /Mamie Emma/);
  await autre.close();
  // Appli fermée puis rouverte (nouvel onglet) : la dernière famille ouverte.
  const neuve = await paul.context.newPage();
  await neuve.goto(banc.origine);
  await neuve.locator('#family-switch', { hasText: 'Pour Mamie Emma' }).waitFor({ state: 'attached' });
  await neuve.close();
});

test('Rappel et message commencés dans chaque famille : tous retrouvés, même l\'appli rouverte', async () => {
  const { paul, versEmma, versJean } = await paulDansDeuxFamilles();
  const p = paul.page;
  const commencer = async (rappel, message) => {
    await g.ouvrirTuile(paul, 'messages');
    await p.fill('#message-text', message);
    await g.retourAccueil(paul);
    await g.ouvrirTuile(paul, 'agenda');
    await p.click('#add-reminder');
    await p.fill('#rem-title', rappel);
  };
  await commencer('Kiné d\'Emma', 'Pour Emma');
  await versJean(); // notification touchée, la fenêtre du rappel encore ouverte
  assert.strictEqual(await p.locator('#sheet-reminder').isVisible(), false);
  await commencer('Dentiste de Jean', 'Pour Jean');
  await versEmma();
  const trouve = {};
  const lire = async (nom) => {
    await g.ouvrirTuile(paul, 'messages');
    const message = await p.inputValue('#message-text');
    await g.retourAccueil(paul);
    await g.ouvrirTuile(paul, 'agenda');
    if (!await p.locator('#sheet-reminder').isVisible()) await p.click('#add-reminder');
    trouve[nom] = [await p.inputValue('#rem-title'), message];
    await p.reload(); // appli fermée par le téléphone
    await g.attendreVue(paul, 'view-home').catch(() => {});
    await p.goto(banc.origine);
    await p.waitForTimeout(1500);
    if (await p.locator('#sheet-reminder').isVisible()) { await p.keyboard.press('Escape'); await p.waitForTimeout(500); }
  };
  await p.reload();
  await chez(paul, 'Mamie Emma');
  await p.waitForTimeout(1500);
  await versJean();
  await lire('jean');
  await versEmma();
  await lire('emma');
  assert.deepStrictEqual(trouve, { jean: ['Dentiste de Jean', 'Pour Jean'], emma: ['Kiné d\'Emma', 'Pour Emma'] });
});

test('Notification de l\'autre famille touchée pendant que Papote s\'ouvre : elle est suivie', async () => {
  const { paul, jean } = await paulDansDeuxFamilles();
  const r = banc.retenue();
  const tenir = (route) => r.tenir(route);
  await paul.context.route(/google\.firestore\.v1\.Firestore/, tenir);
  await paul.page.reload({ waitUntil: 'domcontentloaded' });
  await paul.page.waitForTimeout(2500);
  assert.strictEqual(await paul.page.locator('#loading').isVisible(), true);
  await toucherNotification(paul, `/?famille=${jean}&voir=messages`);
  r.lacher();
  await paul.context.unroute(/google\.firestore\.v1\.Firestore/, tenir).catch(() => {});
  await chez(paul, 'Papi Jean');
  await g.attendreVue(paul, 'view-messages');
  banc.tolerer(paul, /Could not reach Cloud Firestore/); // la base retenue exprès : WebKit le dit, Chromium non
});

test('Appel en attente pour Mamie Emma, puis Papi Jean ouvert : Papi Jean n\'est jamais appelé', async () => {
  const { paul, emma, jean, versJean } = await paulDansDeuxFamilles();
  const tablette = async (fid, quand) => {
    for (const m of (await g.liste(`families/${fid}/members`)).filter((x) => x.role === 'tablette')) {
      await s.db.doc(`families/${fid}/members/${m.id}`).update({ lastOnline: s.Timestamp.fromMillis(quand) });
    }
  };
  await tablette(emma, Date.now() - 3 * 86_400_000);
  await tablette(jean, Date.now());
  await paul.page.goto(`${banc.origine}/?appeler=video&famille=${emma}`);
  await chez(paul, 'Mamie Emma');
  await paul.page.locator('#tile-call.tile-off').waitFor({ timeout: 10_000 });
  await versJean();
  assert.strictEqual(await paul.page.locator('#tile-call.tile-off').count(), 0);
  await paul.page.waitForTimeout(3000);
  const appels = { emma: (await g.liste(`families/${emma}/calls`)).length, jean: (await g.liste(`families/${jean}/calls`)).length };
  assert.deepStrictEqual({ ...appels, ecran: await paul.page.locator('#call').isVisible() }, { emma: 0, jean: 0, ecran: false });
});

test('Assistant ouvert chez Mamie Emma, notification de Papi Jean touchée : la bulle se ferme, les photos de Jean sont là', async () => {
  const { paul, jean } = await paulDansDeuxFamilles();
  const p = paul.page;
  // La vraie bulle du site (elle se croit dans l'appli).
  const code = fs.readFileSync(path.join(process.env.PAPOTE_FONCTIONS || path.join(__dirname, '../.fonctions/functions'), '../vitrine/chat-support.js'), 'utf8').replace("'app.mapapote.fr']", "'app.mapapote.fr', 'localhost']");
  await paul.context.route('https://mapapote.fr/chat-support.js', (r) => r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript' }, body: code }));
  await p.reload();
  await g.attendreVue(paul, 'view-home');
  await p.waitForFunction(() => !!window.papoteChat, null, { timeout: 15_000 });
  await p.evaluate(() => window.papoteChat.ouvrir());
  await toucherNotification(paul, `/?famille=${jean}&voir=photos`);
  await chez(paul, 'Papi Jean');
  await g.attendreVue(paul, 'view-photos');
  assert.strictEqual(await p.evaluate(() => window.papoteChat.estOuvert()), false);
});

test('« Tester la sonnerie » touché chez Mamie Emma, puis Papi Jean ouvert : le bouton resert', async (t) => {
  // Notifications acceptées, mais la réponse de Google traîne. Posé avant la 1re page : WebKit reprend au rechargement le
  // script déjà lu, une fausse version donnée ensuite n'y sert à rien (banc.js, « absents »).
  const sdk = banc.fichiersSdk;
  const avant = sdk['firebase-messaging.js'];
  t.after(() => { sdk['firebase-messaging.js'] = avant; });
  sdk['firebase-messaging.js'] = `export async function isSupported() { return 'Notification' in window && Notification.permission === 'granted'; }
      export function getMessaging() { return {}; }
      export async function getToken() { await new Promise((r) => setTimeout(r, 6000)); throw new Error('push service error'); }`;
  const { paul, versEmma, versJean } = await paulDansDeuxFamilles();
  const p = paul.page;
  await paul.context.addInitScript((WK) => {
    if (!('Notification' in window)) window.Notification = function Notification() {};
    Object.defineProperty(Notification, 'permission', { get: () => 'granted', configurable: true });
    // Playwright refuse le service worker sous WebKit : l'essai de sonnerie s'arrêtait avant la réponse lente.
    if (WK) navigator.serviceWorker.register = async () => ({});
  }, banc.WEBKIT);
  await p.reload();
  await versEmma();
  await g.ouvrirProfil(paul);
  await p.click('#phone-essai-btn');
  await p.locator('#phone-essai-btn[aria-busy]').waitFor();
  await versJean();
  await p.waitForTimeout(8000);
  await g.ouvrirProfil(paul);
  assert.strictEqual(await p.locator('#phone-essai-btn').isEnabled(), true);
});
