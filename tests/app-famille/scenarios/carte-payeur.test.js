// « Changer le payeur » dans l'admin (24/12) : tant que le nouveau payeur n'a pas ajouté sa carte, celle de l'ancien est
// prélevée. L'appli la demande au nouveau, le dit à l'ancien, et l'admin garde une ligne « À faire ». Fonctions :
// carte-attendue.js, gestionCartePayeur (PAPOTE_FONCTIONS=<dossier functions> tant que main ne les a pas).

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

const { s, acteurs: a } = banc;
const GSTATIC = 'https://www.gstatic.com/firebasejs/12.19.0/';
const CAPTURES = process.env.PAPOTE_CAPTURES || '';

banc.brancher();

async function capture(t, nom, entiere = false) {
  if (!CAPTURES) return;
  await t.page.waitForTimeout(700);
  await t.page.screenshot({ path: path.join(CAPTURES, nom), fullPage: entiere });
}
const fenetre = (t) => t.page.locator('.dialog-back:not(.closing) .dialog');

async function ouvrirAdmin(nom, hash) {
  await banc.admin.auth().createUser({ uid: a.TANGUY.uid, email: a.TANGUY.email, emailVerified: true, displayName: 'Tanguy' }).catch(() => {});
  const jeton = await banc.admin.auth().createCustomToken(a.TANGUY.uid, { admin: true });
  const t = await banc.telephone(nom);
  await t.context.route('**/version.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await t.page.goto(`${banc.origine}/admin.html${hash}`);
  await t.page.evaluate(async ({ jeton: j, G }) => {
    const { getApp } = await import(`${G}firebase-app.js`);
    const { getAuth, signInWithCustomToken } = await import(`${G}firebase-auth.js`);
    await signInWithCustomToken(getAuth(getApp('admin')), j);
  }, { jeton, G: GSTATIC });
  await t.page.locator('#dashboard').waitFor({ state: 'visible' });
  return t;
}

/** L'accueil de l'appli, relu, sans les fenêtres du premier jour. */
async function accueil(t) {
  await t.page.goto(banc.origine);
  await t.page.locator('#view-home').waitFor({ state: 'visible' });
  await t.page.waitForTimeout(800);
  await g.fermerAccueil(t);
}
async function pageAbonnement(t) {
  await accueil(t);
  await g.ouvrirProfil(t);
  await g.attendreVue(t, 'view-profile');
  await t.page.click('#btn-abo-page');
  await g.attendreVue(t, 'view-abonnement');
  await t.page.locator('#factures-chargement').waitFor({ state: 'hidden' });
}

// Julie paie depuis un mois, Paul est dans la famille.
async function famille(julie, paul, cle) {
  const { fid, tab } = await g.familleInstallee(julie, { email: `julie.${cle}@exemple.fr`, prenom: 'Julie' });
  const uid = await g.rejoindre(julie, fid, paul, { email: `paul.${cle}@exemple.fr`, prenom: 'Paul' });
  s.avancer(31);
  s.stripe.finirEssai(tab.commande);
  await s.calme();
  return { fid, uid, commande: tab.commande };
}

test('Paul devient le payeur dans l\'admin : l\'appli lui demande sa carte, Julie sait que la sienne sert encore, puis tout rentre dans l\'ordre', async () => {
  const julie = await banc.telephone('Julie');
  const paul = await banc.telephone('Paul');
  const { fid, uid, commande } = await famille(julie, paul, 'appli');
  await s.appeler('gestionChangerPayeur', { fid, uid, nom: 'Paul Durand' }, a.TANGUY);
  await s.calme();

  // Paul : une carte « À faire » sur l'accueil, qui mène à la page avec l'explication et un seul bouton.
  await accueil(paul);
  const encart = paul.page.locator('#carte-encart');
  await encart.waitFor({ state: 'attached' });
  await paul.page.waitForFunction(() => !document.getElementById('carte-encart').hidden);
  await encart.scrollIntoViewIfNeeded();
  await capture(paul, 'appli-accueil-ajoutez-votre-carte.png');
  await encart.click();
  await g.attendreVue(paul, 'view-abonnement');
  assert.strictEqual(await paul.page.locator('#moyen-texte').innerText(), 'Vous payez maintenant l\'abonnement. En attendant votre carte, celle de Julie est encore prélevée.');
  assert.strictEqual(await paul.page.locator('#payeur-carte').isVisible(), false);
  await paul.page.locator('#factures-chargement').waitFor({ state: 'hidden' });
  await capture(paul, 'appli-page-ajouter-ma-carte.png');

  // Julie : Paul paie bientôt, sa carte à elle sert encore.
  await pageAbonnement(julie);
  await julie.page.locator('#payeur-texte', { hasText: 'Paul paie bientôt l\'abonnement. En attendant sa carte, la vôtre est encore prélevée.' }).waitFor();
  assert.strictEqual(await julie.page.locator('#carte-encart').evaluate((e) => e.hidden), true);
  await julie.page.locator('#payeur-carte').scrollIntoViewIfNeeded();
  await capture(julie, 'appli-ancien-payeur.png');

  // « Ajouter ma carte » : la page Stripe où il met la sienne, jamais celle qui montre la carte de Julie.
  const [requete] = await Promise.all([
    paul.page.waitForRequest((r) => r.url().startsWith('https://checkout.stripe.test/')),
    paul.page.locator('#btn-portail-page', { hasText: 'Ajouter ma carte' }).click(),
  ]);
  s.stripe.mettreSaCarte(requete.url().split('/').pop(), { nom: 'Paul Durand' });
  await s.calme();
  await paul.page.goto(`${banc.origine}/?payeur=ok`);
  await fenetre(paul).filter({ hasText: 'vous payez maintenant l\'abonnement' }).waitFor();
  assert.strictEqual((await s.lire(`commandes/${commande}`)).carteAttendue, undefined);
  await pageAbonnement(paul);
  await paul.page.locator('#btn-portail-page', { hasText: 'Changer de moyen de paiement' }).waitFor();
  assert.strictEqual(await paul.page.locator('#carte-encart').evaluate((e) => e.hidden), true);
  await pageAbonnement(julie);
  await julie.page.locator('#payeur-texte', { hasText: 'Paul paie l\'abonnement. Les factures sont à son nom.' }).waitFor();
});

test('admin : la carte qui manque est « À faire » sur l\'accueil et sur la commande ; renvoyer la demande, ou dire que c\'est déjà la sienne', async () => {
  const julie = await banc.telephone('Julie');
  const paul = await banc.telephone('Paul');
  const { fid, uid, commande } = await famille(julie, paul, 'admin');

  const t = await ouvrirAdmin('admin', `#clients/familles/${fid}`);
  await t.page.locator('.membre-ligne', { hasText: 'Paul' }).locator('[title^="Actions pour"]').click();
  await t.page.locator('.menu-points-liste:not([hidden]) button', { hasText: 'Changer le payeur' }).click();
  assert.match(await fenetre(t).innerText(), /lui demande sa carte par e-mail.*la carte de l'ancien payeur est encore prélevée/s);
  await capture(t, 'admin-changer-le-payeur.png');
  await fenetre(t).locator('input').fill('Paul Durand');
  await t.page.waitForTimeout(600);
  await fenetre(t).locator('button', { hasText: 'Changer le payeur' }).click();
  await t.page.locator('.membre-ligne', { hasText: 'Paul' }).filter({ hasText: 'carte pas encore ajoutée' }).waitFor();
  await s.calme();
  s.avancer(31);
  s.stripe.prelevementMensuel(commande);
  await s.calme();

  const accueilAdmin = await ouvrirAdmin('admin-accueil', '#commandes');
  const ligne = accueilAdmin.page.locator('[data-taches="Clients"] a', { hasText: 'Carte de Paul Durand pas encore ajoutée' });
  await ligne.waitFor();
  assert.match(await ligne.innerText(), /29,90 € prélevés chez/);
  await ligne.scrollIntoViewIfNeeded();
  await capture(accueilAdmin, 'admin-accueil-a-faire.png');
  await ligne.click();
  const carte = accueilAdmin.page.locator('.carte-a-faire', { hasText: 'Carte du payeur à ajouter' });
  await carte.waitFor();
  assert.match(await carte.innerText(), /Déjà prélevé chez .* : 29,90/);
  await capture(accueilAdmin, 'admin-commande-carte-a-ajouter.png');
  // Le numéro d'avant, encore sur une étiquette imprimée, retrouve la commande.
  const ancienNumero = (await s.lire(`commandes/${commande}`)).payeurs.at(-1).avant.code;
  await accueilAdmin.page.locator('#recherche').fill(ancienNumero);
  await accueilAdmin.page.locator('#resultats', { hasText: 'Paul Durand' }).waitFor();
  await accueilAdmin.page.locator('#recherche').fill('');
  s.boite.length = 0;
  await carte.getByRole('button', { name: 'Renvoyer la demande' }).click();
  await accueilAdmin.page.locator('.annonce', { hasText: 'Demande renvoyée à paul.admin@exemple.fr.' }).waitFor();
  assert.deepStrictEqual(s.boite.map((m) => m.a), ['paul.admin@exemple.fr']);

  await carte.getByRole('button', { name: 'C\'est déjà sa carte' }).click();
  await fenetre(accueilAdmin).waitFor();
  await accueilAdmin.page.waitForTimeout(600);
  await fenetre(accueilAdmin).getByRole('button', { name: 'C\'est déjà sa carte' }).click();
  await carte.waitFor({ state: 'detached' });
  assert.strictEqual((await s.lire(`commandes/${commande}`)).carteAttendue, undefined);
  assert.strictEqual((await s.lire(`families/${fid}`)).carteAttendue, undefined);
});

test('Décès déclaré : l\'accueil ne réclame plus ni la carte, ni d\'enregistrer le numéro de Mamie', async () => {
  const julie = await banc.telephone('Julie');
  const paul = await banc.telephone('Paul');
  const { fid, uid } = await famille(julie, paul, 'deuil');
  await s.appeler('gestionChangerPayeur', { fid, uid, nom: 'Paul Petit' }, a.TANGUY);
  await s.calme();
  await accueil(paul);
  await paul.page.waitForFunction(() => ['carte-encart', 'contact-encart'].every((id) => !document.getElementById(id).hidden));
  await capture(paul, 'deuil-avant.png');
  await s.db.doc(`families/${fid}`).update({ fin: { etat: 'deces' } });
  await paul.page.waitForFunction(() => ['carte-encart', 'contact-encart'].every((id) => document.getElementById(id).hidden));
  await accueil(paul);
  await paul.page.waitForTimeout(1500);
  assert.deepStrictEqual(await paul.page.evaluate(() => ['carte-encart', 'contact-encart'].map((id) => document.getElementById(id).hidden)), [true, true]);
  await capture(paul, 'deuil-apres.png');
  // La page « Abonnement et paiement » propose toujours d'ajouter la carte.
  await pageAbonnement(paul);
  await paul.page.locator('#btn-portail-page', { hasText: 'Ajouter ma carte' }).waitFor();
});
