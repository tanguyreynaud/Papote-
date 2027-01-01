// Abonnement dans l'app : annulation de la commande dans les 30 jours, résiliation puis « garder »,
// tablette reliée sans commande (avant le 12/11 ou par Papote : relier par code, ou payer depuis l'app), pause et
// retard de paiement.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s, acteurs } = banc;

banc.brancher();

async function profil(t) {
  await g.ouvrirProfil(t);
  await g.attendreVue(t, 'view-profile');
  await t.page.locator('#abo-card').waitFor({ state: 'visible' });
}

// « Gérer le paiement et les factures » : la page avec les factures, puis Annuler / Résilier en bas.
async function pageAbonnement(t) {
  await t.page.click('#btn-abo-page');
  await g.attendreVue(t, 'view-abonnement');
  await t.page.locator('#factures-chargement').waitFor({ state: 'hidden' });
}

const famille = (fid) => g.lire(`families/${fid}`);

test('Dans les 30 jours : seule « Annuler ma commande » est proposée ; annulation et tablette à renvoyer', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await profil(julie);
  await julie.page.locator('#abo-status', { hasText: 'Actif' }).waitFor();
  assert.match(await julie.page.locator('#abo-details').innerText(), /^29,90 € par mois, tout compris\nProchain prélèvement le \d{1,2}(er)? \S+$/);
  assert.strictEqual(await julie.page.locator('#btn-portail').isVisible(), false, 'rien à régler');
  await pageAbonnement(julie);
  // La mise en service payée à la commande : une facture, à télécharger.
  await julie.page.locator('#factures-liste li', { hasText: '60 €' }).waitFor();
  // La ligne de la facture touchée (pas seulement « Télécharger ») l'ouvre aussi (audit des touchers, 17/11).
  const [facture] = await Promise.all([julie.context.waitForEvent('page'), julie.page.locator('#factures-liste li', { hasText: '60 €' }).locator('.facture-montant').click()]);
  await facture.close();
  await julie.page.locator('#btn-retracter').waitFor({ state: 'visible' });
  assert.match(await julie.page.locator('#retract-info').innerText(), /Annulation possible jusqu'au .* 60 € de mise en service compris/);
  assert.strictEqual(await julie.page.locator('#btn-resilier').isVisible(), false, 'pas de « Résilier » pendant les 30 jours');
  assert.strictEqual(await julie.page.locator('#btn-portail-page').isVisible(), true);

  await julie.page.click('#btn-retracter');
  assert.match(await g.texteFenetre(julie), /Annuler votre commande \? Votre abonnement s'arrête tout de suite/);
  await g.repondre(julie, 'Annuler ma commande');
  assert.match(await g.texteFenetre(julie), /Commande annulée/);
  await g.repondre(julie, 'OK');
  await s.calme();
  const fam = await famille(fid);
  assert.ok(['resilie', 'aucun'].includes(fam.abonnement.statut), `statut ${fam.abonnement.statut}`);
  // On est mené au bouton du retour, dans « Mon profil » (24/12).
  await g.attendreVue(julie, 'view-profile');
  await julie.page.locator('#retour-box', { hasText: 'Tablette à nous rendre' }).waitFor();
  assert.ok(g.dernierMail('julie@exemple.fr'), 'e-mail avec les instructions de retour');
  assert.strictEqual(s.sendcloud.colis.size, 0, 'pas d\'étiquette créée d\'office');
  // Prête à déposer le colis : « Afficher le QR code » l'ouvre dans une fenêtre, sans impression.
  await s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' } }, { merge: true });
  // L'image du QR code est rangée dans Storage (simulé) : une petite image à la place.
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
  await julie.page.route('https://firebasestorage.googleapis.com/**', (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
  await julie.page.click('#btn-renvoyer');
  const qr = julie.page.locator('.dialog-qr-retour img');
  await qr.waitFor({ state: 'visible' });
  assert.strictEqual(s.sendcloud.colis.size, 1, 'un seul QR code');
  await g.repondre(julie, 'OK');
  await s.calme();
  // Elle veut aussi un papier (Tanguy, 29/12) : le PDF s'ouvre, les deux marchent, et rien n'est recréé ensuite.
  const pdf = async () => {
    const [page] = await Promise.all([julie.context.waitForEvent('page'), julie.page.locator('#btn-retour-bon:not([disabled])', { hasText: 'Imprimer le bon de retour' }).click()]);
    await page.waitForURL(/\.pdf/, { waitUntil: 'commit' }).catch(() => {});
    const url = page.url();
    await page.close();
    return url;
  };
  await julie.context.route('https://firebasestorage.googleapis.com/**', (r) => r.fulfill({ contentType: 'text/html', body: 'bon' }));
  assert.match(await pdf(), /\.pdf/);
  await s.calme();
  assert.match(await pdf(), /\.pdf/);
  await julie.page.click('#btn-renvoyer');
  await qr.waitFor({ state: 'visible' });
  await g.repondre(julie, 'OK');
  assert.deepStrictEqual([...s.sendcloud.colis.values()].map((x) => x.annule), [false, false], 'les deux restent valables');
  // Plus d'envoi possible : l'abonnement est arrêté (sans « doit être réglé » : rien à régler).
  await julie.page.click('.nav-item[data-tab="home"]');
  await julie.page.locator('#abo-banner', { hasText: 'abonnement Papote est arrêté' }).waitFor();
});

test('Après 30 jours : résilier (avec l\'étape « Avant de partir »), puis garder son abonnement', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  s.avancer(31);
  s.stripe.finirEssai(tab.commande);
  await s.calme();
  await g.rechargerAccueil(julie);
  await profil(julie);
  await pageAbonnement(julie);
  await julie.page.locator('#btn-resilier').waitFor({ state: 'visible' });
  assert.strictEqual(await julie.page.locator('#btn-retracter').isVisible(), false);

  // « Garder Papote » : rien ne change.
  await julie.page.click('#btn-resilier');
  await g.repondre(julie, 'Une autre raison'); // « Pourquoi arrêtez-vous Papote ? » (18/12)
  assert.match(await g.texteFenetre(julie), /Avant de partir[\s\S]*Mamie Emma perdra/);
  await g.repondre(julie, 'Garder Papote');
  await g.toast(julie, 'Merci de rester avec Papote');
  assert.ok(!(await famille(fid)).abonnement.resiliationLe);

  await julie.page.click('#btn-resilier');

  await g.repondre(julie, 'Une autre raison'); // « Pourquoi arrêtez-vous Papote ? » (18/12)
  await g.repondre(julie, 'Résilier quand même');
  assert.match(await g.texteFenetre(julie), /Résiliation enregistrée\s+Papote s'arrêtera le/);
  await g.repondre(julie, 'OK');
  await s.calme();
  await julie.page.locator('#btn-resilier').waitFor({ state: 'hidden' });
  await julie.page.goBack();
  await g.attendreVue(julie, 'view-profile');
  await julie.page.locator('#abo-status', { hasText: 'Arrêt prévu le' }).waitFor();
  await julie.page.locator('#btn-garder').waitFor({ state: 'visible' });

  await julie.page.click('#btn-garder');
  // Pendant l'appel au serveur, le bouton tourne (retour.js), puis la confirmation reste à l'écran.
  assert.match(await g.texteFenetre(julie), /Résiliation annulée\s+Votre abonnement continue/);
  await g.repondre(julie, 'OK');
  await s.calme();
  await pageAbonnement(julie);
  await julie.page.locator('#btn-resilier').waitFor({ state: 'visible' });
  assert.ok(!(await famille(fid)).abonnement.resiliationLe, 'résiliation annulée');
});

// Installation finie sans commande reliée (B3, 27/10) : 48 h de tolérance, tout fonctionne, et un bandeau
// demande le code de la commande.
test('Tablette installée sans commande : 48 h pour relier la commande payée par quelqu\'un d\'autre avec son code', async () => {
  const julie = await banc.telephone('Julie');
  await g.inscrire(julie, 'julie@exemple.fr', 'Julie');
  // Tablette reliée sans commande (avant le 12/11, ou par Papote) : l'appli ne relie plus de tablette (A29).
  const fid = await g.familleRelieeParPapote(julie, await g.tabletteAllumee());
  const abo = (await famille(fid)).abonnement;
  assert.strictEqual(abo.statut, 'installation');
  assert.ok(abo.toleranceJusqua, 'fin de la tolérance notée');
  await julie.page.locator('#abo-banner', { hasText: 'Reliez votre commande à cette tablette.' }).waitFor();
  assert.strictEqual(await julie.page.locator('#abo-banner-btn').isVisible(), false, 'rien à régler');
  const champ = '#abo-banner-paid .order-code';
  await julie.page.fill(champ, 'ZZZZZZZZ');
  assert.strictEqual(await julie.page.inputValue(champ), 'ZZZZ-ZZZZ', 'tiret ajouté tout seul');
  await julie.page.click('#abo-banner-paid button[type=submit]');
  assert.match(await g.texteFenetre(julie), /Ce code de commande est inconnu/);
  await g.repondre(julie, 'OK');
  banc.tolerer(julie, /FirebaseError|not-found|Aucune commande/);

  // Paul avait commandé sur le site avec son adresse.
  const { abonnement } = await acteurs.commanderEtPayer({ email: 'paul@exemple.fr' });
  // Commande d'avant la famille préparée (il en reste en ligne) : sans famille, elle attend d'être reliée par son code.
  // Une commande d'aujourd'hui a déjà sa propre famille (functions/famille-preparee.js) et ne se relie plus.
  await acteurs.commandeDAvant(abonnement);
  const { code } = await g.lire(`commandes/${abonnement}`);
  await julie.page.fill(champ, code);
  await julie.page.click('#abo-banner-paid button[type=submit]');
  await g.toast(julie, 'La commande est reliée à votre famille');
  await s.calme();
  await julie.page.locator('#abo-banner').waitFor({ state: 'hidden' });
  assert.strictEqual((await famille(fid)).abonnement.statut, 'actif');
});

test('Tablette installée sans commande : prendre l\'abonnement depuis l\'app (page de paiement), retour « activé »', async () => {
  const julie = await banc.telephone('Julie');
  await g.inscrire(julie, 'julie@exemple.fr', 'Julie');
  // Tablette reliée sans commande (avant le 12/11, ou par Papote) : l'appli ne relie plus de tablette (A29).
  const fid = await g.familleRelieeParPapote(julie, await g.tabletteAllumee());
  assert.strictEqual((await famille(fid)).abonnement.statut, 'installation');
  await g.ouvrirProfil(julie);
  const formule = julie.page.locator('#abo-formules .abo-formule', { hasText: 'tout compris' });
  await formule.waitFor();
  const [requete] = await Promise.all([
    julie.page.waitForRequest((r) => r.url().startsWith('https://checkout.stripe.test/')),
    formule.click(),
  ]);
  const session = requete.url().split('/').pop();
  assert.strictEqual(banc.appels.find((a) => a.nom === 'creerPaiement').data.formule, 'sim');

  // Julie paie sur la page Stripe, puis revient dans l'app.
  s.stripe.payerSession(session, { email: 'julie@exemple.fr', nom: 'Julie Martin' });
  await s.calme();
  assert.strictEqual((await famille(fid)).abonnement.statut, 'actif');
  await julie.page.goto(`${banc.origine}/?abonnement=ok`);
  assert.match(await g.texteFenetre(julie), /Abonnement activé\s+Merci/);
  await g.repondre(julie, 'OK');
  await g.attendreVue(julie, 'view-home');
  await g.fermerAccueil(julie);
});

test('En pause (paiement non réglé) : envois et appels bloqués avec une explication ; retard de paiement', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });

  // Retard de paiement : bandeau pour la propriétaire, rien de bloqué.
  const graceJusqua = s.Timestamp.fromMillis(Date.now() + 7 * s.JOUR);
  await s.db.doc(`families/${fid}`).update({ 'abonnement.statut': 'impaye', 'abonnement.graceJusqua': graceJusqua });
  await julie.page.locator('#abo-banner', { hasText: 'Paiement refusé' }).waitFor();
  assert.strictEqual(await paul.page.locator('#abo-banner').isVisible(), false, 'les autres proches ne sont pas inquiétés');
  assert.match(await julie.page.locator('#abo-banner').innerText(), /À régler avant le .*Tout fonctionne encore jusque-là\./s);
  // Rien n'est dû chez Stripe dans cet essai (l'état est posé à la main) : le bouton le dit, sans page de paiement.
  await julie.page.click('#abo-banner-btn');
  await g.toast(julie, 'Tout est réglé.');
  const [portail] = await Promise.all([
    julie.page.waitForRequest((r) => r.url().startsWith('https://billing.stripe.test/')),
    g.ouvrirProfil(julie).then(() => julie.page.click('#btn-abo-page')).then(() => julie.page.click('#btn-portail-page')),
  ]);
  assert.ok(portail);
  await julie.page.goto(banc.origine);
  await g.attendreVue(julie, 'view-home');

  // Suspendu : tout est en pause, avec une explication adaptée.
  await s.db.doc(`families/${fid}`).update({ 'abonnement.statut': 'suspendu' });
  await paul.page.locator('#abo-banner', { hasText: "C'est Julie qui peut régler l'abonnement" }).waitFor();
  // L'accueil n'est plus que cet écran : rien à envoyer ni à appeler (Tanguy, 29/12). Un message déjà ouvert est refusé aussi.
  for (const id of ['#photo-nudge', '#tile-call', '#tile-phone', '#btn-invite']) assert.strictEqual(await paul.page.locator(id).isVisible(), false, `${id} retiré`);
  assert.strictEqual(await paul.page.locator('#abo-banner-btn').isVisible(), false, 'rien à régler pour un proche');
  await paul.page.evaluate(() => document.querySelector('#view-home [data-page="messages"]').click());
  await g.attendreVue(paul, 'view-messages');
  await paul.page.fill('#message-text', 'Coucou');
  await paul.page.click('#btn-message');
  assert.match(await g.texteFenetre(paul), /Papote est en pause\. Rien n'a été envoyé\. C'est Julie qui peut régler l'abonnement : pensez à lui en parler\./);
  await g.repondre(paul, 'OK');
  await paul.page.click('#view-messages .back');
  await paul.page.click('.nav-item[data-page="photos"]');
  await g.attendreVue(paul, 'view-photos');
  await paul.page.click('.fab[data-add="photo"]');
  assert.match(await g.texteFenetre(paul), /Papote est en pause/);
  await g.repondre(paul, 'OK');
  assert.strictEqual(await paul.page.locator('#sheet-post').isVisible(), false);
  await g.retourAccueil(paul); // Photos : la barre du bas, plus de flèche (cohérence, 23/11)
  await julie.page.locator('#abo-banner', { hasText: /Papote est en pause.*Tout revient dès que c'est réglé\./s }).waitFor();
  assert.strictEqual((await g.liste(`families/${fid}/posts`)).some((p) => p.text === 'Coucou'), false);
});
