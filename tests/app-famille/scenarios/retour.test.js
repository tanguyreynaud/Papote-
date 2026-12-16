// Bouton retour d'Android dans l'app famille : chaque écran revient à celui d'avant, sans jamais
// sortir de l'app ; depuis l'accueil, l'app Android demande « Voulez-vous quitter Papote ? ».

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

/** Bouton retour d'Android, puis l'écran attendu. */
async function retour(t, ecran) {
  await t.page.goBack();
  await g.attendreVue(t, ecran);
}

const question = (t) => t.page.locator('.dialog-back:not(.closing) .dialog', { hasText: 'Voulez-vous quitter Papote ?' });

test('Retour : chaque écran ramène à celui d\'avant, une fenêtre se ferme sans changer d\'écran', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie.retour@exemple.fr', prenom: 'Julie' });

  // Notifications (cloche de l'accueil) : le bug du 29/10, retour sortait de l'app.
  await julie.page.click('#btn-bell');
  await g.attendreVue(julie, 'view-notifs');
  await retour(julie, 'view-home');

  // Profil, puis Aide depuis le Profil : l'Aide est une page à part (23/11), retour = Profil, puis accueil.
  await g.ouvrirProfil(julie);
  await g.attendreVue(julie, 'view-profile');
  await julie.page.click('#view-profile .aide-pastille');
  await g.attendreVue(julie, 'view-support');
  // « Poser une question à l'assistant », deux fois : toujours un seul retour pour quitter l'Aide (Tanguy, 27/11 :
  // chaque toucher empilait une page Aide de plus, la flèche semblait ne pas marcher).
  await julie.page.evaluate(() => { window.papoteChat = { ouvrir() {} }; });
  await julie.page.click('#support-assistant');
  await julie.page.click('#support-assistant');
  await julie.page.click('#view-support .page-head .back');
  await g.attendreVue(julie, 'view-profile');
  await julie.page.click('#view-profile .aide-pastille');
  await g.attendreVue(julie, 'view-support');
  await retour(julie, 'view-profile');
  await retour(julie, 'view-home');

  // Abonnement et paiement : retour au Profil.
  await g.ouvrirProfil(julie);
  await g.attendreVue(julie, 'view-profile');
  if (await julie.page.locator('#btn-abo-page').isVisible()) {
    await julie.page.click('#btn-abo-page');
    await g.attendreVue(julie, 'view-abonnement');
    await retour(julie, 'view-profile');
  }

  // Une question ouverte (Se déconnecter ?) : retour = Annuler, on reste sur le Profil, connecté.
  await julie.page.click('#view-profile [data-action="logout"]');
  await julie.page.locator('.dialog-back:not(.closing) .dialog', { hasText: 'Se déconnecter' }).waitFor();
  await julie.page.goBack();
  await julie.page.locator('.dialog-back').waitFor({ state: 'detached' });
  await g.attendreVue(julie, 'view-profile');
  // L'étape du Profil est toujours là : retour ramène à l'accueil.
  await retour(julie, 'view-home');

  // Photos puis Réglages par la barre du bas : retour = accueil.
  await julie.page.click('.nav-item[data-page="photos"]');
  await g.attendreVue(julie, 'view-photos');
  await julie.page.click('#nav-reglages');
  await g.attendreVue(julie, 'view-settings');
  await retour(julie, 'view-home');

  // Profil puis « Accueil » de la barre : l'accueil, et retour ne revient pas sur le Profil.
  await g.ouvrirProfil(julie);
  await g.attendreVue(julie, 'view-profile');
  await g.retourAccueil(julie);
  await julie.page.click('#btn-bell');
  await g.attendreVue(julie, 'view-notifs');
  await retour(julie, 'view-home');

  // Tuiles de l'accueil et « Inviter ».
  for (const tuile of ['photos', 'videos', 'messages', 'agenda', 'settings']) {
    await g.ouvrirTuile(julie, tuile);
    await retour(julie, 'view-home');
  }
  await julie.page.click('#btn-invite');
  await g.attendreVue(julie, 'view-invite');
  await retour(julie, 'view-home');

  // « Rejoindre une autre famille » depuis le Profil : retour = son bouton Retour, qui ramène au Profil d'où l'on
  // vient (Tanguy, 09/12 : avant, l'appli repassait par son chargement et renvoyait à l'accueil ; mesuré dans
  // sans-rechargement.test.js) ; le retour suivant ramène à l'accueil, puis une page ouverte y ramène aussi.
  await g.ouvrirProfil(julie);
  await julie.page.click('#view-profile [data-action="other-family"]');
  await g.attendreVue(julie, 'view-join');
  await retour(julie, 'view-profile');
  await retour(julie, 'view-home');
  await g.ouvrirTuile(julie, 'settings');
  await retour(julie, 'view-home');

  // Une feuille (envoi de photo) se ferme d'abord, puis la page.
  await g.ouvrirTuile(julie, 'photos');
  await julie.page.click('#view-photos .fab');
  await julie.page.locator('#sheet-post').waitFor({ state: 'visible' });
  await julie.page.goBack();
  await julie.page.locator('#sheet-post').waitFor({ state: 'hidden' });
  await g.attendreVue(julie, 'view-photos');
  await retour(julie, 'view-home');
});

test('App Android : retour depuis l\'accueil demande « Voulez-vous quitter Papote ? », dans la page', async () => {
  const lea = await banc.telephone('Léa');
  // Ouverte par l'app Android (Ouverture.java ajoute ?quitter=1 ; Chrome donne son referrer).
  await g.ouvrirParApp(lea, '?quitter=1&cle=c1e5ecrete');
  await g.familleInstallee(lea, { email: 'lea.retour@exemple.fr', prenom: 'Léa' });

  // Un premier toucher sur l'accueil pose l'étape « sortie » sous l'accueil.
  await lea.page.click('#view-home .brand', { position: { x: 10, y: 10 } }); // à gauche : la roue Réglages est au milieu du titre
  await lea.page.click('#btn-bell');
  await g.attendreVue(lea, 'view-notifs');
  await retour(lea, 'view-home');
  assert.strictEqual(await question(lea).count(), 0, 'pas de question en revenant des notifications');

  // Retour depuis l'accueil : la question, dans la page, l'accueil reste dessous.
  await lea.page.goBack();
  await question(lea).waitFor();
  await g.attendreVue(lea, 'view-home');
  const boutons = question(lea).locator('.dialog-buttons button');
  assert.deepStrictEqual(await boutons.allInnerTexts(), ['Rester', 'Quitter']);
  await lea.page.waitForTimeout(400); // fin de l'apparition
  const [a, b] = await Promise.all([boutons.nth(0).boundingBox(), boutons.nth(1).boundingBox()]);
  assert.ok(Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1, `deux boutons de même taille : ${JSON.stringify([a, b])}`);

  // « Rester » : l'accueil, et la question revient au retour suivant (l'étape est remise).
  await g.repondre(lea, 'Rester');
  await g.attendreVue(lea, 'view-home');
  await g.ouvrirTuile(lea, 'messages');
  await retour(lea, 'view-home');
  assert.strictEqual(await question(lea).count(), 0);
  await lea.page.goBack();
  await question(lea).waitFor();

  // « Quitter » : l'app Android est appelée pour fermer Papote (papote://quitter).
  const demandes = await g.espionnerNavigation(lea);
  await question(lea).locator('button', { hasText: 'Quitter' }).click();
  for (let i = 0; i < 50 && !demandes.length; i++) await lea.page.waitForTimeout(100);
  // Avec la clé du téléphone (Lien.java) : sans elle, l'app ne ferme rien (un lien d'une autre page, audit A2).
  assert.deepStrictEqual(demandes, ['intent://quitter?cle=c1e5ecrete#Intent;scheme=papote;package=fr.mapapote.famille;end']);
});

// Tanguy, 16/12 : « le retour quitte l'application au lieu de fermer la popup ». Dans l'appli installée (ou un onglet),
// une fenêtre ouverte sur l'accueil n'avait aucune étape d'historique dessous : Retour fermait l'appli. Désormais une
// étape « sortie » est posée sous l'accueil partout : Retour referme ce qui est ouvert, et seul un Retour sur l'accueil
// vide mène vers la sortie (un mot d'abord, le Retour suivant quitte).
test('Appli installée : sur l\'accueil, Retour ferme la fenêtre ou l\'assistant ouverts sans quitter Papote', async () => {
  const zoe = await banc.telephone('Zoé');
  await g.familleInstallee(zoe, { email: 'zoe.retour@exemple.fr', prenom: 'Zoé' });
  await zoe.page.click('#view-home .brand', { position: { x: 10, y: 10 } });
  await zoe.page.evaluate(() => { window.__avantRetour = true; });
  const toujoursLa = async (quoi) => assert.strictEqual(await zoe.page.evaluate(() => window.__avantRetour === true), true, quoi);

  // L'assistant ouvert sur l'accueil : Retour le referme, l'accueil reste.
  await zoe.page.evaluate(() => { window.papoteChat = { o: true, ouvrir() { this.o = true; }, estOuvert() { return this.o; }, fermer() { this.o = false; } }; });
  await zoe.page.goBack();
  await zoe.page.waitForFunction(() => !window.papoteChat.o);
  await g.attendreVue(zoe, 'view-home');
  await toujoursLa('Retour sur l\'assistant ne quitte pas l\'appli');
  await zoe.page.waitForFunction(() => !history.state?.sortie);

  // Une fenêtre de l'accueil (« Se déconnecter ? » depuis le Profil, puis revenue sur l'accueil n'est pas utile) :
  // la question du Profil, Retour = Annuler, toujours dans l'appli ; puis Retour ramène à l'accueil.
  await g.ouvrirProfil(zoe);
  await zoe.page.click('#view-profile [data-action="logout"]');
  await zoe.page.locator('.dialog-back:not(.closing) .dialog', { hasText: 'Se déconnecter' }).waitFor();
  await zoe.page.goBack();
  await zoe.page.locator('.dialog-back').waitFor({ state: 'detached' });
  await g.attendreVue(zoe, 'view-profile');
  await retour(zoe, 'view-home');

  // Retour sur l'accueil, rien d'ouvert : un mot, on reste ; un toucher repose l'étape.
  await zoe.page.goBack();
  await zoe.page.locator('#toast:not([hidden])', { hasText: 'Appuyez encore une fois sur Retour pour quitter Papote' }).waitFor();
  await g.attendreVue(zoe, 'view-home');
  await toujoursLa('le premier Retour sur l\'accueil ne quitte pas');
  await zoe.page.click('#view-home .brand', { position: { x: 10, y: 10 } });
  assert.strictEqual(await zoe.page.evaluate(() => !!history.state?.accueil), true, 'l\'étape de l\'accueil est reposée');
});
