// Paiement à vérifier avant l'envoi (30/12) : une ligne rouge dans « À faire », les raisons sur la commande, « C'est vérifié »
// retire l'alerte. Demande la partie serveur (functions/fausses-commandes.js).

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');

const { s, acteurs: a } = banc;
const GSTATIC = 'https://www.gstatic.com/firebasejs/12.19.0/';

banc.brancher();

async function ouvrirAdmin(nom, hash, taille) {
  await banc.admin.auth().createUser({ uid: a.TANGUY.uid, email: a.TANGUY.email, emailVerified: true, displayName: 'Tanguy' }).catch(() => {});
  const jeton = await banc.admin.auth().createCustomToken(a.TANGUY.uid, { admin: true });
  const t = await banc.telephone(nom, taille);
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

const D = process.env.CAPTURES_DIR || null;
const capture = async (p, nom) => { if (D) { await p.waitForTimeout(800); require('fs').mkdirSync(D, { recursive: true }); await p.screenshot({ path: `${D}/${nom}.png` }); } };

test('paiement à vérifier : ligne « À faire », raisons sur la commande, « C\'est vérifié » retire l\'alerte', async () => {
  await a.tablettePreparee();
  const { abonnement } = await a.commanderEtPayer({ email: 'lucie@exemple.fr', nom: 'Lucie Morel' });
  await s.calme();
  await s.db.doc(`commandes/${abonnement}`).update({ alerteFraude: { raisons: ['Stripe juge ce paiement risqué'], le: s.Timestamp.now() } });
  const { page: p } = await ouvrirAdmin('admin-paiement', `#commande/${abonnement}`, { largeur: 390, hauteur: 844 });
  const bloc = p.getByRole('region', { name: 'À faire' }).filter({ hasText: 'Paiement à vérifier avant d\'envoyer la tablette' });
  await bloc.getByText('Pourquoi : Stripe juge ce paiement risqué.').waitFor();
  await bloc.scrollIntoViewIfNeeded();
  await capture(p, '2-commande');
  // Tant que ce n'est pas vérifié, l'envoi ne commence pas.
  const preparer = p.getByRole('button', { name: 'Préparer l\'envoi' }).first();
  await preparer.click();
  const avis = p.getByText('Le paiement de cette commande est à vérifier');
  await avis.waitFor();
  await capture(p, '3-envoi-retenu');
  await p.locator('.dialog-back:not(.closing) button').last().click();
  await avis.waitFor({ state: 'detached' });
  await bloc.getByRole('button', { name: 'C\'est vérifié' }).click();
  await p.locator('.dialog-back:not(.closing)').getByRole('button', { name: 'C\'est vérifié' }).click();
  await bloc.waitFor({ state: 'detached', timeout: 20_000 });
  await capture(p, '4-verifie');
  assert.ok((await s.lire(`commandes/${abonnement}`)).alerteFraude.verifieeLe, 'noté sur la commande');
  await preparer.click();
  await p.locator('.pc-corps').waitFor({ timeout: 20_000 });
});

test('la ligne rouge est dans « À faire » de Clients', async () => {
  await a.tablettePreparee();
  const { abonnement } = await a.commanderEtPayer({ email: 'lucie@exemple.fr', nom: 'Lucie Morel' });
  await s.calme();
  await s.db.doc(`commandes/${abonnement}`).update({ alerteFraude: { raisons: ['Stripe juge ce paiement risqué'], le: s.Timestamp.now() } });
  const { page: p } = await ouvrirAdmin('admin-paiement-liste', '#commandes', { largeur: 390, hauteur: 844 });
  const ligne = p.locator('li.ligne-tache:visible', { hasText: 'Vérifier avant d\'envoyer' }).filter({ hasText: 'Lucie Morel' });
  await ligne.first().waitFor({ timeout: 20_000 });
  assert.ok(await ligne.first().locator('a.urgent').count(), 'en rouge');
  await capture(p, '1-a-faire');
});
