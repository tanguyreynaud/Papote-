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
  // Tanguy, 11/12 : autorisées pour le navigateur ne prouve pas que le téléphone sonne (Papote installée peut être bloquée
  // dans les réglages d'Android) ; la carte ne le promet qu'après un essai reçu et touché sur ce téléphone.
  assert.match(await texte(), /^Pas encore vérifié sur ce téléphone\.$/);
  assert.strictEqual(await julie.page.locator('#phone-push').isChecked(), true);
});

// Tanguy, 11/12 : Papote installée sur Android, notifications bloquées dans les réglages d'Android mais autorisées pour
// Chrome. La page les lisait « autorisées », Réglages disait « Votre téléphone sonne quand Mamie Emma appelle », et rien ne
// sonnait. Maintenant : « Pas encore vérifié » et « Tester la sonnerie » tant qu'une notification d'essai n'a pas été
// touchée sur ce téléphone ; l'essai qui ne peut pas partir le dit calmement, avec Réessayer ; la notification touchée
// (?sonnerie=ok, web/sw.js) donne « Vérifié », qui tient 30 jours.
test('Navigateur, notifications autorisées : « Pas encore vérifié » et « Tester la sonnerie » jusqu\'à l\'essai touché, puis « Vérifié »', async () => {
  const julie = await banc.telephone('Julie');
  await julie.context.addInitScript(() => {
    if (!('Notification' in window)) window.Notification = function Notification() {};
    Object.defineProperty(Notification, 'permission', { get: () => 'granted', configurable: true });
    // Essai automatique de l'accueil déjà fait aujourd'hui (Tanguy 17/12) : ici, on essaie depuis Réglages.
    localStorage.setItem('papote.essaiAuto', new Date().toLocaleDateString('fr-CA'));
  });
  await g.familleInstallee(julie, { email: 'julie4@exemple.fr', prenom: 'Julie' });
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  await g.ouvrirProfil(julie);
  const texte = () => julie.page.locator('#phone-push-text').textContent();
  await julie.page.waitForFunction(() => /vérifié/i.test(document.getElementById('phone-push-text').textContent), null, { timeout: 5000 });
  assert.strictEqual(await texte(), 'Pas encore vérifié sur ce téléphone.');
  assert.doesNotMatch(await texte(), /sonne quand/);
  const bouton = julie.page.locator('#phone-essai-btn');
  assert.strictEqual(await bouton.isVisible(), true);
  assert.strictEqual(await bouton.textContent(), 'Tester la sonnerie');

  // Sur le banc, pas de service de notifications : l'essai ne part pas, la carte le dit et propose Réessayer.
  await bouton.scrollIntoViewIfNeeded();
  await bouton.click();
  const aide = julie.page.locator('#phone-essai-aide');
  await aide.waitFor({ state: 'visible', timeout: 20_000 });
  await julie.page.waitForFunction(() => /Réessayer/.test(document.getElementById('phone-essai-aide').textContent), null, { timeout: 20_000 });
  assert.match(await aide.textContent(), /Réessayer\.$/);
  assert.strictEqual(await bouton.textContent(), 'Réessayer');
  assert.strictEqual(await bouton.isEnabled(), true);

  // La notification d'essai touchée, appli fermée : elle rouvre Papote sur Réglages avec ?sonnerie=ok.
  await julie.page.goto(`${new URL(julie.page.url()).origin}/?reglages=1&sonnerie=ok`);
  await g.attendreVue(julie, 'view-profile', 30_000);
  await julie.page.waitForFunction(() => /^Vérifié/.test(document.getElementById('phone-push-text').textContent), null, { timeout: 5000 });
  // (iPhone : « une notification vous prévient », comme avant)
  assert.match(await texte(), /^Vérifié : (votre téléphone sonne|une notification vous prévient) quand Mamie Emma appelle\./);
  assert.strictEqual(await julie.page.locator('#phone-essai').isVisible(), false);
  assert.doesNotMatch(julie.page.url(), /sonnerie=ok/);

  // Vérifié il y a plus de 30 jours : la carte redemande un essai.
  await julie.page.evaluate(() => localStorage.setItem('papote.notifVerifiee', String(Date.now() - 31 * 24 * 3600_000)));
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  await g.ouvrirProfil(julie);
  await julie.page.waitForFunction(() => /vérifié/i.test(document.getElementById('phone-push-text').textContent), null, { timeout: 5000 });
  assert.strictEqual(await texte(), 'Pas encore vérifié sur ce téléphone.');
});

// Tanguy 17/12 (Pixel 9a, Papote installée) : Chrome disait « autorisées », Android avait coupé celles de l'appli.
// Depuis le 23/12 (« ça pollue plus qu'autre chose ») : ni carte sur l'accueil ni essai envoyé tout seul à l'ouverture.
// Réglages > Ce téléphone dit « Pas encore vérifié » et propose l'essai ; la notification d'essai touchée (?sonnerie=ok)
// → « C'est bon ».
test('Notifications autorisées mais pas vérifiées : rien sur l\'accueil, aucun essai tout seul ; Réglages propose l\'essai, puis « C\'est bon »', async () => {
  const julie = await banc.telephone('Julie');
  // Navigateur qui sait recevoir des notifications, mais dont le service ne donne pas de jeton (rien n'arrivera).
  await julie.context.route('https://www.gstatic.com/firebasejs/12.19.0/firebase-messaging.js', (route) => route.fulfill({
    status: 200,
    headers: { 'content-type': 'text/javascript; charset=utf-8', 'access-control-allow-origin': '*' },
    body: `export async function isSupported() { return true; }
      export function getMessaging() { return {}; }
      export async function getToken() { throw new Error('push service error'); }`,
  }));
  await julie.context.addInitScript(() => {
    if (!('Notification' in window)) window.Notification = function Notification() {};
    Object.defineProperty(Notification, 'permission', { get: () => 'granted', configurable: true });
  });
  await g.familleInstallee(julie, { email: 'julie5@exemple.fr', prenom: 'Julie' });
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  await julie.page.waitForTimeout(2500);
  assert.strictEqual(await julie.page.locator('#push-nudge, #notifs-nudge').count(), 0, 'aucune carte des notifications');
  assert.strictEqual(g.nbAppels('essaiSonnerie'), 0, 'aucun essai envoyé tout seul');
  assert.strictEqual(await g.fenetresOuvertes(julie), 0, 'aucune fenêtre');

  await g.ouvrirProfil(julie);
  assert.match(await julie.page.locator('#phone-push-text').innerText(), /Pas encore vérifié sur ce téléphone/);
  await julie.page.locator('#phone-essai-btn').waitFor({ state: 'visible' });

  // La notification d'essai touchée, appli fermée : Papote s'ouvre sur l'accueil, « C'est bon ».
  await julie.page.goto(`${new URL(julie.page.url()).origin}/?sonnerie=ok`);
  await g.attendreVue(julie, 'view-home', 30_000);
  await g.toast(julie, 'C\'est bon : ce téléphone sonne quand Mamie Emma appelle.');
  await g.ouvrirProfil(julie);
  await julie.page.locator('#phone-essai').waitFor({ state: 'hidden' });
});

// 24/12 (relecture « vies entières ») : appli déjà ouverte sur une autre page que l'accueil, le toucher d'une
// notification qui vise un écran ne menait nulle part. Ce que fait web/sw.js (notificationclick) : un message
// « appel-ouvert » avec l'adresse.
const toucherNotification = (t, suite) => t.page.evaluate((url) => navigator.serviceWorker.dispatchEvent(
  new MessageEvent('message', { data: { type: 'appel-ouvert', url } })), `${banc.origine}/${suite}`);

test('Appli ouverte sur Messages ou Photos, notification touchée : son écran s\'ouvre ; un envoi commencé reste là, un réglage modifié demande d\'abord', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  const membres = `?famille=${fid}&voir=membres`;
  // Depuis Messages, un message commencé : La famille s'ouvre, puis Retour ramène à l'accueil et le texte est gardé.
  await g.ouvrirTuile(julie, 'messages');
  await p.fill('#message-text', 'Je passe te voir');
  await toucherNotification(julie, membres);
  await g.attendreVue(julie, 'view-settings');
  await p.waitForTimeout(1000);
  await p.goBack();
  await g.attendreVue(julie, 'view-home');
  await g.ouvrirTuile(julie, 'messages');
  assert.strictEqual(await p.inputValue('#message-text'), 'Je passe te voir', 'le message commencé est gardé');
  await g.retourAccueil(julie);

  // Une photo choisie, pas encore envoyée : la fenêtre reste, la photo aussi.
  await g.ouvrirTuile(julie, 'photos');
  await p.click('.fab[data-add="photo"]');
  await p.locator('#sheet-post').waitFor({ state: 'visible' });
  await p.setInputFiles('#in-photo-gallery', await g.photo({ texte: 'Commencée' }));
  await p.locator('#previews img').first().waitFor();
  await toucherNotification(julie, membres);
  await p.waitForTimeout(1500);
  assert.ok(await p.locator('#sheet-post').isVisible(), 'l\'envoi commencé reste à l\'écran');
  assert.strictEqual(await p.locator('#view-settings').isVisible(), false, 'on ne quitte pas l\'envoi');
  await p.goBack();
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  // La fenêtre fermée : depuis Photos, la notification mène à son écran.
  await toucherNotification(julie, membres);
  await g.attendreVue(julie, 'view-settings');
  await p.waitForTimeout(1000);

  // Un réglage modifié : la question habituelle d'abord.
  await p.goBack();
  await g.attendreVue(julie, 'view-home');
  await p.click('#nav-reglages');
  await p.locator('#family-name-card h2').click();
  await p.locator('#form-family-name').waitFor();
  await p.fill('#family-name', 'Mamie Rose');
  await toucherNotification(julie, `?famille=${fid}&voir=messages`);
  await p.locator('.dialog-enregistrer').waitFor();
  assert.strictEqual(await p.inputValue('#family-name'), 'Mamie Rose', 'rien n\'est perdu');
  await p.locator('.dialog-enregistrer').getByText('Ne pas enregistrer').click();
  await g.attendreVue(julie, 'view-messages');
});
