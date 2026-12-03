// Lien de connexion envoyé par Papote, en français (Tanguy 20/11 : l'e-mail anglais de Firebase était « moche et pas
// travaillé »). L'appli appelle la fonction lienConnexion (functions/connexion.js) au lieu de sendSignInLinkToEmail :
// un seul e-mail même après un double appui, le lien de l'e-mail connecte ; trop de demandes : message clair ; serveur
// injoignable : message clair, jamais d'e-mail anglais en secours, et « Recevoir le lien » marche au nouvel essai.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();
const { s } = banc;

const mailsA = (email) => s.boite.filter((m) => m.a === email);
const appelsLien = () => banc.appels.filter((a) => a.nom === 'lienConnexion');

async function attendre(f, delai = 10_000) {
  const fin = Date.now() + delai;
  while (!(await f())) {
    if (Date.now() > fin) throw new Error('attente trop longue');
    await new Promise((r) => setTimeout(r, 100));
  }
}

test('double appui sur « Recevoir le lien » : un seul e-mail, en français, et son lien connecte', async () => {
  const julie = await banc.telephone('Julie');
  await g.ouvrir(julie);
  await g.attendreVue(julie, 'view-login');
  await julie.page.fill('#login-email', 'julie@exemple.fr');
  await julie.page.locator('#btn-email').dblclick();
  await julie.page.locator('#email-sent').waitFor({ state: 'visible' });
  assert.match(await julie.page.locator('#email-sent').innerText(), /Lien envoyé à julie@exemple\.fr/);
  await s.calme();
  assert.strictEqual(appelsLien().length, 1, 'une seule demande');
  assert.deepStrictEqual(appelsLien()[0].data, { email: 'julie@exemple.fr', retour: `${banc.origine}/?lien=1` });
  const mails = mailsA('julie@exemple.fr');
  assert.strictEqual(mails.length, 1, 'un seul e-mail');
  assert.strictEqual(mails[0].sujet, 'Votre lien pour ouvrir Papote');
  assert.match(mails[0].texte, /Ce lien marche une seule fois, pendant 1 heure, sur ce téléphone\./);
  assert.doesNotMatch(mails[0].texte, /Hello|We received|Your Papote team/);
  const codes = await g.codesEmail('julie@exemple.fr');
  assert.strictEqual(codes.length, 1, 'un seul lien fabriqué');
  assert.ok(mails[0].texte.includes(codes[0].oobCode), 'l\'e-mail porte le lien fabriqué');
  // Le lien de l'e-mail ramène sur l'appli, qui finit la connexion (adresse retenue sur ce téléphone).
  await julie.page.goto(`${banc.origine}/?lien=1&mode=signIn&oobCode=${codes[0].oobCode}&apiKey=cle-de-test&lang=fr`);
  await g.attendreVue(julie, 'view-moi');
});

test('4e demande dans l\'heure pour la même adresse : message clair, rien ne part', async () => {
  const paul = await banc.telephone('Paul');
  await g.ouvrir(paul);
  await g.attendreVue(paul, 'view-login');
  for (let i = 1; i <= 3; i++) {
    await paul.page.fill('#login-email', 'paul@exemple.fr');
    await paul.page.click('#btn-email');
    await attendre(async () => mailsA('paul@exemple.fr').length === i);
    await attendre(async () => !(await paul.page.locator('#btn-email').isDisabled()));
  }
  await paul.page.click('#btn-email');
  await paul.page.locator('#login-error').waitFor({ state: 'visible' });
  assert.match(await paul.page.locator('#login-error').innerText(), /Trop de demandes de lien en peu de temps\. Attendez une heure, puis réessayez\./);
  await s.calme();
  assert.strictEqual(mailsA('paul@exemple.fr').length, 3);
  banc.tolerer(paul, /FirebaseError|resource-exhausted|Trop de demandes/);
});

test('serveur injoignable : message clair, pas d\'e-mail anglais en secours, le nouvel essai marche', async () => {
  const lea = await banc.telephone('Léa');
  await g.ouvrir(lea);
  await g.attendreVue(lea, 'view-login');
  banc.pannes.set('lienConnexion', { status: 'UNAVAILABLE' });
  await lea.page.fill('#login-email', 'lea@exemple.fr');
  await lea.page.click('#btn-email');
  await lea.page.locator('#login-error').waitFor({ state: 'visible' });
  assert.match(await lea.page.locator('#login-error').innerText(), /L'e-mail n'est pas parti\. Vérifiez la connexion internet, puis touchez à nouveau « Recevoir le lien »\./);
  assert.ok(await lea.page.locator('#email-sent').isHidden());
  assert.ok(await lea.page.locator('#btn-email').isEnabled(), 'le bouton se réactive pour réessayer');
  assert.strictEqual((await g.codesEmail('lea@exemple.fr')).length, 0, 'aucun lien Firebase (e-mail anglais) en secours');
  assert.strictEqual(mailsA('lea@exemple.fr').length, 0);
  banc.pannes.delete('lienConnexion');
  await lea.page.click('#btn-email');
  await lea.page.locator('#email-sent').waitFor({ state: 'visible' });
  assert.ok(await lea.page.locator('#login-error').isHidden());
  await s.calme();
  assert.strictEqual(mailsA('lea@exemple.fr').length, 1);
  banc.tolerer(lea, /FirebaseError|status of 503|unavailable/i);
});

test('lien rouvert alors qu\'on est déjà connecté (iPhone qui recharge l\'onglet au retour) : jamais « Confirmez votre adresse »', async () => {
  const marc = await banc.telephone('Marc');
  await g.ouvrir(marc);
  await g.attendreVue(marc, 'view-login');
  await marc.page.fill('#login-email', 'marc@exemple.fr');
  await marc.page.click('#btn-email');
  await marc.page.locator('#email-sent').waitFor({ state: 'visible' });
  let codes = [];
  await attendre(async () => (codes = await g.codesEmail('marc@exemple.fr')).length === 1);
  const lien = `${banc.origine}/?lien=1&mode=signIn&oobCode=${codes[0].oobCode}&apiKey=cle-de-test&lang=fr`;
  await marc.page.goto(lien);
  await g.attendreVue(marc, 'view-moi');
  assert.strictEqual(new URL(marc.page.url()).search, '', 'le lien est retiré de l\'adresse dès la connexion');
  // Retour dans l'appli : l'onglet se recharge sur le lien d'origine (déjà utilisé, adresse plus retenue).
  await marc.page.goto(lien);
  await g.attendreVue(marc, 'view-moi');
  assert.ok(await marc.page.locator('#view-link-email').isHidden(), 'pas d\'écran « Confirmez votre adresse »');
  assert.ok(await marc.page.locator('#login-error').isHidden(), 'pas de « lien ne fonctionne plus »');
  assert.strictEqual(new URL(marc.page.url()).search, '', 'le lien est retiré de l\'adresse');
});

// ---------- États jamais joués avant le 02/12 (essai sur un vrai iPhone) ----------
// Jusqu'ici, le lien était toujours rouvert dans le navigateur qui l'avait demandé. Sur un vrai téléphone, l'e-mail
// s'ouvre souvent ailleurs : Mail ouvre Safari alors que le lien a été demandé dans Chrome, ou sur l'ordinateur.

async function lienDemande(t, email) {
  await g.ouvrir(t);
  await g.attendreVue(t, 'view-login');
  await t.page.fill('#login-email', email);
  await t.page.click('#btn-email');
  await t.page.locator('#email-sent').waitFor({ state: 'visible' });
  let codes = [];
  await attendre(async () => (codes = await g.codesEmail(email)).length >= 1);
  return `${banc.origine}/?lien=1&mode=signIn&oobCode=${codes[codes.length - 1].oobCode}&apiKey=cle-de-test&lang=fr`;
}

test('lien ouvert dans un autre navigateur que celui qui l\'a demandé (Mail ouvre Safari, demandé dans Chrome) : « Confirmez votre adresse », mauvaise adresse refusée avec un mot, la bonne connecte', async () => {
  const chrome = await banc.telephone('Nina (Chrome)');
  const lien = await lienDemande(chrome, 'nina@exemple.fr');
  // Un autre navigateur du même téléphone : rien de retenu ici.
  const safari = await banc.telephone('Nina (Safari)');
  await safari.page.goto(lien);
  await g.attendreVue(safari, 'view-link-email');
  assert.match(await safari.page.locator('#form-link-email').innerText(), /Confirmez votre adresse/);
  // Une autre adresse que celle du lien : refusé, avec un mot, et on peut corriger.
  await safari.page.fill('#link-email', 'nina.autre@exemple.fr');
  await safari.page.click('#form-link-email button[type=submit]');
  await safari.page.locator('#link-error').waitFor({ state: 'visible' });
  assert.match(await safari.page.locator('#link-error').innerText(), /Ce n'est pas l'adresse qui a reçu le lien\. Vérifiez-la, puis réessayez\./);
  banc.tolerer(safari, /FirebaseError|auth\/invalid-email|status of 400|INVALID_EMAIL/i);
  // La bonne adresse : connecté dans ce navigateur-ci.
  await safari.page.fill('#link-email', 'nina@exemple.fr');
  await safari.page.click('#form-link-email button[type=submit]');
  await g.attendreVue(safari, 'view-moi');
  assert.strictEqual(new URL(safari.page.url()).search, '', 'le lien est retiré de l\'adresse');
  // Le navigateur d'origine, lui, n'est pas connecté : il attend toujours sur « Lien envoyé ».
  assert.strictEqual(await g.vue(chrome), 'view-login');
});

// iPhone, appli ajoutée à l'écran d'accueil : elle ne s'ouvre pas par un lien (il part dans Safari). Le proche colle
// donc le lien de l'e-mail dans l'appli.
const iphoneInstalle = (t) => t.context.addInitScript(() => {
  Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', configurable: true });
  Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true });
});

test('appli installée sur iPhone : le lien se colle ; un mauvais collage est refusé avec un mot ; appli fermée puis rouverte : on peut encore coller', async () => {
  const lea = await banc.telephone('Léa (appli iPhone)');
  await iphoneInstalle(lea);
  const lien = await lienDemande(lea, 'lea.iphone@exemple.fr');
  assert.doesNotMatch(await lea.page.locator('#email-sent').innerText(), /touchez le lien/, 'on ne dit pas de toucher le lien : il s\'ouvrirait dans Safari');
  assert.ok(await lea.page.locator('#form-paste-link').isVisible(), 'la zone pour coller le lien est là');
  // Autre chose que le lien (l'adresse du site, copiée par erreur).
  await lea.page.fill('#paste-link', 'https://mapapote.fr/');
  await lea.page.click('#form-paste-link button[type=submit]');
  await lea.page.locator('#login-error').waitFor({ state: 'visible' });
  assert.match(await lea.page.locator('#login-error').innerText(), /Ce n'est pas le lien de connexion/);
  // L'iPhone a fermé l'appli pendant qu'on lisait l'e-mail : rouverte, elle propose encore de coller, adresse remise.
  await lea.page.goto(`${banc.origine}/`);
  await g.attendreVue(lea, 'view-login');
  assert.ok(await lea.page.locator('#form-paste-link').isVisible(), 'appli rouverte : on peut encore coller le lien');
  assert.strictEqual(await lea.page.inputValue('#login-email'), 'lea.iphone@exemple.fr');
  await lea.page.fill('#paste-link', lien);
  await lea.page.click('#form-paste-link button[type=submit]');
  await g.attendreVue(lea, 'view-moi');
});

// Vrai iPhone, 03/12 : un lien déjà utilisé, ouvert sur un autre téléphone, disait « Demandez-en un nouveau » sans
// aucun bouton pour le faire.
test('lien déjà utilisé, ouvert sur un autre téléphone : retour à la connexion, adresse remplie, « Recevoir le lien » sous la phrase', async () => {
  const un = await banc.telephone('Nina (téléphone 1)');
  const lien = await lienDemande(un, 'nina@exemple.fr');
  await un.page.goto(lien);
  await g.attendreVue(un, 'view-moi');
  const deux = await banc.telephone('Nina (téléphone 2)');
  await deux.page.goto(lien);
  await g.attendreVue(deux, 'view-link-email');
  await deux.page.fill('#link-email', 'nina@exemple.fr');
  await deux.page.click('#form-link-email button[type=submit]');
  await g.attendreVue(deux, 'view-login');
  banc.tolerer(deux, /FirebaseError|auth\/|status of 400|INVALID_OOB_CODE|EXPIRED/i);
  assert.strictEqual(await deux.page.locator('#login-error').innerText(), 'Ce lien ne fonctionne plus. Touchez « Recevoir le lien » pour en recevoir un nouveau.');
  assert.strictEqual(await deux.page.inputValue('#login-email'), 'nina@exemple.fr');
  assert.strictEqual(new URL(deux.page.url()).search, '', 'le lien mort est retiré de l\'adresse');
  // Un toucher : le nouveau lien part.
  const avant = (await g.codesEmail('nina@exemple.fr')).length;
  await deux.page.click('#btn-email');
  await deux.page.locator('#email-sent').waitFor({ state: 'visible' });
  await attendre(async () => (await g.codesEmail('nina@exemple.fr')).length > avant);
});

// Vrai iPhone, 03/12 : un refus « trop de demandes » venu d'ailleurs que notre serveur affichait un « [429] ».
test('trop de demandes de lien, refus technique (429) : une phrase Papote, jamais le code', async () => {
  const paul = await banc.telephone('Paul');
  await g.ouvrir(paul);
  await g.attendreVue(paul, 'view-login');
  await paul.context.route(/lienConnexion/, (route) => route.fulfill({
    status: 429, contentType: 'application/json',
    body: JSON.stringify({ error: { status: 'RESOURCE_EXHAUSTED', message: 'Rate exceeded. [429] Too Many Requests, réessayez dans une heure' } }),
  }));
  await paul.page.fill('#login-email', 'paul@exemple.fr');
  await paul.page.click('#btn-email');
  await paul.page.locator('#login-error').waitFor({ state: 'visible' });
  assert.strictEqual(await paul.page.locator('#login-error').innerText(), 'Trop de demandes de lien en peu de temps. Attendez une heure, puis réessayez.');
  banc.tolerer(paul, /FirebaseError|resource-exhausted|429|Rate exceeded/i);
});
