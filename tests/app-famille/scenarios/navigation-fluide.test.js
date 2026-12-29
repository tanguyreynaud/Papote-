// Navigation fluide (Tanguy, 07/12, sur un vrai Android) :
// - la barre du bas ne « se rafraîchit » plus d'un onglet à l'autre (elle était cachée puis remontrée, et son fondu
//   d'entrée repartait à chaque toucher, sauf sur Accueil) ; l'Aide est dans la barre ;
// - un réglage ouvert pendant qu'un autre l'était arrive par son TITRE en haut de l'écran (avant : le bas du réglage) ;
//   le Retour du téléphone le referme (avant : retour à l'accueil) ; « Annuler » ramène là où l'on était ;
// - aucun champ ne prend la main tout seul (le clavier ne s'ouvre que sous le doigt) ;
// - appui long sur un message : un menu d'actions ; sur une photo : la barre des réactions (ap11, 21/12) ; la poubelle
//   est rouge.
const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');
banc.brancher();

const champActif = (t) => t.page.evaluate(() => {
  const a = document.activeElement;
  return a && a.matches('input:not([type=checkbox], [type=radio], [type=range]), textarea') ? a.id || a.className : '';
});

test('Barre du bas : jamais cachée ni refondue d\'un onglet à l\'autre ; Aide dans la barre ; retour = accueil', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie.nav@exemple.fr', prenom: 'Julie' });
  await julie.page.evaluate(() => { window.papoteChat = { ouvrir() {} }; });
  // Espion posé sur la barre : chaque fois qu'elle est cachée, et chaque fondu d'entrée qui repart.
  await julie.page.evaluate(() => {
    const nav = document.getElementById('nav');
    window.__nav = { cachee: 0, fondus: 0 };
    new MutationObserver(() => { if (nav.hidden) window.__nav.cachee++; }).observe(nav, { attributes: true, attributeFilter: ['hidden'] });
    nav.addEventListener('animationstart', (e) => { if (e.target === nav) window.__nav.fondus++; });
  });
  const parcours = ['.nav-item[data-page="photos"]', '#nav-reglages', '#nav-aide', '.nav-item[data-page="photos"]', '#nav-aide', '#nav-reglages', '.nav-item[data-tab="home"]', '#nav-aide'];
  for (const sel of parcours) {
    await julie.page.click(sel);
    await julie.page.waitForTimeout(450);
    assert.ok(await julie.page.locator('#nav').isVisible(), `barre visible après ${sel}`);
    assert.ok(await julie.page.locator(`${sel}.active`).count(), `${sel} allumé dans la barre`);
  }
  assert.deepStrictEqual(await julie.page.evaluate(() => window.__nav), { cachee: 0, fondus: 0 }, 'la barre ne clignote jamais');
  // Aide ouverte depuis la barre : pas de flèche (comme Photos et Réglages) ; retour = accueil.
  await g.attendreVue(julie, 'view-support');
  assert.strictEqual(await julie.page.locator('#view-support .page-head .back').isVisible(), false, 'pas de flèche depuis la barre');
  await julie.page.goBack();
  await g.attendreVue(julie, 'view-home');
  // « Besoin d'aide ? » de Réglages : l'Aide s'empile, avec sa flèche ; retour = Réglages ; Accueil de la barre = accueil.
  await julie.page.click('#nav-reglages');
  await g.attendreVue(julie, 'view-settings');
  await julie.page.click('#view-settings .aide-pastille');
  await g.attendreVue(julie, 'view-support');
  assert.ok(await julie.page.locator('#view-support .page-head .back').isVisible(), 'flèche retour depuis « Besoin d\'aide ? »');
  assert.ok(await julie.page.locator('#nav').isVisible(), 'la barre reste');
  await julie.page.goBack();
  await g.attendreVue(julie, 'view-settings');
  await julie.page.click('#view-settings .aide-pastille');
  await g.attendreVue(julie, 'view-support');
  await julie.page.click('.nav-item[data-tab="home"]');
  await g.attendreVue(julie, 'view-home');
  assert.strictEqual(await julie.page.evaluate(() => history.state?.niveau || 0), 0, 'revenu tout en bas de l\'historique');
});

test('Réglages : le titre du réglage ouvert arrive en haut, aucun clavier tout seul ; Retour et Annuler ramènent où l\'on était', async () => {
  const julie = await banc.telephone('Julie', { hauteur: 700 });
  await g.familleInstallee(julie, { email: 'julie.reglage@exemple.fr', prenom: 'Julie' });
  await julie.page.click('#nav-reglages');
  await g.attendreVue(julie, 'view-settings');
  const titreSousEntete = async (carte) => julie.page.evaluate((id) => {
    const h = document.getElementById(id).getBoundingClientRect().top;
    const e = document.querySelector('#view-settings .page-head').getBoundingClientRect().bottom;
    return Math.round(h - e);
  }, carte);
  // Le nom de la tablette (tout en haut, champ texte) : ouvert, sans clavier.
  await julie.page.click('#family-name-card h2');
  await julie.page.locator('#form-family-name').waitFor();
  await julie.page.waitForTimeout(500);
  assert.strictEqual(await champActif(julie), '', 'aucun champ ne prend la main (pas de clavier)');
  // Volumes ouvert (grand), puis la Nuit, plus bas : la Nuit arrive par son titre, juste sous l'en-tête.
  await julie.page.click('#volume-card h2');
  await julie.page.locator('#volume-card .setting-edit').waitFor();
  await julie.page.waitForTimeout(700);
  await julie.page.click('#sleep-card h2');
  await julie.page.locator('#sleep-card .setting-edit').waitFor();
  await julie.page.waitForTimeout(900);
  const ecart = await titreSousEntete('sleep-card');
  assert.ok(ecart >= 0 && ecart <= 24, `titre de « Nuit » juste sous l'en-tête (écart ${ecart} px)`);
  assert.strictEqual(await julie.page.locator('#volume-card .setting-edit').isVisible(), false, 'un seul réglage ouvert à la fois');
  // Retour du téléphone : le réglage se referme, on reste sur Réglages.
  await julie.page.goBack();
  await julie.page.waitForTimeout(700);
  await g.attendreVue(julie, 'view-settings');
  assert.strictEqual(await julie.page.locator('#sleep-card .setting-edit').isVisible(), false, 'Retour referme le réglage');
  // Annuler : la page revient là où elle était avant « Modifier ».
  await julie.page.evaluate(() => document.querySelector('#alerte-pas-vue-card').scrollIntoView({ block: 'center' }));
  await julie.page.waitForTimeout(300);
  const avant = await julie.page.evaluate(() => window.scrollY);
  await julie.page.click('#alerte-pas-vue-card h2');
  await julie.page.locator('#alerte-pas-vue-card .setting-edit').waitFor();
  await julie.page.waitForTimeout(700);
  assert.ok(await julie.page.evaluate(() => window.scrollY) > avant + 20, 'le réglage ouvert est monté');
  await julie.page.click('#alerte-pas-vue-card .setting-cancel');
  await julie.page.waitForTimeout(900);
  const apres = await julie.page.evaluate(() => window.scrollY);
  assert.ok(Math.abs(apres - avant) < 6, `Annuler ramène où l'on était (${avant} → ${apres})`);
  await g.attendreVue(julie, 'view-settings');
  // « Besoin d'aide ? » (gardé, Tanguy 08/12) pendant une modification : l'Aide s'ouvre ; Retour (flèche ou téléphone)
  // ramène dans Réglages, réglage refermé, à la place d'avant « Modifier ».
  for (const retour of ['fleche', 'telephone']) {
    await julie.page.click('#alerte-pas-vue-card h2');
    await julie.page.locator('#alerte-pas-vue-card .setting-edit').waitFor();
    await julie.page.waitForTimeout(700);
    await julie.page.click('#view-settings .aide-pastille');
    await g.attendreVue(julie, 'view-support');
    if (retour === 'fleche') await julie.page.click('#view-support .page-head .back');
    else await julie.page.goBack();
    await g.attendreVue(julie, 'view-settings');
    await julie.page.waitForTimeout(500);
    const ici = await julie.page.evaluate(() => window.scrollY);
    assert.ok(Math.abs(ici - avant) < 6, `Retour (${retour}) depuis l'Aide ramène où l'on était (${avant} → ${ici})`);
    assert.strictEqual(await julie.page.locator('#alerte-pas-vue-card .setting-edit').isVisible(), false, 'réglage refermé');
  }
});

test('Clavier : « Ajouter un rappel » et une erreur de saisie n\'ouvrent rien tout seuls', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie.clavier@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'agenda');
  await julie.page.click('#add-reminder');
  await julie.page.locator('#sheet-reminder').waitFor({ state: 'visible' });
  await julie.page.waitForTimeout(500);
  assert.strictEqual(await champActif(julie), '', 'le rappel s\'ouvre sans clavier');
  // Nom de la tablette vidé puis Enregistrer : le message sous le champ, toujours sans clavier.
  await julie.page.goBack();
  await julie.page.locator('#sheet-reminder').waitFor({ state: 'hidden' });
  await julie.page.goBack();
  await g.attendreVue(julie, 'view-home');
  await julie.page.click('#nav-reglages');
  await g.attendreVue(julie, 'view-settings');
  await julie.page.click('#family-name-card h2');
  await julie.page.locator('#family-name').fill('');
  await julie.page.evaluate(() => document.activeElement.blur());
  await julie.page.click('#form-family-name button[type=submit]');
  await julie.page.locator('#family-name-error').waitFor();
  assert.strictEqual(await champActif(julie), '', 'l\'erreur ne rouvre pas le clavier');
});

test('Appui long : réactions sur une photo, menu d\'actions sur un message ; poubelle rouge', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie.appui@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'photos');
  await julie.page.click('.fab[data-add="photo"]');
  await julie.page.locator('#sheet-post').waitFor({ state: 'visible' });
  await julie.page.setInputFiles('#in-photo-gallery', await g.photo({ texte: 'Appui' }));
  await g.visible(julie, '#btn-send').waitFor();
  await julie.page.click('#btn-send');
  await julie.page.locator('#photos li.shot').first().waitFor({ timeout: 30_000 });
  await julie.page.locator('#sheet-post').waitFor({ state: 'hidden', timeout: 30_000 });
  const rouge = await julie.page.evaluate(() => {
    const del = document.querySelector('#photos li.shot .icon-btn.del');
    return getComputedStyle(del).color === getComputedStyle(document.querySelector('.error') || document.body).getPropertyValue('color')
      || getComputedStyle(del).color.replace(/\s/g, '') === 'rgb(220,38,38)';
  });
  assert.ok(rouge, 'la poubelle est rouge');
  // Appui long sur la photo : la barre des réactions (ap11, 21/12), plus l'ancienne fenêtre « Voir en grand / Supprimer ».
  await g.appuiLong(julie, '#photos li.shot .shot-frame', 800);
  const barre = julie.page.locator('.reac-barre');
  await barre.waitFor();
  assert.strictEqual(await julie.page.locator('.dialog-back:not(.closing)').count(), 0, 'plus de fenêtre « Cette photo »');
  assert.strictEqual(await julie.page.locator('#viewer').isVisible(), false, 'la photo ne s\'ouvre pas en plus');
  assert.strictEqual(await barre.locator('.reac-emoji').count(), 7, '7 emojis, puis « + »');
  // Le Retour du téléphone la ferme, la page reste.
  await julie.page.goBack();
  await julie.page.locator('.reac-voile').waitFor({ state: 'detached' });
  assert.ok(await julie.page.locator('#view-photos').isVisible(), 'Retour : la barre se ferme, Photos reste');
  // ❤️ posé : « ❤️ Vous » en bas de la carte, tout de suite.
  await g.appuiLong(julie, '#photos li.shot .shot-frame', 800);
  await barre.waitFor();
  await barre.getByRole('button', { name: 'Réagir ❤️' }).click();
  const ligne = julie.page.locator('#photos li.shot .shot-reac').first();
  await ligne.waitFor();
  assert.match(await ligne.innerText(), /❤️[\s\S]*Vous/);
  // « + » : d'autres emojis ; 🎉 remplace ❤️ (une réaction par proche).
  // La galerie est redessinée à chaque nouvelle de la base (écriture locale, puis confirmation du serveur) : comme
  // un doigt qui attend que l'écran ne bouge plus, on attend 600 ms sans changement (vu sous WebKit le 21/12 : la carte
  // remplacée pendant l'appui long).
  await julie.page.evaluate(() => new Promise((ok) => {
    let t;
    const o = new MutationObserver(() => { clearTimeout(t); t = setTimeout(() => { o.disconnect(); ok(); }, 600); });
    o.observe(document.getElementById('photos'), { childList: true });
    t = setTimeout(() => { o.disconnect(); ok(); }, 600);
  }));
  await g.appuiLong(julie, '#photos li.shot .shot-frame', 800);
  await barre.waitFor();
  assert.ok(await barre.locator('.reac-emoji.mien').isVisible(), 'ma réaction est entourée dans la barre');
  await julie.page.click('.reac-plus');
  await julie.page.locator('.reac-grille').getByRole('button', { name: 'Réagir 🎉' }).click();
  await julie.page.waitForFunction(() => /🎉/.test(document.querySelector('#photos li.shot .shot-reac')?.textContent || ''));
  assert.doesNotMatch(await ligne.innerText(), /❤️/, 'une seule réaction par proche');
  // Toucher la ligne : qui a mis quoi ; « Retirer la mienne » l'enlève.
  await ligne.click();
  const qui = julie.page.locator('.dialog-back:not(.closing) .dialog-reactions');
  await qui.waitFor();
  assert.match(await qui.innerText(), /1 réaction[\s\S]*Vous[\s\S]*🎉/);
  await qui.getByRole('button', { name: 'Retirer ma réaction 🎉' }).click();
  await julie.page.locator('#photos li.shot .shot-reac').waitFor({ state: 'detached' });
  // Toucher l'image l'ouvre toujours en grand.
  await julie.page.locator('#photos li.shot .shot-frame').first().click();
  await julie.page.locator('#viewer').waitFor({ state: 'visible' });
  await julie.page.goBack();
  await julie.page.locator('#viewer').waitFor({ state: 'hidden' });
  // Un message, puis un appui long sur sa bulle.
  await g.retourAccueil(julie);
  await g.ouvrirTuile(julie, 'messages');
  // « Envoyer » sans rien d'écrit : pas de clavier tout seul, mais un effet visible (le champ s'éclaire).
  await julie.page.click('#btn-message');
  assert.strictEqual(await champActif(julie), '', '« Envoyer » à vide n\'ouvre pas le clavier');
  assert.ok(await julie.page.evaluate(() => document.getElementById('message-text').classList.contains('champ-eclaire')), '« Envoyer » à vide : le champ s\'éclaire');
  // Le clavier se range tout seul après un envoi (Tanguy, 07/12). Champ encore vide : il reste (rien n'est parti).
  await julie.page.locator('#message-text').tap();
  await julie.page.evaluate(() => document.getElementById('form-message').requestSubmit());
  await julie.page.waitForTimeout(150);
  assert.strictEqual(await champActif(julie), 'message-text', 'champ vide : le clavier reste, la personne va écrire');
  await julie.page.fill('#message-text', 'Bonjour Mamie');
  // Comme sur iPhone, où toucher « Envoyer » ne retire pas la main au champ.
  await julie.page.evaluate(() => document.getElementById('form-message').requestSubmit());
  await julie.page.waitForTimeout(150);
  assert.strictEqual(await champActif(julie), '', 'message envoyé : le clavier se range tout seul');
  await julie.page.locator('#messages li.msg.mine:not(.en-route)').first().waitFor({ timeout: 30_000 });
  await julie.page.waitForTimeout(1500); // la bulle redessinée à l'arrivée de l'heure du serveur
  await g.appuiLong(julie, '#messages li.msg.mine:not(.en-route) .msg-texte', 800);
  // Écran refait (23/12) : les réactions au-dessus, « Copier » et « Supprimer » dessous.
  const menuMsg = julie.page.locator('.reac-voile:not(.ferme) .reac-menu');
  await menuMsg.waitFor();
  assert.ok(await julie.page.locator('.reac-voile:not(.ferme) .reac-barre').isVisible(), 'les réactions sont proposées');
  assert.ok(await menuMsg.getByRole('button', { name: 'Supprimer' }).isVisible(), '« Supprimer » proposé pour mon message');
  await julie.page.goBack();
  await julie.page.locator('.reac-voile').waitFor({ state: 'detached' });
  await julie.page.waitForTimeout(900);
  // Le téléphone annule le toucher puis ouvre lui-même le menu (aucun doigt levé ne suit) : le premier toucher d'après
  // agit quand même (avant la relecture du 07/12, il était avalé).
  await julie.page.evaluate(() => {
    const el = document.querySelector('#messages li.msg.mine:not(.en-route)');
    const r = el.getBoundingClientRect();
    const ou = { bubbles: true, cancelable: true, clientX: r.x + 5, clientY: r.y + 5, pointerType: 'touch', pointerId: 7 };
    el.dispatchEvent(new PointerEvent('pointerdown', ou));
    el.dispatchEvent(new PointerEvent('pointercancel', ou));
    el.dispatchEvent(new PointerEvent('contextmenu', ou));
  });
  await menuMsg.waitFor();
  await menuMsg.getByRole('button', { name: 'Supprimer' }).tap();
  await julie.page.locator('.dialog-back:not(.closing) .dialog', { hasText: 'de la tablette' }).getByRole('button', { name: 'Supprimer' }).waitFor();
});

// Tanguy, 21/12 : « parfois il faut que je clique 2 fois sur Aide, Réglages ou Photos ». Un doigt qui glisse de
// quelques pixels pendant le toucher faisait défiler la page de dessous : le téléphone annulait le toucher, rien ne se
// passait. Le toucher qui glisse un peu compte maintenant, une seule fois ; un vrai glissement (plus de 40 px) non.
test('Barre du bas : un toucher qui glisse un peu agit au premier coup, une seule fois', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie.glisse@exemple.fr', prenom: 'Julie' });
  await julie.page.evaluate(() => { window.papoteChat = { ouvrir() {} }; });
  // Le doigt posé au centre du bouton, qui glisse de « glisse » pixels (en 4 pas) puis se lève.
  const toucherQuiGlisse = async (sel, glisse) => {
    const b = await julie.page.locator(sel).boundingBox();
    const x = b.x + b.width / 2;
    const y = b.y + b.height / 2;
    const pas = [1, 2, 3, 4].map((i) => ({ x: x + (glisse * i) / 4, y: y - (glisse * i) / 4 }));
    if (!banc.WEBKIT) {
      const cdp = await julie.context.newCDPSession(julie.page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      for (const p of pas) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] });
        await julie.page.waitForTimeout(16);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach().catch(() => {});
      return;
    }
    // WebKit (pas de vrai doigt) : ce que Safari envoie quand le toucher a glissé, sans clic à la fin.
    await julie.page.evaluate(({ x: px, y: py, fin }) => {
      const cible = document.elementFromPoint(px, py);
      const ev = (type, cx, cy) => new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, clientX: cx, clientY: cy, pointerId: 3, pointerType: 'touch', isPrimary: true });
      cible.dispatchEvent(ev('pointerdown', px, py));
      document.elementFromPoint(fin.x, fin.y).dispatchEvent(ev('pointerup', fin.x, fin.y));
    }, { x, y, fin: pas[3] });
  };
  const etapes = [['.nav-item[data-page="photos"]', 'view-photos'], ['#nav-reglages', 'view-settings'], ['#nav-aide', 'view-support'],
    ['.nav-item[data-page="photos"]', 'view-photos'], ['.nav-item[data-tab="home"]', 'view-home'], ['#nav-reglages', 'view-settings']];
  for (const [sel, vueAttendue] of etapes) {
    const niveauAvant = await julie.page.evaluate(() => history.state?.niveau || 0);
    await toucherQuiGlisse(sel, 16);
    await julie.page.waitForTimeout(600);
    assert.strictEqual(await g.vue(julie), vueAttendue, `${sel} touché en glissant un peu : ouvert au premier toucher`);
    // Une seule fois : un seul écran de plus dans l'historique (deux, et il faudrait deux « retour »).
    const niveauApres = await julie.page.evaluate(() => history.state?.niveau || 0);
    if (vueAttendue !== 'view-home') assert.strictEqual(niveauApres, niveauAvant + 1, `${sel} : un seul écran de plus`);
  }
  // Un toucher franc (sans glisser) agit une seule fois lui aussi.
  const niveauAvant = await julie.page.evaluate(() => history.state?.niveau || 0);
  await julie.page.tap('#nav-aide');
  await julie.page.waitForTimeout(600);
  assert.strictEqual(await g.vue(julie), 'view-support', 'toucher franc sur Aide');
  assert.strictEqual(await julie.page.evaluate(() => history.state?.niveau || 0), niveauAvant + 1, 'toucher franc : un seul écran de plus');
  // Un vrai glissement (le doigt part loin du bouton) n'ouvre rien.
  await toucherQuiGlisse('.nav-item[data-page="photos"]', 60);
  await julie.page.waitForTimeout(600);
  assert.strictEqual(await g.vue(julie), 'view-support', 'un vrai glissement n\'ouvre rien');
});

test('« Envoyer une photo » ne colle pas à la barre du bas : au moins 16 px entre les deux (Tanguy, 29/12)', async () => {
  const julie = await banc.telephone('Julie', { largeur: 412, hauteur: 818 });
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await p.locator('.nav .nav-item', { hasText: 'Photos' }).click();
  const bouton = p.locator('.fab[data-add="photo"]');
  await bouton.waitFor({ state: 'visible' });
  await p.waitForTimeout(500);
  const b = await bouton.boundingBox();
  const barre = await p.locator('.nav').boundingBox();
  const ecart = barre.y - (b.y + b.height);
  assert.ok(ecart >= 16, `écart avec la barre : ${ecart} px`);
});
