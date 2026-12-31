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
  assert.match(await julie.page.locator('#view-login').innerText(), /Regardez\s*vos\s*e.mails[\s\S]*parti à\s+julie@exemple\.fr/);
  await s.calme();
  assert.strictEqual(appelsLien().length, 1, 'une seule demande');
  // L'adresse voyage dans le lien : plus de « Confirmez votre adresse » sur un autre téléphone (Tanguy, 03/12).
  assert.deepStrictEqual(appelsLien()[0].data, { email: 'julie@exemple.fr', retour: `${banc.origine}/?lien=1&adresse=julie%40exemple.fr` });
  const mails = mailsA('julie@exemple.fr');
  assert.strictEqual(mails.length, 1, 'un seul e-mail');
  assert.strictEqual(mails[0].sujet, 'Votre lien pour ouvrir Papote');
  assert.match(mails[0].texte, /Ce lien marche une seule fois, pendant 1 heure/);
  assert.doesNotMatch(mails[0].texte, /Hello|We received|Your Papote team/);
  const codes = await g.codesEmail('julie@exemple.fr');
  assert.strictEqual(codes.length, 1, 'un seul lien fabriqué');
  assert.ok(mails[0].texte.includes(codes[0].oobCode), 'l\'e-mail porte le lien fabriqué');
  // Le lien de l'e-mail ramène sur l'appli, qui finit la connexion (adresse retenue sur ce téléphone).
  await julie.page.goto(g.adresseDuLienMail(codes[0]));
  await g.attendreVue(julie, 'view-moi');
});

test('clavier ouvert sur la connexion : « Recevoir le lien » reste visible au-dessus du clavier', async () => {
  const julie = await banc.telephone('Julie');
  await g.ouvrir(julie);
  await g.attendreVue(julie, 'view-login');
  await julie.page.locator('#login-email').tap();
  await g.clavier(julie, true);
  await julie.page.keyboard.type('julie@exemple.fr');
  await julie.page.waitForFunction(() => {
    const r = document.querySelector('#btn-email').getBoundingClientRect();
    const c = document.querySelector('#login-email').getBoundingClientRect();
    return r.bottom <= window.innerHeight && c.top >= 0;
  }, null, { timeout: 3_000 }).catch(() => assert.fail('« Recevoir le lien » ou le champ est hors de l\'écran, clavier ouvert'));
  if (process.env.CAPTURE) await julie.page.screenshot({ path: process.env.CAPTURE });
  await g.clavier(julie, false);
});

test('4e demande dans l\'heure pour la même adresse : message clair, rien ne part', async () => {
  const paul = await banc.telephone('Paul');
  await g.ouvrir(paul);
  await g.attendreVue(paul, 'view-login');
  for (let i = 1; i <= 3; i++) {
    // Le premier part du formulaire ; les suivants de « Renvoyer le lien », sous « Regardez vos e-mails ».
    if (i === 1) { await paul.page.fill('#login-email', 'paul@exemple.fr'); await paul.page.click('#btn-email'); } else { await passer60s(paul); await paul.page.click('#email-renvoyer'); }
    await attendre(async () => mailsA('paul@exemple.fr').length === i);
    await paul.page.locator('#email-sent').waitFor({ state: 'visible' });
    await attendre(async () => !(await paul.page.locator('#email-renvoyer').getAttribute('aria-busy')));
  }
  await passer60s(paul);
  await paul.page.click('#email-renvoyer');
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
  assert.match(await lea.page.locator('#login-error').innerText(), /L'e-mail n'est pas parti\. Vérifiez la connexion internet, puis réessayez\./);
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
  const lien = g.adresseDuLienMail(codes[0]);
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

test('famille installée, lien de connexion rouvert : on retrouve l\'accueil, sans rien retaper', async () => {
  const nina = await banc.telephone('Nina');
  await g.familleInstallee(nina, { email: 'nina@exemple.fr', prenom: 'Nina' });
  await g.attendreVue(nina, 'view-home');
  // Le lien de l'e-mail qui l'a connectée (déjà servi : l'émulateur ne le liste plus), rouvert depuis Mail.
  assert.ok(nina.lienConnexion, 'lien de connexion gardé');
  await nina.page.goto(nina.lienConnexion);
  await g.attendreVue(nina, 'view-home');
  assert.ok(await nina.page.locator('#view-link-email').isHidden(), 'pas d\'écran « Confirmez votre adresse »');
  assert.strictEqual(new URL(nina.page.url()).search, '', 'le lien est retiré de l\'adresse');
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
  return g.adresseDuLienMail(codes[codes.length - 1]);
}
// Un lien d'avant le 03/12, encore dans une boîte de réception : il ne porte pas l'adresse.
// Les 60 s d'attente entre deux envois (Tanguy, 17/12) sautées : l'heure du dernier envoi est reculée sur ce téléphone.
async function passer60s(t) {
  await t.page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('papote.lienEnvoye') || 'null');
    if (d) localStorage.setItem('papote.lienEnvoye', JSON.stringify({ ...d, t: d.t - 61_000 }));
  });
  await t.page.locator('#email-renvoyer:not([disabled])').waitFor({ state: 'attached', timeout: 3000 });
}

const sansAdresse = (lien) => { const u = new URL(lien); u.searchParams.delete('adresse'); return u.href; };

// Tanguy, 03/12 : « puisque l'utilisateur vient depuis son mail, on est vraiment obligé de lui redemander ? ». Non :
// l'adresse voyage dans le lien, il est connecté tout de suite, où que le lien s'ouvre.
// Essai réel de Tanguy (14/12, Messenger sur Android) : lien demandé dans Messenger, touché une minute plus tard dans
// l'e-mail, « Ce lien ne fonctionne plus ». Les messageries qui ouvrent chaque lien pour le vérifier (Outlook, Hotmail,
// antivirus) l'usaient : la page se connectait toute seule. Dans un autre navigateur que celui de la demande, il faut
// maintenant un toucher, l'adresse sous les yeux, et rien d'autre à taper.
test('lien ouvert dans un autre navigateur que celui qui l\'a demandé (Mail ouvre Safari, demandé dans Chrome) : « Se connecter », l\'adresse déjà là, sans « Confirmez votre adresse »', async () => {
  const chrome = await banc.telephone('Nina (Chrome)');
  const lien = await lienDemande(chrome, 'nina@exemple.fr');
  assert.match(lien, /[?&]adresse=nina%40exemple\.fr/, 'le lien de l\'e-mail porte l\'adresse');
  // D'abord le robot de la messagerie : il ouvre le lien, ne touche rien. Personne n'est connecté, le lien reste bon.
  const robot = await banc.telephone('Robot de la messagerie');
  await robot.page.goto(lien);
  await robot.page.locator('#link-direct').waitFor({ state: 'visible' });
  assert.match(await robot.page.locator('#link-direct').innerText(), /Entrer\s*dans\s*Papote[\s\S]*nina@exemple\.fr/);
  assert.ok(await robot.page.locator('#link-confirmer').isHidden(), 'aucune adresse à retaper');
  assert.deepStrictEqual(await robot.page.locator('#form-link-email button:visible').allInnerTexts(), ['Se connecter']);
  await g.verifierLargeur(robot, 'Entrer dans Papote');
  await robot.page.waitForTimeout(1500);
  assert.strictEqual(await g.vue(robot), 'view-link-email', 'le robot n\'est pas connecté');
  // Un autre navigateur du même téléphone : rien de retenu ici. Le lien marche toujours.
  const safari = await banc.telephone('Nina (Safari)');
  await g.toucherLeLien(safari.page, lien);
  await g.attendreVue(safari, 'view-moi');
  assert.strictEqual(new URL(safari.page.url()).search, '', 'le lien et l\'adresse sont retirés de la barre d\'adresse');
  // Le navigateur d'origine, lui, n'est pas connecté : il attend toujours sur « Lien envoyé ».
  assert.strictEqual(await g.vue(chrome), 'view-login');
});

test('ancien lien sans adresse, ouvert dans un autre navigateur : « Confirmez votre adresse », mauvaise adresse refusée avec un mot, la bonne connecte', async () => {
  const chrome = await banc.telephone('Nina (Chrome)');
  const lien = sansAdresse(await lienDemande(chrome, 'nina@exemple.fr'));
  const safari = await banc.telephone('Nina (Safari)');
  await safari.page.goto(lien);
  await g.attendreVue(safari, 'view-link-email');
  const texte = await safari.page.locator('#form-link-email').innerText();
  assert.match(texte, /Confirmez votre adresse/);
  assert.doesNotMatch(texte, /autre appareil|Revenez dans l'appli/);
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
});

// Une adresse trafiquée dans le lien ne connecte personne : le code ne vaut que pour l'adresse qui l'a reçu.
test('lien dont l\'adresse a été changée à la main : personne n\'est connecté, retour à la connexion', async () => {
  const chrome = await banc.telephone('Nina (Chrome)');
  const lien = new URL(await lienDemande(chrome, 'nina@exemple.fr'));
  lien.searchParams.set('adresse', 'pirate@exemple.fr');
  const autre = await banc.telephone('Quelqu\'un d\'autre');
  await g.toucherLeLien(autre.page, lien.href);
  await g.attendreVue(autre, 'view-login');
  banc.tolerer(autre, /FirebaseError|auth\/|status of 400|INVALID_EMAIL/i);
  assert.strictEqual(await autre.page.locator('#login-error').innerText(), "Ce lien ne marche plus. Touchez « Recevoir le lien » pour en recevoir un nouveau.");
  assert.strictEqual(await autre.page.evaluate(() => localStorage.getItem('papote.fid')), null);
});

// iPhone, appli ajoutée à l'écran d'accueil : elle ne s'ouvre pas par un lien (il part dans Safari). Le proche colle
// donc le lien de l'e-mail dans l'appli.
const iphoneInstalle = (t) => t.context.addInitScript(() => {
  Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', configurable: true });
  Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true });
});

test('appli installée sur iPhone, secours sans code : le lien se colle ; un mauvais collage est refusé avec un mot ; appli fermée puis rouverte : on peut encore coller', async () => {
  const lea = await banc.telephone('Léa (appli iPhone)');
  await iphoneInstalle(lea);
  await g.sansCode(lea);
  const lien = await lienDemande(lea, 'lea.iphone@exemple.fr');
  assert.doesNotMatch(await lea.page.locator('#email-sent').innerText(), /touchez/, 'on ne dit pas de toucher le lien : il s\'ouvrirait dans Safari');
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
  // Le lien touché dans l'e-mail s'ouvre dans le navigateur de l'iPhone : il ne se connecte pas à la place de l'appli
  // (le lien serait perdu pour elle), il propose de copier le lien ; aucune adresse à retaper.
  assert.match(lien, /[?&]appli=1/, 'le lien sait qu\'il a été demandé depuis l\'appli');
  const safari = await banc.telephone('Léa (navigateur de l\'iPhone)');
  await safari.context.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', configurable: true });
  });
  await safari.page.goto(lien);
  await g.attendreVue(safari, 'view-link-email');
  assert.match(await safari.page.locator('#form-link-email').innerText(), /Encore\s*une\s*étape/);
  assert.ok(await safari.page.locator('#link-email').isHidden(), 'pas d\'adresse à retaper');
  // Une seule chose à faire, un seul bouton (Tanguy, 03/12).
  assert.deepStrictEqual(await safari.page.locator('#form-link-email button:visible').allInnerTexts(), ['Copier le lien']);
  await g.verifierLargeur(safari);
  // Copié : la suite s'écrit à la place de la consigne (sans fenêtre). Presse-papiers interdit : un mot dans une fenêtre.
  await safari.context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await safari.page.click('#btn-copy-appli');
  await safari.page.waitForFunction(() => document.getElementById('link-appli-titre').textContent === 'Lien copié' || document.querySelector('.dialog-back'));
  assert.strictEqual(await g.vue(safari), 'view-link-email', 'le navigateur ne se connecte pas à la place de l\'appli');
  await lea.page.fill('#paste-link', lien);
  await lea.page.click('#form-paste-link button[type=submit]');
  await g.attendreVue(lea, 'view-moi');
});

// ---------- Code à 6 chiffres : appli installée sur l'écran d'accueil d'un iPhone (Tanguy, 03/12) ----------
// Un lien d'e-mail ne peut pas ouvrir l'appli installée (règle d'Apple) : l'e-mail donne un code, tapé sur sa page.

async function codeDemande(t, email) {
  await g.ouvrir(t);
  await g.attendreVue(t, 'view-login');
  assert.strictEqual(await t.page.locator('#btn-email').innerText(), 'Recevoir le code');
  assert.match(await t.page.locator('#form-email').innerText(), /Recevoir un code par e.mail/);
  const avant = mailsA(email).length;
  await t.page.fill('#login-email', email);
  await t.page.click('#btn-email');
  await g.attendreVue(t, 'view-code');
  await attendre(() => mailsA(email).length > avant);
  return g.codeRecu(email);
}
const erreurCode = async (t) => { await t.page.locator('#code-error').waitFor({ state: 'visible' }); return t.page.locator('#code-error').innerText(); };

test('appli installée sur iPhone : le code à 6 chiffres sur sa page ; mauvais code refusé sous le champ ; appli rouverte : encore la page du code ; le bon code connecte', async () => {
  const lea = await banc.telephone('Léa (appli iPhone)');
  await iphoneInstalle(lea);
  const code = await codeDemande(lea, 'lea.code@exemple.fr');
  assert.match(code, /^\d{6}$/);
  const mail = mailsA('lea.code@exemple.fr').pop();
  assert.match(mail.texte, /Tapez ce code dans l'appli Papote :/);
  assert.doesNotMatch(mail.texte, /oobCode|mot de passe|lea\.code@exemple\.fr/);
  assert.strictEqual((await g.codesEmail('lea.code@exemple.fr')).length, 0, 'aucun lien fabriqué');
  // La page : l'adresse, le champ, un seul bouton plein.
  assert.match(await lea.page.locator('#view-code').innerText(), /Votre\s*code\s+[\s\S]*lea\.code@exemple\.fr/);
  assert.deepStrictEqual(await lea.page.locator('#view-code button.primary:visible').allInnerTexts(), ['Valider']);
  await g.verifierLargeur(lea);
  // « Entrer » sans rien, puis un mauvais code : un mot sous le champ, on peut retaper.
  await lea.page.click('#btn-code');
  assert.strictEqual(await erreurCode(lea), 'Tapez les 6 chiffres reçus par e-mail.');
  const faux = code === '111111' ? '222222' : '111111';
  await lea.page.locator('#login-code').pressSequentially(faux);
  await attendre(async () => /pas le bon code/.test(await lea.page.locator('#code-error').innerText()));
  assert.strictEqual(await erreurCode(lea), 'Ce n\'est pas le bon code');
  banc.tolerer(lea, /FirebaseError|permission-denied|status of 403/i);
  assert.strictEqual(await lea.page.inputValue('#login-code'), '', 'le champ est vidé pour retaper');
  // L'iPhone a fermé l'appli pendant qu'on lisait l'e-mail : rouverte, c'est encore la page du code.
  await lea.page.goto(`${banc.origine}/`);
  await g.attendreVue(lea, 'view-code');
  assert.match(await lea.page.locator('#code-envoye').innerText(), /lea\.code@exemple\.fr/);
  // Les chiffres se rangent en « 123 456 » ; le 6e valide tout seul.
  await lea.page.locator('#login-code').pressSequentially(code.slice(0, 5));
  assert.strictEqual(await lea.page.inputValue('#login-code'), code.slice(0, 5));
  await lea.page.locator('#login-code').pressSequentially(code.slice(5));
  await g.attendreVue(lea, 'view-moi');
  // Connectée pour de bon : l'appli rouverte ne redemande rien.
  await lea.page.goto(`${banc.origine}/`);
  await g.attendreVue(lea, 'view-moi');
});

test('appli installée sur iPhone : « Recevoir un nouveau code » annule l\'ancien ; « Changer d\'adresse » ramène à la connexion', async () => {
  const lea = await banc.telephone('Léa (appli iPhone)');
  await iphoneInstalle(lea);
  const ancien = await codeDemande(lea, 'lea.deux@exemple.fr');
  const avant = mailsA('lea.deux@exemple.fr').length;
  // Un nouveau code par minute au plus, comme le lien et le SMS (31/12) : la minute est passée d'un coup ici.
  assert.match(await lea.page.locator('#code-renvoyer').innerText(), /^Renvoyer \(\d+ s\)$/);
  await lea.page.evaluate(() => localStorage.removeItem('papote.lienEnvoye'));
  await lea.page.click('#code-renvoyer');
  await g.toast(lea, 'Nouveau code envoyé');
  await attendre(() => mailsA('lea.deux@exemple.fr').length > avant);
  const nouveau = g.codeRecu('lea.deux@exemple.fr');
  if (ancien !== nouveau) {
    await lea.page.locator('#login-code').pressSequentially(ancien);
    assert.strictEqual(await erreurCode(lea), 'Ce n\'est pas le bon code');
    banc.tolerer(lea, /FirebaseError|permission-denied|status of 403/i);
  }
  // « Retour », en haut de la page (Tanguy, 03/12 : à la place de « Changer d'adresse ») : la connexion, sans code
  // attendu ; rouverte, l'appli ne revient pas sur la page du code.
  assert.strictEqual(await lea.page.locator('#code-retour').getAttribute('aria-label'), 'Retour');
  assert.doesNotMatch(await lea.page.locator('#view-code').innerText(), /Changer d'adresse/);
  await lea.page.click('#code-retour');
  await g.attendreVue(lea, 'view-login');
  await lea.page.goto(`${banc.origine}/`);
  await g.attendreVue(lea, 'view-login');
  assert.ok(await lea.page.locator('#form-paste-link').isHidden());
});

test('hors de l\'appli installée sur iPhone (navigateur, Android) : toujours le lien, jamais de code', async () => {
  const marc = await banc.telephone('Marc');
  await g.ouvrir(marc);
  await g.attendreVue(marc, 'view-login');
  assert.strictEqual(await marc.page.locator('#btn-email').innerText(), 'Recevoir le lien');
  await marc.page.fill('#login-email', 'marc.lien@exemple.fr');
  await marc.page.click('#btn-email');
  await marc.page.locator('#email-sent').waitFor({ state: 'visible' });
  assert.strictEqual(await g.vue(marc), 'view-login');
  await s.calme();
  assert.strictEqual(g.codeRecu('marc.lien@exemple.fr'), null);
  assert.strictEqual(appelsLien().pop().data.code, undefined);
});

// Vrai iPhone, 03/12 : un lien déjà utilisé, ouvert sur un autre téléphone, disait « Demandez-en un nouveau » sans
// aucun bouton pour le faire.
test('lien déjà utilisé, ouvert sur un autre téléphone : retour à la connexion, adresse remplie, « Recevoir le lien » sous la phrase', async () => {
  const un = await banc.telephone('Nina (téléphone 1)');
  const lien = await lienDemande(un, 'nina@exemple.fr');
  await un.page.goto(lien);
  await g.attendreVue(un, 'view-moi');
  const deux = await banc.telephone('Nina (téléphone 2)');
  await g.toucherLeLien(deux.page, lien);
  await g.attendreVue(deux, 'view-login');
  banc.tolerer(deux, /FirebaseError|auth\/|status of 400|INVALID_OOB_CODE|EXPIRED/i);
  assert.strictEqual(await deux.page.locator('#login-error').innerText(), "Ce lien ne marche plus. Touchez « Recevoir le lien » pour en recevoir un nouveau.");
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

// Tanguy, 08/12 : « quand je clique sur recevoir le lien ça ne charge pas et en plus ça met un vieux texte ». Le bouton
// se grisait seul, et la roue automatique sautait tout bouton grisé.
test('serveur lent : la roue tourne sur « Recevoir le lien », puis « Regardez vos e-mails » ; « Changer d\'adresse » ramène au formulaire', async () => {
  const zoe = await banc.telephone('Zoé');
  await g.ouvrir(zoe);
  await g.attendreVue(zoe, 'view-login');
  const p = zoe.page;
  // La demande au serveur est retenue 1,5 s : le temps d'un vrai envoi d'e-mail.
  await zoe.context.route(/lienConnexion/, async (route) => { await new Promise((r) => setTimeout(r, 1500)); await route.fallback(); });
  await p.fill('#login-email', 'zoe@exemple.fr');
  await p.click('#btn-email');
  await p.locator('#btn-email[data-retour][aria-busy=true]').waitFor({ timeout: 1000 });
  assert.strictEqual(await p.locator('#btn-email').evaluate((b) => getComputedStyle(b, '::after').animationName), 'retour-roue', 'une roue tourne sur le bouton');
  assert.strictEqual(await p.locator('#btn-email').evaluate((b) => getComputedStyle(b).opacity), '1', 'le bouton ne pâlit pas');
  await p.locator('#email-sent').waitFor({ state: 'visible' });
  assert.ok(await p.locator('#login-choix').isHidden(), 'le formulaire laisse la place');
  assert.match(await p.locator('#view-login').innerText(), /Regardez\s*vos\s*e.mails\s+Le lien de connexion est parti à\s+zoe@exemple\.fr\s+Rien reçu \? Regardez dans les courriers indésirables\./);
  // « Renvoyer le lien » : d'abord 60 s d'attente, dites sur le bouton (Tanguy, 17/12), même après un rechargement.
  assert.match(await p.locator('#email-renvoyer').innerText(), /^Renvoyer dans (60|59) s$/);
  assert.ok(await p.locator('#email-renvoyer').isDisabled());
  await p.waitForTimeout(2100);
  assert.match(await p.locator('#email-renvoyer').innerText(), /^Renvoyer dans 5[78] s$/, 'le compte descend');
  await g.verifierLargeur(zoe, 'Renvoyer dans 58 s');
  await p.reload();
  await g.attendreVue(zoe, 'view-login');
  assert.match(await p.locator('#btn-email').innerText(), /^Renvoyer dans 5\d s$/, 'page rechargée : on attend toujours');
  await p.fill('#login-email', 'zoe.autre@exemple.fr');
  assert.strictEqual(await p.locator('#btn-email').innerText(), 'Recevoir le lien', 'une autre adresse n\'attend pas');
  await p.fill('#login-email', 'zoe@exemple.fr');
  await p.click('#btn-email', { force: true }).catch(() => {});
  await passer60s(zoe);
  assert.strictEqual(await p.locator('#btn-email').innerText(), 'Recevoir le lien', 'à 0, le bouton redevient lui-même');
  await p.click('#btn-email');
  await p.locator('#email-sent').waitFor({ state: 'visible' });
  await passer60s(zoe);
  assert.strictEqual(await p.locator('#email-renvoyer').innerText(), 'Renvoyer le lien');
  // « Renvoyer le lien » : la roue aussi, puis un mot.
  await p.click('#email-renvoyer');
  await p.locator('#email-renvoyer[data-retour]').waitFor({ timeout: 1000 });
  await g.toast(zoe, 'Lien renvoyé');
  await s.calme();
  assert.strictEqual(mailsA('zoe@exemple.fr').length, 3);
  await p.click('#email-changer');
  await p.locator('#btn-email').waitFor({ state: 'visible' });
  assert.ok(await p.locator('#email-sent').isHidden());
  assert.strictEqual(await p.inputValue('#login-email'), 'zoe@exemple.fr', 'l\'adresse reste, prête à être corrigée');
});
