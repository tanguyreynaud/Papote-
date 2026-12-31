// Clavier HAUT sur un téléphone tenu debout (Tanguy, 09/12, Chrome d'Android, « Envoyer une vidéo ») : avec la barre
// de suggestions et celle des mots de passe, le clavier prend plus de la moitié de l'écran. La page qui reste est
// alors PLUS LARGE QUE HAUTE (412 × 377 sur son téléphone) : le navigateur la dit « couchée », et tout ce qui était
// prévu pour le téléphone couché s'enclenchait (la vidéo à gauche, le champ et Envoyer écrasés à droite).
// L'essai clavier d'avant (clavier-bas) retirait 334 px à un écran de 844 : il restait 510 px de haut pour 390 de
// large, toujours « debout ». Il ne pouvait pas le voir.
//
// Ici, pour chaque écran où l'on écrit : le clavier ouvert laisse une page plus large que haute, et
// - rien ne bouge de gauche à droite (même place, même largeur qu'avant le clavier) ;
// - le champ où l'on écrit reste à l'écran, sans rien dessus ;
// - la barre du bas reste cachée ; rien ne dépasse en largeur.
// PAPOTE_CAPTURES_CLAVIER=<dossier> : une capture de chaque écran, clavier ouvert.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');
const tablette = require('../tablette');
banc.brancher();

const CAPTURES = g.CAPTURES_CLAVIER;
// Le téléphone de Tanguy (412 × 915, il reste 377 px au-dessus du clavier) et un petit Android.
const TELEPHONES = [{ largeur: 412, hauteur: 915, reste: 340 }, { largeur: 360, hauteur: 740, reste: 290 }];

const { clavierHaut, clavierRange: ranger } = g;

async function telephone(nom, tel) {
  const t = await banc.telephone(nom, { largeur: tel.largeur, hauteur: tel.hauteur, android: true });
  t.largeur = tel.largeur; t.hauteur = tel.hauteur; t.reste = tel.reste;
  return t;
}

for (const tel of TELEPHONES) {
  const taille = `${tel.largeur} × ${tel.hauteur}`;

  test(`Clavier haut (${taille}) : envoyer une vidéo, une photo, un message, un rappel, un anniversaire`, async () => {
    const julie = await telephone('Julie', tel);
    await g.familleInstallee(julie, { email: `julie.clavier${tel.largeur}@exemple.fr`, prenom: 'Julie' });
    const p = julie.page;
    const defauts = [];

    // Le cas vu par Tanguy : vidéo choisie, légende touchée.
    await g.ouvrirTuile(julie, 'videos');
    await p.click('.fab[data-add="video"]');
    await p.locator('#video-hint').waitFor({ state: 'visible' });
    await p.setInputFiles('#in-video-gallery', await g.video({ secondes: 2, largeur: 240, hauteur: 320, page: p }));
    await g.visible(julie, '#btn-send').waitFor();
    await p.waitForFunction(() => document.getElementById('video-preview').readyState >= 1);
    defauts.push(...await clavierHaut(julie, 'Envoyer une vidéo', '#post-text', '#sheet-post'));
    // Refilmer, Galerie et Envoyer gardent toute la largeur de la feuille.
    const [paire, envoyer, feuille] = await Promise.all(['#sheet-post .paire', '#btn-send', '#sheet-post .sheet-body'].map((s) => g.visible(julie, s).first().boundingBox()));
    if (envoyer.width < feuille.width * 0.8) defauts.push(`Envoyer une vidéo : « Envoyer » écrasé (${Math.round(envoyer.width)} px sur ${Math.round(feuille.width)})`);
    if (paire.width < feuille.width * 0.8) defauts.push(`Envoyer une vidéo : Refilmer et Galerie écrasés (${Math.round(paire.width)} px sur ${Math.round(feuille.width)})`);
    await ranger(julie);
    await p.click('#post-close');
    await g.repondre(julie, 'Ne pas envoyer');
    await p.locator('#sheet-post').waitFor({ state: 'hidden' });

    await p.click('#view-videos .back');
    await g.attendreVue(julie, 'view-home');
    await p.click('.nav-item[data-page="photos"]');
    await g.attendreVue(julie, 'view-photos');
    await p.click('.fab[data-add="photo"]');
    await p.locator('#sheet-post').waitFor({ state: 'visible' });
    await p.setInputFiles('#in-photo-gallery', await g.photo({ texte: 'Clavier' }));
    await g.visible(julie, '#btn-send').waitFor();
    defauts.push(...await clavierHaut(julie, 'Envoyer une photo', '#post-text', '#sheet-post'));
    await ranger(julie);
    await p.click('#post-close');
    await g.repondre(julie, 'Ne pas envoyer');
    await p.locator('#sheet-post').waitFor({ state: 'hidden' });

    await p.click('.nav-item[data-tab="home"]');
    await g.attendreVue(julie, 'view-home');
    await g.ouvrirTuile(julie, 'messages');
    defauts.push(...await clavierHaut(julie, 'Messages', '#message-text', '#view-messages'));
    await ranger(julie);

    await p.click('#view-messages .back');
    await g.attendreVue(julie, 'view-home');
    await g.ouvrirTuile(julie, 'agenda');
    await p.click('#add-reminder');
    await p.locator('#sheet-reminder').waitFor({ state: 'visible' });
    defauts.push(...await clavierHaut(julie, 'Rappel', '#rem-title', '#sheet-reminder'));
    await ranger(julie);
    // Anniversaires : leur page à part depuis le 21/12.
    await p.click('#reminder-close');
    await p.locator('#sheet-reminder').waitFor({ state: 'hidden' });
    await g.retourAccueil(julie);
    await g.ouvrirTuile(julie, 'anniversaires');
    await p.click('#add-birthday');
    await p.locator('#sheet-reminder').waitFor({ state: 'visible' });
    defauts.push(...await clavierHaut(julie, 'Anniversaire', '#bday-name', '#sheet-reminder'));
    await ranger(julie);

    assert.deepStrictEqual(defauts, [], defauts.join('\n'));
  });

  test(`Clavier haut (${taille}) : réglages, profil, inviter`, async () => {
    const julie = await telephone('Julie', tel);
    await g.familleInstallee(julie, { email: `julie.reglages${tel.largeur}@exemple.fr`, prenom: 'Julie' });
    const p = julie.page;
    const defauts = [];
    const modifier = async (carte) => {
      await p.click(`#${carte} .setting-modify`);
      await p.locator(`[data-reglage="${carte}"]`).waitFor({ state: 'visible' });
      await p.waitForTimeout(450);
    };

    await p.click('#nav-reglages');
    await g.attendreVue(julie, 'view-settings');
    await p.click('#family-name-card h2');
    await p.locator('#form-family-name').waitFor();
    await p.waitForTimeout(450);
    defauts.push(...await clavierHaut(julie, 'Nom de la tablette', '#family-name', '#view-settings'));
    await ranger(julie);
    await p.goBack();

    await modifier('meteo-card');
    await p.locator('#opt-meteo').setChecked(true);
    defauts.push(...await clavierHaut(julie, 'Météo, ville ou code postal', '#meteo-ville', '#view-settings'));
    await ranger(julie);
    await p.goBack();

    await g.retourAccueil(julie);
    await p.click('#btn-invite');
    await g.attendreVue(julie, 'view-invite');
    await p.locator('#invite-email-card').waitFor({ state: 'visible' });
    // Les visages arrivent des bords à l'ouverture (29/12) : on mesure le clavier, pas leur arrivée.
    await p.evaluate(() => Promise.all(document.getElementById('invite-scene').getAnimations({ subtree: true }).map((a) => a.finished)));
    defauts.push(...await clavierHaut(julie, 'Inviter, par e-mail', '#invite-email', '#view-invite'));
    await ranger(julie);

    await p.click('#view-invite .back');
    await g.ouvrirProfil(julie);
    await modifier('my-name-card');
    defauts.push(...await clavierHaut(julie, 'Mon prénom', '#my-name', '#view-profile'));
    await ranger(julie);
    await p.goBack();
    await modifier('my-tel-card');
    defauts.push(...await clavierHaut(julie, 'Mon numéro', '#my-tel', '#view-profile'));
    await ranger(julie);

    assert.deepStrictEqual(defauts, [], defauts.join('\n'));
  });

  test(`Clavier haut (${taille}) : connexion, « Vos informations », code famille`, async () => {
    const paul = await telephone('Paul', tel);
    const p = paul.page;
    const defauts = [];
    await g.ouvrir(paul);
    await g.attendreVue(paul, 'view-login');
    defauts.push(...await clavierHaut(paul, 'Connexion, adresse e-mail', '#login-email', '#view-login'));
    await ranger(paul);
    await g.seConnecter(paul, `paul.clavier${tel.largeur}@exemple.fr`);
    await g.attendreVue(paul, 'view-moi');
    defauts.push(...await clavierHaut(paul, 'Vos informations, prénom', '#moi-prenom', '#view-moi'));
    await ranger(paul);
    await p.fill('#moi-prenom', 'Paul');
    await g.moiSuite(paul);
    await p.click('#moi-sans');
    await g.moiPage(paul, 'tel');
    defauts.push(...await clavierHaut(paul, 'Vos informations, numéro', '#moi-tel', '#view-moi'));
    await ranger(paul);
    await p.click('#moi-retour');
    await p.click('#moi-retour');
    await g.remplirMoi(paul, { prenom: 'Paul', genre: 'homme' });
    await p.locator('#join-code').waitFor({ state: 'visible' });
    defauts.push(...await clavierHaut(paul, 'Code famille', '#join-code', 'body'));
    await ranger(paul);
    assert.deepStrictEqual(defauts, [], defauts.join('\n'));
  });
}

// 3e passe (10/12) : les champs que les essais du dessus ne touchaient pas. Code à 6 chiffres et lien collé (appli
// installée sur iPhone), nom de la personne d'une famille préparée, année d'un anniversaire, mot de passe du Wi-Fi.
const iphoneInstalle = (t) => t.context.addInitScript(() => {
  Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', configurable: true });
  Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true });
});
for (const tel of TELEPHONES) {
  const taille = `${tel.largeur} × ${tel.hauteur}`;
  test(`Clavier haut (${taille}) : code à 6 chiffres, lien collé, nom de la personne, année, mot de passe du Wi-Fi`, async () => {
    const defauts = [];
    // Code à 6 chiffres (appli installée sur iPhone).
    const lea = await telephone('Léa', tel);
    await iphoneInstalle(lea);
    await g.ouvrir(lea);
    await g.attendreVue(lea, 'view-login');
    await lea.page.fill('#login-email', `lea.clavier${tel.largeur}@exemple.fr`);
    await lea.page.click('#btn-email');
    await g.attendreVue(lea, 'view-code');
    defauts.push(...await clavierHaut(lea, 'Code à 6 chiffres', '#login-code', '#view-code'));
    await ranger(lea);

    // Lien collé (même appli, sans code).
    const zoe = await telephone('Zoé', tel);
    await iphoneInstalle(zoe);
    await g.sansCode(zoe);
    await g.ouvrir(zoe);
    await g.attendreVue(zoe, 'view-login');
    await zoe.page.fill('#login-email', `zoe.clavier${tel.largeur}@exemple.fr`);
    await zoe.page.click('#btn-email');
    await zoe.page.locator('#form-paste-link').waitFor({ state: 'visible' });
    defauts.push(...await clavierHaut(zoe, 'Lien collé', '#paste-link', '#form-paste-link'));
    await ranger(zoe);

    // Nom de la personne (famille préparée par la commande).
    const email = `anne.clavier${tel.largeur}@exemple.fr`;
    const anne = await telephone('Anne', tel);
    await g.inscrire(anne, email, 'Anne');
    const tab = await g.tabletteAllumee({ commande: { email } });
    const { fid: fidPrep } = await g.lire(`pairings/${tab.code}`);
    const famille = await g.lire(`families/${fidPrep}`);
    await g.ouvrir(anne, `?code=${famille.code}`);
    await g.attendreVue(anne, 'view-invited', 30_000);
    await anne.page.locator('#invited-rejoindre').click();
    await g.attendreVue(anne, 'view-home', 30_000);
    await anne.page.locator('#nom-prepare').waitFor({ state: 'visible' });
    await anne.page.waitForTimeout(600);
    // Marge 3 px : sous le clavier (donc hors de vue), les cases de l'accueil se resserrent de 2 px (écran court).
    defauts.push(...await clavierHaut(anne, 'Nom de la personne', '#nom-prepare-input', '#view-home', { marge: 3 }));
    await ranger(anne);

    // Année d'un anniversaire, mot de passe du Wi-Fi.
    const julie = await telephone('Julie', tel);
    const { fid } = await g.familleInstallee(julie, { email: `julie.oublies${tel.largeur}@exemple.fr`, prenom: 'Julie' });
    const p = julie.page;
    await g.ouvrirTuile(julie, 'anniversaires');
    await p.click('#add-birthday');
    await p.locator('#sheet-reminder').waitFor({ state: 'visible' });
    defauts.push(...await clavierHaut(julie, 'Anniversaire, année', '#bday-year', '#sheet-reminder'));
    await ranger(julie);
    await p.click('#reminder-close');
    await p.locator('#sheet-reminder').waitFor({ state: 'hidden' });

    const tablette = (await g.liste(`families/${fid}/members`)).find((m) => m.role === 'tablette');
    await banc.s.db.doc(`families/${fid}/members/${tablette.id}`).update({ lastOnline: banc.s.Timestamp.now(), wifi: { ssid: 'Livebox-Emma' } });
    await p.click('#view-agenda .back');
    await g.attendreVue(julie, 'view-home');
    await g.ouvrirTuile(julie, 'settings');
    await p.locator('#wifi-current', { hasText: 'Livebox-Emma' }).waitFor();
    await p.click('#wifi-modify');
    const scan = await g.attendreBase(async () => (await g.liste(`families/${fid}/commands`)).find((c) => c.type === 'wifiScan' && c.state === 'pending'), 'ordre wifiScan');
    await banc.s.db.doc(`families/${fid}/commands/${scan.id}`).update({
      state: 'done', doneAt: banc.s.Timestamp.now(),
      reseaux: [{ ssid: 'Livebox-Emma', security: 'wpa2', signal: 4 }, { ssid: 'Freebox-Jardin', security: 'wpa2', signal: 3 }],
    });
    const ligne = p.locator('#wifi-list .wifi-item', { hasText: 'Freebox-Jardin' });
    await ligne.locator('.wifi-choice').click();
    await ligne.locator('input.mdp-wifi').waitFor();
    defauts.push(...await clavierHaut(julie, 'Mot de passe du Wi-Fi', '#wifi-list .wifi-join input.mdp-wifi', '#wifi-list'));
    await ranger(julie);

    assert.deepStrictEqual(defauts, [], defauts.join('\n'));
  });
}

// iPhone (3e passe, 10/12) : le clavier passe PAR-DESSUS la page sans la raccourcir ; seule la partie visible
// (visualViewport) rétrécit. Ni Chromium ni le WebKit de Playwright n'ont de clavier : la partie visible est simulée
// ici comme Safari d'iPhone la donne (iPhone 15 : 659 px de page, 399 au-dessus du clavier), la page gardant sa hauteur.
// Avant : l'appli ne voyait jamais le clavier ouvert sur iPhone ; la feuille « Envoyer une photo » restait collée au
// bas de la page, son « Envoyer » sous le clavier, et la zone d'écriture des Messages aussi.
const vueSimulee = (t) => t.context.addInitScript(() => {
  const cible = new EventTarget();
  const etat = { height: null, offsetTop: 0 };
  for (const [k, f] of Object.entries({
    height: () => etat.height ?? innerHeight, width: () => innerWidth, offsetTop: () => etat.offsetTop, offsetLeft: () => 0,
    pageTop: () => scrollY + etat.offsetTop, pageLeft: () => scrollX, scale: () => 1,
  })) Object.defineProperty(cible, k, { get: f });
  Object.defineProperty(window, 'visualViewport', { value: cible, configurable: true });
  window.__clavierIphone = (haut, dessus = 0) => { etat.height = haut; etat.offsetTop = dessus; cible.dispatchEvent(new Event('resize')); };
});
test('iPhone, clavier par-dessus la page : la feuille, son « Envoyer » et la zone des Messages restent au-dessus du clavier', async () => {
  const julie = await banc.telephone('Julie (iPhone)');
  await vueSimulee(julie);
  await g.familleInstallee(julie, { email: 'julie.iphone.clavier@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  const haut = await p.evaluate(() => innerHeight);
  const reste = haut - 260;
  const releve = (sels) => p.evaluate((l) => {
    const r = {};
    for (const s of l) { const e = [...document.querySelectorAll(s)].find((x) => x.getClientRects().length); if (e) { const b = e.getBoundingClientRect(); r[s] = { haut: Math.round(b.top), bas: Math.round(b.bottom) }; } }
    const html = document.documentElement;
    return { r, ouvert: html.classList.contains('clavier-ouvert'), dessus: html.classList.contains('clavier-dessus'), barre: !!document.getElementById('nav')?.getClientRects().length, page: innerHeight };
  }, sels);
  const defauts = [];
  const juger = (nom, e, sels) => {
    if (!e.ouvert) defauts.push(`${nom} : l'appli ne voit pas le clavier ouvert`);
    if (e.barre) defauts.push(`${nom} : la barre du bas est encore là`);
    for (const s of sels) {
      const b = e.r[s];
      if (!b) defauts.push(`${nom} : ${s} introuvable`);
      else if (b.bas > reste + 1 || b.haut < 0) defauts.push(`${nom} : ${s} sous le clavier ou hors de l'écran (de ${b.haut} à ${b.bas}, visible jusqu'à ${reste})`);
    }
  };

  await p.click('.nav-item[data-page="photos"]');
  await g.attendreVue(julie, 'view-photos');
  await p.click('.fab[data-add="photo"]');
  await p.locator('#sheet-post').waitFor({ state: 'visible' });
  await p.setInputFiles('#in-photo-gallery', await g.photo({ texte: 'iPhone' }));
  await g.visible(julie, '#btn-send').waitFor();
  await p.locator('#post-text').tap();
  await p.evaluate((h) => window.__clavierIphone(h), reste);
  await p.waitForTimeout(400);
  // Comme Safari : le champ est amené dans la partie visible.
  await p.evaluate(() => document.activeElement.scrollIntoView({ block: 'nearest' }));
  await p.waitForTimeout(200);
  if (CAPTURES) { fs.mkdirSync(CAPTURES, { recursive: true }); await p.screenshot({ path: path.join(CAPTURES, 'iphone-envoyer-une-photo.png') }); }
  juger('Envoyer une photo', await releve(['#post-text', '#btn-send', '#post-close']), ['#post-text', '#post-close']);
  // « Envoyer » : au-dessus du clavier, ou atteignable en faisant défiler la feuille, jamais sous le clavier.
  const envoi = await p.evaluate(() => { const b = document.getElementById('btn-send'); const f = b.closest('.sheet-body'); return { bas: Math.round(f.getBoundingClientRect().bottom) }; });
  if (envoi.bas > reste + 1) defauts.push(`Envoyer une photo : le bas de la feuille est sous le clavier (${envoi.bas} pour ${reste})`);
  await p.evaluate(() => window.__clavierIphone(null));
  await p.locator('#post-text').evaluate((e) => e.blur());
  await p.waitForTimeout(300);
  const ferme = await releve([]);
  if (ferme.ouvert || ferme.dessus) defauts.push('clavier refermé : l\'appli le croit encore ouvert');
  await p.click('#post-close');
  await g.repondre(julie, 'Ne pas envoyer');
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });

  await p.click('.nav-item[data-tab="home"]');
  await g.attendreVue(julie, 'view-home');
  await g.ouvrirTuile(julie, 'messages');
  await p.locator('#message-text').tap();
  await p.evaluate((h) => window.__clavierIphone(h), reste);
  await p.waitForTimeout(400);
  if (CAPTURES) await p.screenshot({ path: path.join(CAPTURES, 'iphone-messages.png') });
  juger('Messages', await releve(['#message-text', '.chat-bar']), ['#message-text', '.chat-bar']);
  await p.evaluate(() => window.__clavierIphone(null));
  await p.locator('#message-text').evaluate((e) => e.blur());

  assert.deepStrictEqual(defauts, [], defauts.join('\n'));
});

test('Clavier haut ouvert sur un message, Mamie appelle : le clavier se range, l\'écran d\'appel reste debout', async () => {
  const tel = TELEPHONES[0];
  const julie = await telephone('Julie', tel);
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie.appel.clavier@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie.appel.clavier@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);
  await g.ouvrirTuile(julie, 'messages');
  await julie.page.locator('#message-text').tap();
  await julie.page.setViewportSize({ width: tel.largeur, height: tel.reste });
  await julie.page.waitForTimeout(300);
  await tablette.appeler(mamie, { vers: uid });
  await julie.page.locator('#incoming').waitFor({ state: 'visible' });
  await julie.page.waitForTimeout(300);
  // Le champ est lâché : sur un vrai téléphone, le clavier se range et l'écran d'appel a toute la hauteur.
  assert.strictEqual(await julie.page.evaluate(() => document.activeElement && document.activeElement.id), '', 'le champ est lâché quand l\'appel arrive (le clavier se range)');
  if (CAPTURES) await julie.page.screenshot({ path: path.join(CAPTURES, `${tel.largeur}-appel-entrant.png`) });
  await julie.page.setViewportSize({ width: tel.largeur, height: tel.hauteur });
  // L'écran d'appel est debout : la photo au-dessus du nom, pas à côté.
  const [face, nom] = await Promise.all(['#incoming-face', '#incoming-name'].map((s) => julie.page.locator(s).boundingBox()));
  assert.ok(face.y + face.height <= nom.y + 1, 'la photo est au-dessus du nom (écran debout)');
  await julie.page.click('#incoming-decline');
  await julie.page.locator('#incoming').waitFor({ state: 'hidden' });
  await mamie.arreterRelais();
});

// ---------- Le chat d'aide dans l'appli (bulle chat-support.js du site, branche main) ----------
const VITRINE = process.env.PAPOTE_VITRINE || path.join(__dirname, '..', '.fonctions', 'vitrine');
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'POST, OPTIONS' };
const LONGUE = 'Voici ce que vous pouvez faire. '.repeat(12);

test('Chat d\'aide, clavier haut : le premier toucher sur « Envoyer » envoie, la conversation reste en bas, rien ne se casse', async () => {
  const tel = TELEPHONES[0];
  const julie = await telephone('Julie', tel);
  const code = fs.readFileSync(path.join(VITRINE, 'chat-support.js'), 'utf8');
  await julie.context.route('https://mapapote.fr/chat-support.js', (r) => r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript' },
    body: code.replace("'app.mapapote.fr']", "'app.mapapote.fr', 'localhost']") }));
  await julie.context.route('https://mapapote.fr/chat-declaration.js', (r) => r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript' }, body: '' }));
  let recues = 0;
  await julie.context.route(/supportChat/, (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    recues++;
    return r.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify({ reponse: LONGUE }) });
  });
  await g.familleInstallee(julie, { email: 'julie.chat.clavier@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await p.click('#nav-aide');
  await g.attendreVue(julie, 'view-support');
  await p.click('#support-assistant');
  await p.locator('.ps-panneau.ps-ouvert').waitFor();
  await p.waitForTimeout(500);
  const zone = '.ps-saisie textarea';
  const envoyer = '.ps-saisie button[type=submit]';
  // Qui a la main au moment où le toucher sur « Envoyer » est compté : ce doit être encore le champ (rien n'a bougé).
  await p.evaluate(([z, b]) => {
    window.__main = [];
    document.querySelector(b).addEventListener('click', () => window.__main.push(document.activeElement === document.querySelector(z)));
  }, [zone, envoyer]);

  for (let tour = 1; tour <= 3; tour++) {
    const defauts = await clavierHaut(julie, `Chat d'aide, question ${tour}`, zone, '.ps-panneau', { marge: 20 });
    assert.deepStrictEqual(defauts.filter((d) => !/barre du bas/.test(d)), [], defauts.join('\n'));
    // Clavier ouvert : la fin de la conversation est juste au-dessus du champ (à partir du 2e tour, elle défile).
    const fond = await p.evaluate(() => { const f = document.querySelector('.ps-fil'); return Math.round(f.scrollHeight - f.scrollTop - f.clientHeight); });
    if (/hautVu/.test(code)) assert.ok(fond <= 2, `question ${tour} : clavier ouvert, la conversation n'est pas en bas (il reste ${fond} px sous l'écran)`);
    await p.locator(zone).pressSequentially(`Question ${tour}`);
    await p.locator(envoyer).tap(); // UN seul toucher
    await p.waitForFunction((n) => document.querySelectorAll('.ps-msg.ps-moi, .ps-msg.ps-user, .ps-msg').length >= n * 2, tour, { timeout: 5000 }).catch(() => {});
    await p.waitForTimeout(300);
    assert.strictEqual(recues, tour, `question ${tour} : partie au premier toucher`);
    assert.strictEqual((await p.evaluate(() => window.__main))[tour - 1], true, `question ${tour} : le champ garde la main pendant le toucher (rien ne bouge sous le doigt)`);
    // Puis le clavier se range tout seul (champ lâché).
    assert.strictEqual(await p.evaluate((z) => document.activeElement === document.querySelector(z), zone), false, `question ${tour} : envoyée, le clavier se range`);
    await ranger(julie);
    await p.waitForTimeout(1500); // la réponse s'écrit
  }
  // Long message en cours d'écriture, clavier refermé par le Retour d'Android puis rouvert (Tanguy, 09/12 : « ça me
  // met en plein milieu et pas à la fin de mon message ») : on reste à la fin du texte, là où l'on écrit.
  const finDuTexte = () => p.evaluate((z) => { const e = document.querySelector(z); return Math.round(e.scrollHeight - e.scrollTop - e.clientHeight); }, zone);
  await p.locator(zone).tap();
  await p.setViewportSize({ width: tel.largeur, height: tel.reste });
  await p.waitForTimeout(300);
  await p.locator(zone).pressSequentially('Bonjour, la tablette de ma grand-mère ne sonne plus quand je l\'appelle. '.repeat(8), { delay: 0 });
  await p.waitForTimeout(200);
  if (/finZone/.test(code)) assert.ok(await finDuTexte() <= 2, `long message : la fin du texte se voit pendant qu'on écrit (reste ${await finDuTexte()} px)`);
  for (const [hauteur, quand] of [[tel.hauteur, 'clavier refermé par Retour'], [tel.reste, 'clavier rouvert']]) {
    await p.setViewportSize({ width: tel.largeur, height: hauteur });
    await p.waitForTimeout(400);
    const reste = await finDuTexte();
    if (CAPTURES) await p.screenshot({ path: path.join(CAPTURES, `${tel.largeur}-chat-long-message-${quand.replace(/[^a-z]+/gi, '-')}.png`) });
    if (/finZone/.test(code) || process.env.PAPOTE_FORCER) assert.ok(reste <= 2, `long message, ${quand} : on n'est plus à la fin du texte (reste ${reste} px en dessous)`);
    const fond = await p.evaluate(() => { const f = document.querySelector('.ps-fil'); return Math.round(f.scrollHeight - f.scrollTop - f.clientHeight); });
    if (/finZone/.test(code) && hauteur === tel.reste) assert.ok(fond <= 2, `long message, ${quand} : la conversation n'est pas en bas (${fond} px)`);
  }
  assert.ok(await p.evaluate(() => window.papoteChat.estOuvert()), 'le chat reste ouvert');
});

test('Messages, clavier haut : le premier toucher sur « Envoyer » envoie, le champ garde la main pendant le toucher', async () => {
  const tel = TELEPHONES[0];
  const julie = await telephone('Julie', tel);
  const { fid } = await g.familleInstallee(julie, { email: 'julie.msg.clavier@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await g.ouvrirTuile(julie, 'messages');
  await p.locator('#message-text').tap();
  await p.setViewportSize({ width: tel.largeur, height: tel.reste });
  await p.waitForTimeout(300);
  await p.locator('#message-text').pressSequentially('Coucou Mamie');
  await p.evaluate(() => { document.querySelector('#form-message button[type=submit]').addEventListener('click', () => { window.__main = document.activeElement.id; }); });
  await p.locator('#form-message button[type=submit]').tap();
  await g.attendreBase(async () => { const l = (await g.liste(`families/${fid}/posts`)).filter((x) => x.text === 'Coucou Mamie'); return l.length ? l : null; }, 'message parti au premier toucher');
  assert.strictEqual(await p.evaluate(() => window.__main), 'message-text', 'le champ garde la main pendant le toucher');
  await p.waitForTimeout(200);
  assert.notStrictEqual(await p.evaluate(() => document.activeElement.id), 'message-text', 'message parti : le clavier se range');
});

// ---------- 4e passe (10/12) ----------

// iPhone, clavier par-dessus la page : TOUT ce qui est fixé en bas se pose sur la partie visible (petit message,
// fenêtre <dialog>), une liste ouverte sous un champ s'ouvre dans ce qui se voit, et la feuille ne « glisse » pas
// quand le clavier s'ouvre.
test('iPhone, clavier par-dessus la page : petit message, fenêtre, liste du jour et feuille restent dans la partie visible', async () => {
  const julie = await banc.telephone('Julie (iPhone 4e)');
  await vueSimulee(julie);
  await g.familleInstallee(julie, { email: 'julie.iphone.4e@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  const reste = (await p.evaluate(() => innerHeight)) - 300;
  const defauts = [];

  await g.ouvrirTuile(julie, 'anniversaires');
  await p.click('#add-birthday');
  await p.locator('#sheet-reminder').waitFor({ state: 'visible' });
  await p.waitForTimeout(700); // la feuille a fini d'arriver
  await p.locator('#bday-name').tap();
  // Mouvements de la feuille pendant que le clavier s'ouvre (« Rien de brusque » : jamais un glissement d'un coup).
  await p.evaluate(() => { window.__glisse = 0; const b = document.querySelector('#sheet-reminder .sheet-body'); const natif = b.animate.bind(b); b.animate = (...a) => { window.__glisse++; return natif(...a); }; });
  await p.evaluate((h) => window.__clavierIphone(h), reste);
  await p.waitForTimeout(400);
  if (await p.evaluate(() => window.__glisse)) defauts.push('feuille : elle glisse d\'un coup quand le clavier de l\'iPhone s\'ouvre');

  // Petit message pendant que le clavier est ouvert.
  const toast = await p.evaluate(() => { const t = document.getElementById('toast'); t.textContent = 'Essai'; t.hidden = false; const r = t.getBoundingClientRect(); const o = { bas: Math.round(r.bottom) }; t.hidden = true; return o; });
  if (toast.bas > reste) defauts.push(`petit message : sous le clavier (bas à ${toast.bas}, visible jusqu'à ${reste})`);

  // Fenêtre <dialog> (celles de l'admin) avec un champ et un bouton en bas.
  const fen = await p.evaluate(() => {
    const d = document.createElement('dialog');
    d.innerHTML = '<p style="height:300px">Texte</p><input id="essai-fen"><button type="submit" class="primary" id="essai-ok">Ajouter</button>';
    document.body.append(d); d.showModal();
    const r = document.getElementById('essai-ok').getBoundingClientRect(); const f = d.getBoundingClientRect();
    const o = { bouton: Math.round(r.bottom), bas: Math.round(f.bottom), haut: Math.round(f.top), defile: d.scrollHeight > d.clientHeight };
    d.close(); d.remove(); return o;
  });
  if (fen.bas > reste + 1 || fen.haut < 0) defauts.push(`fenêtre : sous le clavier (de ${fen.haut} à ${fen.bas}, visible jusqu'à ${reste})`);
  if (fen.bouton > reste + 1 && !fen.defile) defauts.push('fenêtre : son bouton est sous le clavier et elle ne défile pas');

  // En dernier (toucher la liste donne la main à son bouton). Liste du mois touchée, clavier encore ouvert : elle s'ouvre dans la partie visible.
  await p.evaluate(() => document.activeElement.scrollIntoView({ block: 'nearest' }));
  const mois = p.locator('#bday-month + .liste-papote');
  if (await mois.count()) {
    await mois.evaluate((b) => b.click());
    await p.waitForTimeout(200);
    const l = await p.evaluate(() => { const e = document.querySelector('.liste-papote-menu'); if (!e) return null; const r = e.getBoundingClientRect(); return { haut: Math.round(r.top), bas: Math.round(r.bottom) }; });
    if (!l) defauts.push('liste du mois : elle ne s\'ouvre pas');
    else if (l.bas > reste + 1 || l.haut < 0) defauts.push(`liste du mois : sous le clavier (de ${l.haut} à ${l.bas}, visible jusqu'à ${reste})`);
    await p.keyboard.press('Escape');
  } else defauts.push('liste du mois introuvable');

  await p.evaluate(() => window.__clavierIphone(null));
  await p.evaluate(() => document.activeElement?.blur());
  assert.deepStrictEqual(defauts, [], defauts.join('\n'));
});

// Téléphone tourné clavier ouvert : couché avec le clavier, puis remis debout (le clavier reste ouvert). La page fait
// alors 412 × 340, plus large que haute : l'appli ne doit pas croire le téléphone couché (barre du bas revenue).
// Les moteurs d'essai disent le téléphone « couché » dès que la page est plus large que haute : le vrai sens est
// donné ici comme le donne un vrai téléphone (screen.orientation).
test('Téléphone tourné clavier ouvert (Messages) : remis debout, l\'appli voit toujours le clavier, pas de barre du bas', async () => {
  const tel = TELEPHONES[0];
  const julie = await telephone('Julie (tourne)', tel);
  await julie.context.addInitScript(() => {
    window.__sens = 'portrait-primary';
    if (window.ScreenOrientation) Object.defineProperty(ScreenOrientation.prototype, 'type', { get: () => window.__sens, configurable: true });
  });
  await g.familleInstallee(julie, { email: 'julie.tourne@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await g.ouvrirTuile(julie, 'messages');
  await p.locator('#message-text').tap();
  // .clavier-ouvert : c'est elle qui cache la barre du bas (famille.css) ; Messages ouverts par leur tuile n'ont pas de barre.
  const etat = () => p.evaluate(() => ({ ouvert: document.documentElement.classList.contains('clavier-ouvert') }));
  await p.setViewportSize({ width: tel.largeur, height: tel.reste });
  await p.waitForTimeout(300);
  const defauts = [];
  let e = await etat();
  if (!e.ouvert) defauts.push('debout, clavier ouvert : l\'appli ne voit pas le clavier');
  // Couché, clavier ouvert.
  await p.evaluate(() => { window.__sens = 'landscape-primary'; });
  await p.setViewportSize({ width: tel.hauteur, height: 160 });
  await p.waitForTimeout(300);
  // Remis debout, clavier toujours ouvert.
  await p.evaluate(() => { window.__sens = 'portrait-primary'; });
  await p.setViewportSize({ width: tel.largeur, height: tel.reste });
  await p.waitForTimeout(300);
  e = await etat();
  if (!e.ouvert) defauts.push('remis debout, clavier ouvert : l\'appli ne voit plus le clavier (la barre du bas revient par-dessus le champ)');
  await p.setViewportSize({ width: tel.largeur, height: tel.hauteur });
  await p.locator('#message-text').evaluate((x) => x.blur());
  await p.waitForTimeout(300);
  e = await etat();
  if (e.ouvert) defauts.push('clavier refermé : l\'appli le croit encore ouvert');
  assert.deepStrictEqual(defauts, [], defauts.join('\n'));
});

// Mot en cours de frappe (souligné par le clavier d'Android) au moment de toucher « Envoyer » : il est validé AVANT
// l'envoi. Sinon le champ était vidé pendant que le clavier tenait encore son mot, et certains claviers (Samsung) le
// remettaient dans le champ : on croyait devoir toucher « Envoyer » une 2e fois.
test('Messages, mot en cours de frappe : validé avant l\'envoi, le message part entier au premier toucher', async () => {
  const tel = TELEPHONES[0];
  const julie = await telephone('Julie (frappe)', tel);
  const { fid } = await g.familleInstallee(julie, { email: 'julie.frappe@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await g.ouvrirTuile(julie, 'messages');
  await p.locator('#message-text').tap();
  await p.setViewportSize({ width: tel.largeur, height: tel.reste });
  await p.waitForTimeout(300);
  const cdp = await julie.context.newCDPSession(p);
  await cdp.send('Input.insertText', { text: 'Bisous ' });
  await cdp.send('Input.imeSetComposition', { text: 'Mamie', selectionStart: 5, selectionEnd: 5 });
  await p.evaluate(() => {
    window.__ordre = [];
    document.addEventListener('compositionend', () => window.__ordre.push('mot validé'));
    document.getElementById('form-message').addEventListener('submit', () => window.__ordre.push('envoi'));
  });
  await p.locator('#form-message button[type=submit]').tap();
  await g.attendreBase(async () => { const l = (await g.liste(`families/${fid}/posts`)).filter((x) => x.text === 'Bisous Mamie'); return l.length ? l : null; }, 'message entier parti au premier toucher');
  await p.waitForTimeout(300);
  const ordre = await p.evaluate(() => window.__ordre);
  assert.deepStrictEqual(ordre.slice(0, 2), ['mot validé', 'envoi'], `le mot doit être validé avant l'envoi (vu : ${ordre.join(', ')})`);
  assert.strictEqual(await p.evaluate(() => document.getElementById('message-text').value), '', 'le champ est vide après l\'envoi');
});
