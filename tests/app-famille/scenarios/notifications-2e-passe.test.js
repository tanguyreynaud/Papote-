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

// Tanguy 17/12 (Pixel 9a, Papote installée) : Chrome disait « autorisées », Android avait coupé celles de l'appli,
// l'accueil ne montrait rien et rien n'avait jamais été demandé. Maintenant : à l'ouverture, l'essai part tout seul
// (une fois par jour), la carte reste en haut de l'accueil, rien reçu → « Ce téléphone ne sonne pas », touchée → la
// marche à suivre avec Réessayer ; la notification touchée (?sonnerie=ok) → « C'est bon » et la carte s'en va.
test('Accueil, notifications autorisées mais pas vérifiées : essai automatique, carte « ne sonne pas », marche à suivre, puis « C\'est bon »', async () => {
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
  await julie.page.evaluate(() => localStorage.removeItem('papote.essaiAuto'));
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  const carte = julie.page.locator('#push-nudge');
  await carte.waitFor({ state: 'visible', timeout: 15_000 });
  // Sur le banc, pas de service de notifications : l'essai ne trouve pas de jeton, rien n'arrivera.
  await julie.page.waitForFunction(() => document.getElementById('push-nudge').dataset.etat === 'muet', null, { timeout: 20_000 });
  assert.match(await carte.innerText(), /Ce téléphone ne sonne pas/);
  assert.match(await carte.innerText(), /Les appels de Mamie Emma n'arrivent pas\. Touchez ici pour régler\./);
  const jour = await julie.page.evaluate(() => localStorage.getItem('papote.essaiAuto'));
  assert.strictEqual(jour, await julie.page.evaluate(() => new Date().toLocaleDateString('fr-CA')), 'essai du jour noté');

  await carte.click();
  const fenetre = julie.page.locator('.dialog-back:not(.closing) .dialog');
  await fenetre.waitFor({ state: 'visible', timeout: 3000 });
  const texte = await fenetre.innerText();
  assert.match(texte, /Faire sonner ce téléphone/);
  assert.match(texte, /ne sont pas autorisées sur ce téléphone/);
  assert.match(texte, /Puis touchez «\s?Réessayer\s?»/u);
  assert.doesNotMatch(texte, /refus|bloqu/i, 'jamais « refusé » ni « bloqué »');
  await julie.page.waitForTimeout(600);
  await fenetre.getByRole('button', { name: 'Fermer' }).click();

  // Rouverte le même jour : pas de nouvel essai automatique, la carte est toujours là.
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  await carte.waitFor({ state: 'visible', timeout: 15_000 });
  await julie.page.waitForTimeout(1500);
  assert.strictEqual(await carte.getAttribute('data-etat'), 'muet');

  // La notification d'essai touchée, appli fermée : Papote s'ouvre sur l'accueil, « C'est bon », la carte s'en va.
  await julie.page.goto(`${new URL(julie.page.url()).origin}/?sonnerie=ok`);
  await g.attendreVue(julie, 'view-home', 30_000);
  await g.toast(julie, 'C\'est bon : ce téléphone sonne quand Mamie Emma appelle.');
  await julie.page.waitForFunction(() => document.getElementById('push-nudge').hidden);
});
