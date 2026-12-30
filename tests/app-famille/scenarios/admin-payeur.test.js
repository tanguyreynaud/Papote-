// « Changer le payeur » (Tanguy, 09/12) : sur la fiche d'une famille, l'admin choisit un proche ; il devient
// responsable principal, la commande et la fiche du client chez Stripe passent à son adresse, l'ancien payeur reste
// simple responsable. Fonction : gestionChangerPayeur (PAPOTE_FONCTIONS=<dossier functions> tant que main ne l'a pas).

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const banc = require('../banc');

const { s, acteurs: a } = banc;
const GSTATIC = 'https://www.gstatic.com/firebasejs/12.19.0/';
const FID = 'famille-payeur';
const CAPTURES = process.env.PAPOTE_CAPTURES || '';

banc.brancher();

async function ouvrirAdmin(nom, hash) {
  await banc.admin.auth().createUser({ uid: a.TANGUY.uid, email: a.TANGUY.email, emailVerified: true, displayName: 'Tanguy' }).catch(() => {});
  const jeton = await banc.admin.auth().createCustomToken(a.TANGUY.uid, { admin: true });
  const t = await banc.telephone(nom, { largeur: 1280, hauteur: 900 });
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
const fenetre = (t) => t.page.locator('.dialog-back:not(.closing) .dialog');
const ligne = (t, prenom) => t.page.locator('.membre-ligne', { hasText: prenom });
const capture = async (t, nom) => { if (CAPTURES) await t.page.waitForTimeout(700); if (CAPTURES) await t.page.screenshot({ path: path.join(CAPTURES, nom) }); };

test('admin : « Changer le payeur » fait du proche choisi le responsable principal, commande et Stripe à son adresse', async () => {
  s.stripe.etat.clients.set('cus_paul', { id: 'cus_paul', email: 'paul@exemple.fr', name: 'Paul Martin', invoice_settings: {} });
  await s.db.doc(`families/${FID}`).set({
    name: 'Mamie Rose', code: 'FAMI2345', createdBy: 'paul', admins: [], proprietaireEmail: 'paul@exemple.fr',
    abonnement: { statut: 'actif', stripeCustomerId: 'cus_paul', stripeSubscriptionId: 'sub_paul' },
  });
  await s.db.doc('commandes/sub_paul').set({ email: 'paul@exemple.fr', nom: 'Paul Martin', fid: FID, statutStripe: 'active', expedition: 'envoyee' });
  const fiche = (uid, name, email) => s.db.doc(`families/${FID}/members/${uid}`)
    .set({ name, role: 'famille', uid, email, status: 'active', joinedAt: s.Timestamp.fromMillis(Date.now() - 30 * 24 * 3600e3) });
  await fiche('paul', 'Paul', 'paul@exemple.fr');
  await fiche('lea', 'Léa', 'lea@exemple.fr');

  const t = await ouvrirAdmin('ordinateur', `#clients/familles/${FID}`);
  await ligne(t, 'Léa').waitFor();
  assert.match(await ligne(t, 'Paul').innerText(), /Responsable principal/);
  assert.strictEqual(await ligne(t, 'Paul').locator('button').count(), 0, 'pas de menu pour celui qui paie');

  await ligne(t, 'Léa').locator('[title^="Actions pour"]').click();
  const menu = t.page.locator('.menu-points-liste:not([hidden])');
  assert.strictEqual(await menu.locator('button', { hasText: 'Faire propriétaire' }).count(), 0);
  await capture(t, 'admin-menu-proche.png');
  await menu.locator('button', { hasText: 'Changer le payeur' }).click();
  const texte = await fenetre(t).innerText();
  assert.match(texte, /Léa paiera pour la famille de Mamie Rose/);
  assert.match(texte, /lea@exemple\.fr/);
  await capture(t, 'admin-changer-le-payeur.png');

  // Annuler : rien ne change. Un vrai toucher, pas un 2e coup du même doigt : la fenêtre ignore un toucher à moins de
  // 0,5 s et 40 px de celui qui l'a ouverte (double appui), et « Annuler » s'ouvre parfois juste sous le menu (23/12).
  await t.page.waitForTimeout(600);
  await fenetre(t).locator('button', { hasText: 'Annuler' }).click();
  await fenetre(t).waitFor({ state: 'detached' });
  assert.strictEqual((await s.lire(`families/${FID}`)).createdBy, 'paul');

  await ligne(t, 'Léa').locator('[title^="Actions pour"]').click();
  await t.page.locator('.menu-points-liste:not([hidden]) button', { hasText: 'Changer le payeur' }).click();
  await fenetre(t).locator('input').fill('Léa Durand');
  // Même garde qu'au-dessus : sous WebKit, « Changer le payeur » de la fenêtre tombe à moins de 40 px de l'article du
  // menu qui l'a ouverte, et le remplissage du champ prend moins de 0,5 s : le toucher était pris pour un double appui.
  await t.page.waitForTimeout(600);
  await fenetre(t).locator('button', { hasText: 'Changer le payeur' }).click();
  await t.page.locator('.membre-ligne', { hasText: 'Léa' }).filter({ hasText: 'Responsable principal' }).waitFor();
  assert.match(await ligne(t, 'Paul').innerText(), /Responsable · paul@exemple\.fr/);
  // Le cadre « Commande, client et tablette » suit sans recharger la page.
  await t.page.locator('#famille-liens', { hasText: 'Léa Durand' }).waitFor();
  await capture(t, 'admin-payeur-change.png');

  const fam = await s.lire(`families/${FID}`);
  assert.strictEqual(fam.createdBy, 'lea');
  assert.deepStrictEqual(fam.admins, ['paul']);
  assert.strictEqual(fam.proprietaireEmail, 'lea@exemple.fr');
  const c = await s.lire('commandes/sub_paul');
  assert.strictEqual(c.email, 'lea@exemple.fr');
  assert.strictEqual(c.nom, 'Léa Durand');
  const client = s.stripe.etat.clients.get('cus_paul');
  assert.strictEqual(client.email, 'lea@exemple.fr');
  assert.strictEqual(client.name, 'Léa Durand');
});
