// Session perdue et téléphone neuf (nuit du 02/12, « états jamais joués »). Sur iPhone, Safari efface tout ce que
// l'appli garde sur le téléphone après 7 jours sans visite, et l'appli de l'écran d'accueil ne partage rien avec
// Safari : le proche se reconnecte donc souvent sur un téléphone « vide ». Il doit retrouver sa famille tout de suite,
// sans refaire « Vos informations », même s'il avait choisi « Je n'ai pas de numéro » ou retiré sa photo.
// Et l'appli installée sur l'écran d'accueil d'un iPhone : le lien de l'e-mail ne s'y ouvre pas, on l'y colle.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();
const { s } = banc;

const mailsA = (email) => s.boite.filter((m) => m.a === email);

/** Le lien de connexion tel qu'il est dans le dernier e-mail reçu par cette adresse (celui qu'on copie sur iPhone). */
async function lienDuMail(email, avant) {
  let codes = [];
  for (let i = 0; i < 80 && codes.length <= avant; i++) {
    codes = await g.codesEmail(email);
    if (codes.length <= avant) await new Promise((r) => setTimeout(r, 100));
  }
  assert.ok(codes.length > avant, `lien de connexion fabriqué pour ${email}`);
  return `${banc.origine}/?lien=1&mode=signIn&oobCode=${codes[codes.length - 1].oobCode}&apiKey=cle-de-test&lang=fr`;
}

/** Un autre téléphone (ou le même, vidé par Safari) : rien en mémoire. Connexion par lien, dans le même navigateur. */
async function reconnecter(nom, email) {
  const t = await banc.telephone(nom);
  await g.seConnecter(t, email);
  return t;
}

/** Jamais « Vos informations » ni autre écran de parcours : l'accueil de la famille, directement. */
async function arriveSurAccueil(t, message) {
  const vues = ['view-home', 'view-moi', 'view-join', 'view-invited', 'view-pending', 'view-link-email'];
  await t.page.waitForFunction((ids) => ids.some((id) => !document.getElementById(id).hidden), vues, { timeout: 30_000 });
  assert.strictEqual(await g.vue(t), 'view-home', message);
}

test('Session perdue (Safari, 7 jours) ou téléphone neuf : la famille revient tout de suite, sans « Vos informations »', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  const avant = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'paul@exemple.fr');
  const annivs = (await g.liste(`families/${fid}/birthdays`)).length;

  const paul2 = await reconnecter('Paul, téléphone vidé', 'paul@exemple.fr');
  await arriveSurAccueil(paul2, 'un proche déjà dans la famille ne refait pas « Vos informations »');
  // Rien n'a été réécrit ni ajouté : même fiche, pas de 2e anniversaire.
  await paul2.page.waitForTimeout(1500);
  const apres = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'paul@exemple.fr');
  for (const champ of ['name', 'genre', 'telephone', 'face', 'status', 'role']) assert.deepStrictEqual(apres[champ], avant[champ], `fiche inchangée (${champ})`);
  assert.strictEqual((await g.liste(`families/${fid}/birthdays`)).length, annivs, 'pas de 2e anniversaire');
  assert.strictEqual((await g.liste(`families/${fid}/members`)).filter((m) => m.email === 'paul@exemple.fr').length, 1, 'une seule fiche');
  // Arrivé il y a moins d'un jour : le petit guide de bienvenue peut encore se montrer sur ce téléphone.
  await g.fermerAccueil(paul2);
  await paul2.page.click('#photo-nudge');
  await paul2.page.locator('#sheet-post').waitFor({ state: 'visible' });

  // Dans la famille depuis une semaine : sur un téléphone vidé, le guide de bienvenue ne revient pas, rien ne
  // recouvre l'accueil, « Envoyer une photo » répond au premier toucher.
  const { Timestamp } = require(require.resolve('firebase-admin/firestore', { paths: [require('node:path').join(__dirname, '..', '.fonctions', 'functions')] }));
  await s.db.doc(`families/${fid}/members/${avant.id}`).update({ joinedAt: Timestamp.fromMillis(Date.now() - 7 * 24 * 3600 * 1000) });
  const paul3 = await reconnecter('Paul, une semaine après', 'paul@exemple.fr');
  await arriveSurAccueil(paul3, 'toujours l\'accueil');
  await paul3.page.waitForTimeout(1200);
  assert.strictEqual(await paul3.page.locator('.guide-back').count(), 0, 'pas de guide de bienvenue pour un proche déjà là depuis une semaine');
  await paul3.page.click('#photo-nudge');
  await paul3.page.locator('#sheet-post').waitFor({ state: 'visible' });
});

test('Session perdue : « Je n\'ai pas de numéro » n\'est pas redemandé', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const { code } = await g.lire(`families/${fid}`);
  const marc = await banc.telephone('Marc');
  await g.seConnecter(marc, 'marc@exemple.fr', `?code=${code}`);
  await g.attendreVue(marc, 'view-moi');
  await marc.page.fill('#moi-prenom', 'Marc');
  await marc.page.click('#form-moi .genre-btn[data-genre="homme"]');
  await marc.page.setInputFiles('#moi-in', await g.photo({ largeur: 600, hauteur: 600, texte: 'Marc' }));
  await marc.page.locator('#moi-photo').waitFor({ state: 'visible' });
  await marc.page.check('#moi-sans-tel', { force: true });
  await marc.page.selectOption('#moi-jour', '3');
  await marc.page.selectOption('#moi-mois', '4');
  await marc.page.selectOption('#moi-annee', '1990');
  await marc.page.click('#form-moi button[type=submit]');
  await g.attendreVue(marc, 'view-join');
  await marc.page.click('#form-join button[type=submit]');
  await g.attendreVue(marc, 'view-pending');
  await julie.page.locator('#pending-banner .join-card', { hasText: 'Marc' }).locator('.join-ok').click();
  await g.repondre(julie, 'Accepter');
  await g.attendreVue(marc, 'view-home', 30_000);

  const marc2 = await reconnecter('Marc, téléphone vidé', 'marc@exemple.fr');
  await arriveSurAccueil(marc2, 'sans numéro : « Vos informations » ne revient pas');
  await marc2.page.waitForTimeout(1000);
  const fiche = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'marc@exemple.fr');
  assert.ok(!fiche.telephone, 'toujours sans numéro');
});

test('Session perdue : photo de profil retirée, pas redemandée', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const lea = await banc.telephone('Léa');
  await g.rejoindre(julie, fid, lea, { email: 'lea@exemple.fr', prenom: 'Léa', genre: 'femme' });
  // Léa retire sa photo dans « Mon profil ».
  await g.ouvrirProfil(lea);
  if (!(await lea.page.locator('#face-remove').isVisible())) await lea.page.click('#my-name-card .setting-modify');
  await lea.page.click('#face-remove');
  await lea.page.waitForTimeout(600);
  await g.repondre(lea, 'Retirer');
  await g.attendreBase(async () => !(await g.liste(`families/${fid}/members`)).find((m) => m.email === 'lea@exemple.fr').face, 'photo retirée');

  const lea2 = await reconnecter('Léa, téléphone vidé', 'lea@exemple.fr');
  await arriveSurAccueil(lea2, 'photo retirée : « Vos informations » ne revient pas');
});

test('iPhone, appli installée sur l\'écran d\'accueil : le lien de l\'e-mail se colle dans l\'appli', async (t) => {
  if (banc.nonCouvert('chromium', 'appli de l\'écran d\'accueil d\'un iPhone : seulement sous WebKit (agent iPhone)')) { t.skip('iPhone seulement'); return; }
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const safari = await banc.telephone('Paul dans Safari');
  await g.rejoindre(julie, fid, safari, { email: 'paul@exemple.fr', prenom: 'Paul' });

  // L'appli de l'écran d'accueil : même téléphone, mais rien de Safari n'y est (ni compte, ni adresse retenue).
  const appli = await banc.telephone('Paul, appli installée');
  await appli.context.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true });
  });
  const p = appli.page;
  await g.ouvrir(appli);
  await g.attendreVue(appli, 'view-login');
  assert.ok(await p.locator('#form-paste-link').isHidden(), 'rien à coller avant d\'avoir demandé un lien');
  const avant = (await g.codesEmail('paul@exemple.fr')).length;
  await p.fill('#login-email', 'paul@exemple.fr');
  await p.click('#btn-email');
  await p.locator('#email-sent').waitFor({ state: 'visible' });
  assert.match(await p.locator('#email-sent').innerText(), /Lien envoyé à paul@exemple\.fr/);
  assert.doesNotMatch(await p.locator('#email-sent').innerText(), /touchez le lien/, 'dans l\'appli installée on ne dit pas de toucher le lien');
  await p.locator('#form-paste-link').waitFor({ state: 'visible' });
  await g.verifierLargeur(appli, 'connexion, lien à coller');
  const lien = await lienDuMail('paul@exemple.fr', avant);

  // 1. Il touche quand même le lien : Safari s'ouvre (déjà connecté là-bas). Le code du lien ne doit pas être
  //    consommé : l'appli installée en a encore besoin.
  await safari.page.goto(lien);
  await g.attendreVue(safari, 'view-home');

  // 2. L'appli a été fermée entre-temps (il est allé dans ses e-mails) : rouverte, le champ pour coller est encore là.
  await p.reload();
  await g.attendreVue(appli, 'view-login');
  await p.locator('#form-paste-link').waitFor({ state: 'visible' });
  assert.strictEqual(await p.inputValue('#login-email'), 'paul@exemple.fr', 'adresse gardée');

  // 3. Autre chose que le lien collé : un mot clair, rien de cassé.
  await p.fill('#paste-link', 'https://www.exemple.fr/pas-le-bon-lien');
  await p.click('#form-paste-link button[type=submit]');
  await p.locator('#login-error').waitFor({ state: 'visible' });
  assert.match(await p.locator('#login-error').innerText(), /Ce n'est pas le lien de connexion/);

  // 4. Le bon lien, collé avec un espace et un retour à la ligne autour (copie depuis l'e-mail) : connecté, la famille
  //    s'ouvre, sans « Vos informations ».
  await p.fill('#paste-link', `  ${lien}\n`);
  await p.click('#form-paste-link button[type=submit]');
  await p.waitForFunction(() => document.getElementById('view-login').hidden
    || !/Ce n'est pas le lien/.test(document.getElementById('login-error').textContent), null, { timeout: 30_000 });
  assert.strictEqual(await p.locator('#login-error').isVisible() ? await p.locator('#login-error').innerText() : '', '', 'aucune erreur après le bon lien');
  await arriveSurAccueil(appli, 'l\'appli installée ouvre la famille');
  assert.strictEqual(mailsA('paul@exemple.fr').length >= 1, true);
});

test('iPhone : lien demandé dans l\'appli installée mais ouvert dans Safari jamais connecté : « Copier le lien pour l\'appli »', async (t) => {
  if (banc.nonCouvert('chromium', 'appli de l\'écran d\'accueil d\'un iPhone : seulement sous WebKit (agent iPhone)')) { t.skip('iPhone seulement'); return; }
  const julie = await banc.telephone('Julie');
  await g.inscrire(julie, 'julie@exemple.fr', 'Julie');
  // Julie est connue. Sur son iPhone neuf : appli installée (vide), Safari jamais connecté.
  const appli = await banc.telephone('Julie, appli installée');
  await appli.context.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true });
  });
  await g.ouvrir(appli);
  await g.attendreVue(appli, 'view-login');
  const avant = (await g.codesEmail('julie@exemple.fr')).length;
  await appli.page.fill('#login-email', 'julie@exemple.fr');
  await appli.page.click('#btn-email');
  await appli.page.locator('#form-paste-link').waitFor({ state: 'visible' });
  const lien = await lienDuMail('julie@exemple.fr', avant);

  const safari = await banc.telephone('Julie dans Safari');
  await safari.context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await safari.page.goto(lien);
  await g.attendreVue(safari, 'view-link-email');
  await safari.page.locator('#link-ios').waitFor({ state: 'visible' });
  await g.verifierLargeur(safari, 'Confirmez votre adresse, sur iPhone');
  await safari.page.click('#btn-copy-link');
  const mot = await g.texteFenetre(safari);
  assert.match(mot, /Lien copié|Touchez la barre d'adresse/);
  await g.repondre(safari, 'OK');

  await appli.page.fill('#paste-link', lien);
  await appli.page.click('#form-paste-link button[type=submit]');
  await appli.page.waitForFunction(() => document.getElementById('view-login').hidden, null, { timeout: 30_000 });
  assert.notStrictEqual(await g.vue(appli), 'view-link-email');
});
