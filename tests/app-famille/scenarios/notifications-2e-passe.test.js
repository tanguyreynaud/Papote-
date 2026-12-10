// 2e passe notifications des proches (10/12) : un proche de deux familles sonne pour les deux tablettes, même s'il a
// autorisé les notifications depuis l'une seulement ; notifications réautorisées dans les réglages du téléphone : au
// retour dans l'appli, la carte suit et le téléphone sonne, sans fermer l'appli.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

const JETON = 'fJetonIphone2:APA91b' + 'J'.repeat(140);
const uidDe = async (fid, email) => (await g.liste(`families/${fid}/members`)).find((m) => m.email === email).id;

async function deuxFamilles(julie) {
  const { fid: emma } = await g.familleInstallee(julie, { email: 'julie2@exemple.fr', prenom: 'Julie' });
  await g.ouvrirProfil(julie);
  await julie.page.click('#view-profile [data-action="other-family"]');
  await g.attendreVue(julie, 'view-join');
  const tab2 = await g.tabletteAllumee({ commande: { email: 'julie2@exemple.fr' } });
  const jean = await g.installer(julie, tab2, { nom: 'Papi Jean' });
  await g.fermerAccueil(julie);
  return { emma, jean };
}

test('Appli iPhone, deux familles : notifications réautorisées dans les Réglages, le jeton va dans les deux', async () => {
  const julie = await banc.telephone('Julie');
  const { emma, jean } = await deuxFamilles(julie);
  const uid = await uidDe(emma, 'julie2@exemple.fr');

  // L'appli iPhone, notifications coupées dans les Réglages d'iOS.
  await julie.context.addInitScript(() => {
    window.PapoteiOS = { jeton: '', notifs: 'refusees', version: '1.0' };
    Object.defineProperty(navigator, 'standalone', { get: () => true, configurable: true });
    window.webkit = { messageHandlers: { papote: { postMessage: () => {} } } };
  });
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);

  // Julie les rallume dans les Réglages et revient : l'appli redonne son état (Notifications.swift).
  await julie.page.evaluate((jeton) => {
    Object.assign(window.PapoteiOS, { notifs: 'autorisees', jeton });
    window.dispatchEvent(new CustomEvent('papote-ios', { detail: { ...window.PapoteiOS } }));
  }, JETON);
  for (const fid of [emma, jean]) {
    await g.attendreBase(async () => {
      const d = await banc.s.db.doc(`families/${fid}/members/${uid}/private/push`).get();
      return d.exists && (d.get('ios') || []).includes(JETON);
    }, `jeton de l'iPhone rangé dans la famille ${fid === emma ? 'de Mamie Emma' : 'de Papi Jean'}`);
  }
});

test('Navigateur : notifications autorisées dans les réglages pendant que l\'appli est derrière, la carte suit au retour', async () => {
  const julie = await banc.telephone('Julie');
  await julie.context.addInitScript(() => {
    window.__perm = 'denied';
    // Le WebKit de Playwright n'a pas de notifications ; Safari d'iPhone les a depuis iOS 16.4 (Papote sur l'écran
    // d'accueil) : on lui en donne, réduites à ce que lit Papote, pour jouer ce même retour des réglages.
    if (!('Notification' in window)) window.Notification = function Notification() {};
    if ('Notification' in window) Object.defineProperty(Notification, 'permission', { get: () => window.__perm, configurable: true });
  });
  await g.familleInstallee(julie, { email: 'julie3@exemple.fr', prenom: 'Julie' });
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  await g.ouvrirProfil(julie);
  const texte = () => julie.page.locator('#phone-push-text').textContent();
  assert.match(await texte(), /Non autorisées/);

  // Réglages du téléphone, puis retour dans Papote.
  await julie.page.evaluate(() => { window.__perm = 'granted'; document.dispatchEvent(new Event('visibilitychange')); });
  await julie.page.waitForFunction(() => !/Non autorisées/.test(document.getElementById('phone-push-text').textContent), null, { timeout: 5000 });
  assert.match(await texte(), /sonne|notification vous prévient/);
  assert.strictEqual(await julie.page.locator('#phone-push').isChecked(), true);
});
