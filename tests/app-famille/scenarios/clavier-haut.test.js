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
    await p.setInputFiles('#in-video-gallery', await g.video({ secondes: 2, largeur: 240, hauteur: 320 }));
    await g.visible(julie, '#btn-send').waitFor();
    await p.waitForFunction(() => document.getElementById('video-preview').readyState >= 1);
    defauts.push(...await clavierHaut(julie, 'Envoyer une vidéo', '#post-text', '#sheet-post'));
    // Refilmer, Galerie et Envoyer gardent toute la largeur de la feuille.
    const [paire, envoyer, feuille] = await Promise.all(['#sheet-post .paire', '#btn-send', '#sheet-post .sheet-body'].map((s) => g.visible(julie, s).first().boundingBox()));
    if (envoyer.width < feuille.width * 0.8) defauts.push(`Envoyer une vidéo : « Envoyer » écrasé (${Math.round(envoyer.width)} px sur ${Math.round(feuille.width)})`);
    if (paire.width < feuille.width * 0.8) defauts.push(`Envoyer une vidéo : Refilmer et Galerie écrasés (${Math.round(paire.width)} px sur ${Math.round(feuille.width)})`);
    await ranger(julie);
    await p.click('#post-close');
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
    await p.click('#agenda-seg .seg[data-seg="birthday"]');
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
      await p.locator(`#${carte} .setting-edit`).waitFor({ state: 'visible' });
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
    defauts.push(...await clavierHaut(julie, 'Météo, code postal', '#meteo-cp', '#view-settings'));
    await ranger(julie);
    await p.goBack();

    await g.retourAccueil(julie);
    await p.click('#btn-invite');
    await g.attendreVue(julie, 'view-invite');
    await p.locator('#invite-email-card').waitFor({ state: 'visible' });
    defauts.push(...await clavierHaut(julie, 'Inviter par e-mail', '#invite-email', '#view-invite'));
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
    defauts.push(...await clavierHaut(paul, 'Vos informations, numéro', '#moi-tel', '#view-moi'));
    await ranger(paul);
    await g.remplirMoi(paul, { prenom: 'Paul', genre: 'homme' });
    await p.locator('#join-code').waitFor({ state: 'visible' });
    defauts.push(...await clavierHaut(paul, 'Code famille', '#join-code', 'body'));
    await ranger(paul);
    assert.deepStrictEqual(defauts, [], defauts.join('\n'));
  });
}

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
  const envoyer = '.ps-saisie button';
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
