// Session perdue et téléphone neuf (nuit du 02/12, « états jamais joués »). Sur iPhone, Safari efface tout ce que
// l'appli garde sur le téléphone après 7 jours sans visite, et l'appli de l'écran d'accueil ne partage rien avec
// Safari : le proche se reconnecte donc souvent sur un téléphone « vide ». Il doit retrouver sa famille tout de suite,
// sans refaire « Vos informations », même s'il avait choisi « Je n'ai pas de numéro » ou retiré sa photo (Tanguy, 03/12).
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
  return g.adresseDuLienMail(codes[codes.length - 1]);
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
  // L'anniversaire de Paul est rangé juste après son arrivée : on l'attend avant de compter.
  const annivs = (await g.attendreBase(async () => { const l = await g.liste(`families/${fid}/birthdays`); return l.length >= 2 && l; }, 'anniversaires de Julie et de Paul')).length;

  const paul2 = await reconnecter('Paul, téléphone vidé', 'paul@exemple.fr');
  await arriveSurAccueil(paul2, 'un proche déjà dans la famille ne refait pas « Vos informations »');
  // Rien n'a été réécrit ni ajouté : même fiche, pas de 2e anniversaire.
  await paul2.page.waitForTimeout(1500);
  const apres = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'paul@exemple.fr');
  for (const champ of ['name', 'genre', 'telephone', 'face', 'status', 'role']) assert.deepStrictEqual(apres[champ], avant[champ], `fiche inchangée (${champ})`);
  assert.strictEqual((await g.liste(`families/${fid}/birthdays`)).length, annivs, 'pas de 2e anniversaire');
  assert.strictEqual((await g.liste(`families/${fid}/members`)).filter((m) => m.email === 'paul@exemple.fr').length, 1, 'une seule fiche');
  // Le petit guide de bienvenue peut se remontrer sur ce téléphone vidé ; une fois fermé, « Envoyer une photo »
  // répond au premier toucher.
  await g.fermerAccueil(paul2);
  await paul2.page.click('#photo-nudge');
  await paul2.page.locator('#sheet-post').waitFor({ state: 'visible' });
});

// Tanguy, 03/12 : « si on revient on affiche ce qu'il y a sur Firebase ? » Oui : rien de ce que la famille partage
// n'est gardé seulement sur le téléphone. Téléphone vidé (Safari 7 jours, données du site effacées dans Chrome ou
// Firefox, téléphone neuf) : photos, proches et notifications reviennent du serveur.
test('Téléphone vidé : les photos, les proches et la cloche reviennent du serveur', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  await g.ouvrirTuile(julie, 'photos');
  await julie.page.click('.fab[data-add="photo"]');
  await julie.page.locator('#sheet-post').waitFor({ state: 'visible' });
  await julie.page.setInputFiles('#in-photo-gallery', [await g.photo({ texte: 'Noël', nom: 'noel.jpg' })]);
  await g.visible(julie, '#btn-send').waitFor();
  await julie.page.fill('#post-text', 'Le sapin est prêt');
  await julie.page.click('#btn-send');
  await julie.page.locator('#sheet-post').waitFor({ state: 'hidden', timeout: 60_000 });
  await g.attendreBase(async () => (await g.liste(`families/${fid}/posts`)).some((x) => x.text === 'Le sapin est prêt'));

  const paul2 = await reconnecter('Paul, téléphone vidé', 'paul@exemple.fr');
  await arriveSurAccueil(paul2, 'accueil direct');
  await g.fermerAccueil(paul2);
  await g.ouvrirTuile(paul2, 'photos');
  await paul2.page.waitForFunction(() => document.querySelectorAll('#view-photos img').length > 0
    && /Le sapin est prêt/.test(document.getElementById('view-photos').innerText), null, { timeout: 30_000 });
  await g.retourAccueil(paul2);
  await g.ouvrirFamille(paul2);
  await paul2.page.waitForFunction(() => /Julie/.test(document.getElementById('rg-famille').innerText)
    && /Paul/.test(document.getElementById('rg-famille').innerText), null, { timeout: 30_000 });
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
  await marc.page.selectOption('#moi-jour', '3');
  await marc.page.selectOption('#moi-mois', '4');
  await marc.page.selectOption('#moi-annee', '1990');
  await marc.page.click('#form-moi button[type=submit]');
  await g.repondre(marc, 'Continuer'); // « Continuer sans numéro ? » (17/12)
  await g.attendreVue(marc, 'view-join');
  await marc.page.click('#form-join button[type=submit]');
  await g.attendreVue(marc, 'view-pending');
  await g.ouvrirCarte(julie, '#badges-liste > .join-card:has-text("Marc")');
  await g.repondre(julie, 'Accepter', { fait: 'a rejoint la famille' });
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
  // Retirée de l'aperçu, écrite au toucher de « Enregistrer » (Tanguy, 14/12).
  await lea.page.click('[data-reglage="my-name-card"] button[type=submit]');
  await g.attendreBase(async () => !(await g.liste(`families/${fid}/members`)).find((m) => m.email === 'lea@exemple.fr').face, 'photo retirée');

  const lea2 = await reconnecter('Léa, téléphone vidé', 'lea@exemple.fr');
  await arriveSurAccueil(lea2, 'photo retirée : « Vos informations » ne revient pas');
});

test('iPhone, appli installée sur l\'écran d\'accueil, secours sans code : le lien de l\'e-mail se colle dans l\'appli', async (t) => {
  if (!banc.WEBKIT) { t.skip('appli de l\'écran d\'accueil d\'un iPhone : seulement sous WebKit'); return; }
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
  await g.sansCode(appli); // secours : e-mail à lien (le cas ordinaire, le code à 6 chiffres, est plus bas)
  await g.ouvrir(appli);
  await g.attendreVue(appli, 'view-login');
  assert.ok(await p.locator('#form-paste-link').isHidden(), 'rien à coller avant d\'avoir demandé un lien');
  const avant = (await g.codesEmail('paul@exemple.fr')).length;
  await p.fill('#login-email', 'paul@exemple.fr');
  await p.click('#btn-email');
  await p.locator('#email-sent').waitFor({ state: 'visible' });
  assert.match(await p.locator('#email-sent').innerText(), /parti à\s+paul@exemple\.fr/);
  assert.doesNotMatch(await p.locator('#email-sent').innerText(), /touchez/, 'dans l\'appli installée on ne dit pas de toucher le lien');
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
  if (!banc.WEBKIT) { t.skip('appli de l\'écran d\'accueil d\'un iPhone : seulement sous WebKit'); return; }
  const julie = await banc.telephone('Julie');
  await g.inscrire(julie, 'julie@exemple.fr', 'Julie');
  // Julie est connue. Sur son iPhone neuf : appli installée (vide), Safari jamais connecté.
  const appli = await banc.telephone('Julie, appli installée');
  await appli.context.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true });
  });
  await g.sansCode(appli); // secours : e-mail à lien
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
  // Le navigateur ne se connecte pas à la place de l'appli, et ne redemande pas l'adresse (03/12).
  await safari.page.locator('#link-appli').waitFor({ state: 'visible' });
  assert.match(await safari.page.locator('#form-link-email').innerText(), /Encore une étape/);
  assert.ok(await safari.page.locator('#link-email').isHidden(), 'pas d\'adresse à retaper');
  assert.ok(await safari.page.locator('#link-ios').isHidden(), 'un seul bouton pour copier');
  await g.verifierLargeur(safari, 'Encore une étape, sur iPhone');
  await safari.page.click('#btn-copy-appli');
  // Copié : écrit à la place de la consigne. Presse-papiers interdit par le navigateur : un mot dans une fenêtre.
  await safari.page.waitForFunction(() => document.getElementById('link-appli-titre').textContent === 'Lien copié' || document.querySelector('.dialog-back'));
  if (await safari.page.locator('.dialog-back').count()) {
    assert.match(await g.texteFenetre(safari), /Touchez la barre d'adresse/);
    await g.repondre(safari, 'OK');
  } else {
    assert.match(await safari.page.locator('#link-appli-texte').innerText(), /Ouvrez maintenant Papote depuis l'écran d'accueil et collez le lien\./);
  }

  await appli.page.fill('#paste-link', lien);
  await appli.page.click('#form-paste-link button[type=submit]');
  await appli.page.waitForFunction(() => document.getElementById('view-login').hidden, null, { timeout: 30_000 });
  assert.notStrictEqual(await g.vue(appli), 'view-link-email');
});

// Tanguy, 03/12 : dans l'appli installée sur l'écran d'accueil d'un iPhone, un lien d'e-mail ne peut pas ouvrir l'appli
// (il part dans le navigateur). L'e-mail donne un code à 6 chiffres, tapé sur une page à part.
test('iPhone, appli installée sur l\'écran d\'accueil : le code à 6 chiffres de l\'e-mail, sur sa page, rouvre la famille', async (t) => {
  if (!banc.WEBKIT) { t.skip('appli de l\'écran d\'accueil d\'un iPhone : seulement sous WebKit'); return; }
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const safari = await banc.telephone('Paul dans Safari');
  await g.rejoindre(julie, fid, safari, { email: 'paul@exemple.fr', prenom: 'Paul' });
  const appli = await banc.telephone('Paul, appli installée');
  await appli.context.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true });
  });
  const p = appli.page;
  await g.ouvrir(appli);
  await g.attendreVue(appli, 'view-login');
  assert.strictEqual(await p.locator('#btn-email').innerText(), 'Recevoir le code');
  const liens = (await g.codesEmail('paul@exemple.fr')).length;
  await p.fill('#login-email', 'paul@exemple.fr');
  await p.click('#btn-email');
  await g.attendreVue(appli, 'view-code');
  assert.match(await p.locator('#view-code').innerText(), /Entrez votre code\s+Envoyé à paul@exemple\.fr/);
  await g.verifierLargeur(appli, 'page du code, sur iPhone');
  const code = g.codeRecu('paul@exemple.fr');
  assert.match(code, /^\d{6}$/, 'l\'e-mail porte le code dans son objet');
  assert.strictEqual((await g.codesEmail('paul@exemple.fr')).length, liens, 'aucun lien fabriqué');
  // Le 6e chiffre valide tout seul : la famille s'ouvre, sans « Vos informations ».
  await p.locator('#login-code').pressSequentially(code);
  await arriveSurAccueil(appli, 'l\'appli installée ouvre la famille');
});

// Vrai iPhone, 03/12 : sur un nouveau téléphone, le petit guide de bienvenue s'ouvrait par-dessus ce qu'un lien de
// mail ou une notification venait d'ouvrir (« Merci ! », mandat SEPA, « Une photo pour Mamie ? ») : deux fenêtres
// l'une sur l'autre. Le lien passe d'abord ; le guide attend l'ouverture suivante.
test('Nouveau téléphone, appli ouverte par un lien : le petit guide ne s\'ouvre pas par-dessus, il vient à l\'ouverture suivante', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const guidePasVu = () => julie.page.evaluate(() => localStorage.removeItem('papote.guideVu'));
  // L'essai quitte la feuille d'envoi en ouvrant une autre adresse : le témoin « photo » le note, c'est voulu ici.
  banc.prevoirIncidents(/appli rechargée, feuille d'envoi ouverte/);
  // Notification « Une photo pour Mamie ? » : l'envoi d'une photo, seul.
  await guidePasVu();
  await g.ouvrir(julie, `?famille=${fid}&envoyer=photo`);
  await julie.page.locator('#sheet-post').waitFor({ state: 'visible' });
  await julie.page.waitForTimeout(1500);
  assert.strictEqual(await julie.page.locator('.guide-back').count(), 0, 'pas de guide par-dessus l\'envoi d\'une photo');
  // Retour du mandat SEPA : le message « C'est fait », seul.
  await guidePasVu();
  await g.ouvrir(julie, '?sepa=ok');
  await julie.page.locator('.dialog-back:not(.closing) .dialog').waitFor({ state: 'visible' });
  await julie.page.waitForTimeout(1500);
  assert.strictEqual(await julie.page.locator('.guide-back').count(), 0, 'pas de guide par-dessus « C\'est fait »');
  // Ouverture suivante, sans lien : le guide vient, et se ferme comme d'habitude.
  await g.ouvrir(julie);
  await julie.page.locator('.guide-back').waitFor({ state: 'visible' });
  await julie.page.click('.guide-back .guide-skip');
  await julie.page.locator('.guide-back').waitFor({ state: 'detached' });
});

// Vrai iPhone, 03/12 : « Une photo pour Mamie ? » touchée alors que la famille n'a pas d'abonnement. L'envoi ne
// s'ouvre pas, mais l'appli le dit : la page « Papote n'est pas encore activée », jamais un accueil muet.
test('Notification « Une photo pour Mamie ? », famille sans abonnement : la page « pas encore activée », pas un accueil muet', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await banc.s.db.doc(`families/${fid}`).update({ abonnement: { statut: 'aucun' } });
  await g.ouvrir(julie, `?envoyer=photo`);
  await g.attendreVue(julie, 'view-sans-abo');
  assert.match(await julie.page.locator('#view-sans-abo').innerText(), /Papote n'est pas encore activée/);
  assert.ok(await julie.page.locator('#sheet-post').isHidden());
});
