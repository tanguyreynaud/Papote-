// Panne confirmée (Tanguy, 25/12) : l'admin propose de rembourser le mois, sur l'accueil et sur la commande ; rien n'est
// rendu sans son oui. Fonctions : mois-panne.js (PAPOTE_FONCTIONS=<dossier functions> tant que main ne l'a pas).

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
  // L'admin à la même date que le serveur du banc, avancé d'un mois.
  await t.page.clock.install({ time: new Date(Date.now()) });
  await t.page.goto(`${banc.origine}/admin.html${hash}`);
  await t.page.evaluate(async ({ jeton: j, G }) => {
    const { getApp } = await import(`${G}firebase-app.js`);
    const { getAuth, signInWithCustomToken } = await import(`${G}firebase-auth.js`);
    await signInWithCustomToken(getAuth(getApp('admin')), j);
  }, { jeton, G: GSTATIC });
  await t.page.locator('#dashboard').waitFor({ state: 'visible' });
  return t;
}

test('tablette en panne reçue : « À faire » mène à la commande, « Rembourser un mois », puis plus rien à faire', async () => {
  const julie = await banc.telephone('Julie');
  const { tab } = await g.familleInstallee(julie, { email: 'julie.panne@exemple.fr', prenom: 'Julie' });
  s.avancer(31);
  s.stripe.finirEssai(tab.commande);
  await s.calme();
  await s.appeler('gestionStock', { action: 'remplacer', commande: tab.commande, element: 'tablette', raison: 'panne', motif: 'écran noir' }, a.TANGUY);
  s.avancer(3);
  await s.appeler('gestionStock', { action: 'reparee', commande: tab.commande }, a.TANGUY);
  await s.calme();

  const t = await ouvrirAdmin('admin', '#commandes');
  const ligne = t.page.locator('[data-taches="Clients"] a', { hasText: 'rembourser un mois ?' });
  await ligne.waitFor();
  await ligne.scrollIntoViewIfNeeded();
  await capture(t, 'panne-a-faire.png');
  await ligne.click();
  const carte = t.page.locator('.carte-a-faire', { hasText: 'Rembourser le mois de panne ?' });
  await carte.waitFor();
  await carte.scrollIntoViewIfNeeded();
  await capture(t, 'panne-commande.png');
  await carte.locator('button', { hasText: 'Rembourser un mois' }).click();
  await fenetre(t).filter({ hasText: 'Rembourser un mois à' }).waitFor();
  assert.strictEqual(s.stripe.etat.remboursements.length, 0);
  await capture(t, 'panne-confirmer.png');
  await fenetre(t).locator('button', { hasText: /^Rembourser$/ }).click();
  await carte.waitFor({ state: 'detached' });
  assert.deepStrictEqual(s.stripe.etat.remboursements.map((r) => r.amount), [2990]);
});
