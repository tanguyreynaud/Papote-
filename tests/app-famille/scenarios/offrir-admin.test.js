// « Offrir le service » à une famille qui paie, et l'abonnement que Stripe ne connaît pas dans « À faire » (passage au vrai
// Stripe, 25/12). Fonctions : passer-offerte.js (PAPOTE_FONCTIONS=<dossier functions> tant que main ne l'a pas).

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

test('famille qui paie : « Offrir le service » arrête son abonnement ; abonnement inconnu de Stripe : une ligne « À faire »', async () => {
  const emma = await banc.telephone('Emma');
  const { tab, fid } = await g.familleInstallee(emma, { email: 'emma.offrir@exemple.fr', prenom: 'Emma' });
  s.avancer(31);
  s.stripe.finirEssai(tab.commande);
  await s.calme();
  const famille = fid || (await s.lire(`commandes/${tab.commande}`)).fid;

  // Nouveau compte Stripe : l'abonnement d'essai n'y existe pas.
  const abo = s.stripe.etat.abonnements.get(tab.commande);
  s.stripe.etat.abonnements.delete(tab.commande);
  await s.tache('gestionAutomatique');
  const t = await ouvrirAdmin('admin', '#commandes');
  const ligne = t.page.locator('[data-taches="Clients"] a', { hasText: 'n\'existe pas chez Stripe' });
  await ligne.waitFor();
  await ligne.scrollIntoViewIfNeeded();
  await capture(t, 'offrir-inconnu.png');
  s.stripe.etat.abonnements.set(tab.commande, abo);

  await t.page.goto(`${banc.origine}/admin.html#clients/familles/${famille}`);
  const actions = t.page.locator('#famille-actions, .famille-tete, main').first();
  await actions.waitFor();
  await t.page.locator('button[aria-label*="ctions"]:visible').first().click();
  await capture(t, 'offrir-menu.png');
  await t.page.locator('button:visible', { hasText: /^Offrir le service$/ }).click();
  await fenetre(t).filter({ hasText: 'plus rien n\'est prélevé' }).waitFor();
  await capture(t, 'offrir-question.png');
  assert.strictEqual(abo.status, 'active', 'rien avant son oui');
  await fenetre(t).locator('button', { hasText: /^Offrir le service$/ }).click();
  await t.page.locator('text=Service offert').first().waitFor();
  await capture(t, 'offrir-apres.png');
  await s.calme();
  assert.strictEqual(s.stripe.etat.abonnements.get(tab.commande).status, 'canceled');
  const [f, c] = [await s.lire(`families/${famille}`), await s.lire(`commandes/${tab.commande}`)];
  assert.deepStrictEqual([f.abonnement.statut, c.offerte, c.restitution, c.dernierMois], ['offert', true, undefined, undefined]);
});
