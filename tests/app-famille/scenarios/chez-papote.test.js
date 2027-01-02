// Statut « chez Papote » (Tanguy, 23/12) : la tablette entre dans sa famille pendant la préparation du colis, muette ;
// l'appli des proches ne la montre pas arrivée. Son premier allumage après « Colis déposé » lance tout. En panne : la
// même revient réparée, ou une autre part. Fonctions : gestionStock « relier », « reparee », « renvoyee »
// (PAPOTE_FONCTIONS=<dossier functions> tant que main ne les a pas).

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s, acteurs: a } = banc;
const GSTATIC = 'https://www.gstatic.com/firebasejs/12.19.0/';

banc.brancher();

async function ouvrirAdmin(nom, hash) {
  await banc.admin.auth().createUser({ uid: a.TANGUY.uid, email: a.TANGUY.email, emailVerified: true, displayName: 'Tanguy' }).catch(() => {});
  const jeton = await banc.admin.auth().createCustomToken(a.TANGUY.uid, { admin: true });
  const t = await banc.telephone(nom, { largeur: 1280, hauteur: 900 });
  await t.context.route('**/version.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  t.context.on('page', (autre) => { if (autre !== t.page) autre.close().catch(() => {}); });
  await t.page.goto(`${banc.origine}/admin.html${hash}`);
  await t.page.evaluate(async ({ jeton: j, G }) => {
    const { getApp } = await import(`${G}firebase-app.js`);
    const { getAuth, signInWithCustomToken } = await import(`${G}firebase-auth.js`);
    await signInWithCustomToken(getAuth(getApp('admin')), j);
  }, { jeton, G: GSTATIC });
  await t.page.locator('#dashboard').waitFor({ state: 'visible' });
  return t;
}
const capture = async (t, nom) => { if (process.env.PAPOTE_CAPTURE) { await t.page.waitForTimeout(500); await t.page.screenshot({ path: `${process.env.PAPOTE_CAPTURE}/${nom}.png` }); } };
const bouton = (t, nom) => t.page.locator('#dc-corps').getByRole('button', { name: nom, exact: true });
async function confirmer(t, nom) {
  const f = t.page.locator('.dialog-back:not(.closing) .dialog');
  await f.getByRole('button', { name: nom }).click();
  await f.waitFor({ state: 'detached' });
  await t.page.locator('#dc-corps .annonce').waitFor({ timeout: 15_000 });
  await s.calme();
}

/** Marie a commandé, sa tablette est chez Mamie ; puis panne déclarée. */
async function enPanne() {
  const tablette = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: 'marie@exemple.fr', nom: 'Marie Dupont', carte: true, proche: 'Mamie Emma' });
  await a.preparerEtEnvoyer(id, tablette);
  s.avancer(1);
  await a.afficherCode(tablette);
  await a.entrerDansLaFamille(tablette);
  const marie = await banc.telephone('Marie', { largeur: 390, hauteur: 780 });
  await g.toucherLeLien(marie.page, g.adresseDuLienMail((await g.codesEmail('marie@exemple.fr'))[0]));
  await g.attendreVue(marie, 'view-moi', 30_000);
  await g.remplirMoi(marie, { prenom: 'Marie' });
  await g.attendreVue(marie, 'view-home', 30_000);
  await s.appeler('gestionStock', { action: 'remplacer', commande: id, element: 'tablette', raison: 'panne', motif: 'écran noir' }, a.TANGUY);
  await s.calme();
  return { tablette, id, marie, tg: await ouvrirAdmin('ordinateur', `#commande/${id}`) };
}

// Casse payée (statut « preleve ») : le bouton manquait, alors que le serveur l'accepte (4e semaine jouée, 01/01).
test('casse payée : la remplaçante notée déposée trop tôt ou revenue a aussi « Elle est encore chez moi »', async () => {
  const [tablette, neuve] = [await a.tablettePreparee(), await a.tablettePreparee()];
  await a.simSurTablette(tablette); await a.simSurTablette(neuve);
  const { abonnement: id } = await a.commanderEtPayer({ email: 'lea@exemple.fr', nom: 'Lea Martin', carte: true });
  await a.preparerEtEnvoyer(id, tablette);
  s.avancer(1);
  await a.afficherCode(tablette);
  await a.entrerDansLaFamille(tablette);
  await s.appeler('gestionStock', { action: 'remplacer', commande: id, element: 'tablette', raison: 'casse', nouveau: neuve.fiche }, a.TANGUY);
  await s.appeler('gestionStock', { action: 'renvoyee', commande: id }, a.TANGUY);
  await s.calme();
  const tg = await ouvrirAdmin('ordinateur', `#commande/${id}`);
  await tg.page.locator('[title^="Actions pour la commande"]').first().click();
  await tg.page.locator('.menu-points-liste:not([hidden])').getByText('Elle est encore chez moi').click();
  await confirmer(tg, 'Elle est chez moi');
  assert.ok(!(await s.lire(`commandes/${id}`)).remplacement.renvoyeeLe);
});

test('panne : « Réparée, je renvoie la même » ; l\'appli dit la réparation, puis « Colis déposé », puis elle est de retour', async () => {
  const { tablette, id, marie, tg } = await enPanne();
  const avant = (await s.lire(`commandes/${id}`)).tabletteRelieeLe;
  await bouton(tg, 'J\'envoie une autre tablette').waitFor();
  await capture(tg, 'panne-deux-choix');
  await bouton(tg, 'Réparée, je renvoie la même').click();
  await confirmer(tg, 'Renvoyer la même');
  const carte = marie.page.locator('#tablette-en-route');
  await carte.filter({ hasText: 'La tablette de Mamie Emma est chez Papote pour une réparation. Vos envois l\'attendent.' }).waitFor({ timeout: 15_000 });
  await capture(marie, 'appli-reparation');
  // Allumée sur l'établi : rien ne change.
  await a.allumer(tablette);
  assert.ok(Object.keys((await s.lire(`families/${tablette.fid}`)).chezPapote || {}).length, 'encore chez Papote');
  await capture(tg, 'panne-reparation');
  await bouton(tg, 'Colis déposé').click();
  await confirmer(tg, 'Colis déposé');
  await carte.filter({ hasText: 'La tablette est en route.' }).waitFor({ timeout: 15_000 });
  // Touché trop tôt, elle est encore sur l'établi (relecture du 24/12) : ⋮ « Elle est encore chez moi », puis le vrai dépôt.
  const direct = tg.page.locator('#dc-corps .menu-points-direct button', { hasText: 'Elle est encore chez moi' });
  if (await direct.count()) await direct.first().click();
  else {
    await tg.page.locator('[title^="Actions pour la commande"]').first().click();
    await tg.page.locator('.menu-points-liste:not([hidden])').getByText('Elle est encore chez moi').click();
  }
  await capture(tg, 'encore-chez-moi');
  await confirmer(tg, 'Elle est chez moi');
  await carte.filter({ hasText: 'chez Papote pour une réparation' }).waitFor({ timeout: 15_000 });
  s.avancer(2);
  await a.allumer(tablette);
  assert.strictEqual((await s.lire(`commandes/${id}`)).remplacement.statut, 'reparation', 'allumée sur l\'établi : pas arrivée');
  await bouton(tg, 'Colis déposé').click();
  await confirmer(tg, 'Colis déposé');
  await carte.filter({ hasText: 'La tablette est en route.' }).waitFor({ timeout: 15_000 });
  s.avancer(2);
  await a.allumer(tablette);
  await carte.waitFor({ state: 'hidden', timeout: 15_000 });
  const c = await s.lire(`commandes/${id}`);
  assert.strictEqual(c.remplacement.statut, 'fait');
  assert.deepStrictEqual(c.tabletteRelieeLe, avant, 'les 30 jours ne repartent pas');
  assert.ok(!(await s.lire(`families/${tablette.fid}`)).chezPapote);
});

test('panne : « J\'envoie une autre tablette » ouvre le remplacement, même après une réparation ratée', async () => {
  const { tablette, tg } = await enPanne();
  await bouton(tg, 'Réparée, je renvoie la même').click();
  await confirmer(tg, 'Renvoyer la même');
  await bouton(tg, 'J\'envoie une autre tablette').click();
  await tg.page.locator('#dc-corps .zone-remplacement').getByRole('button', { name: 'Ancienne reçue : envoyer la nouvelle' }).waitFor();
  assert.ok(await s.lire(`families/${tablette.fid}/members/${tablette.tabletUid}`));
});
