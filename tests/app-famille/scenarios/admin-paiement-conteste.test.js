// Paiement contesté à la banque : dans « À faire » jusqu'à « C'est réglé » (functions/contestations.js).

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');

const { s, acteurs: a } = banc;
const GSTATIC = 'https://www.gstatic.com/firebasejs/12.19.0/';
banc.brancher();
const D = process.env.CAPTURES_DIR || null;
const capture = async (p, nom) => { if (D) { await p.waitForTimeout(800); require('fs').mkdirSync(D, { recursive: true }); await p.screenshot({ path: `${D}/${nom}.png` }); } };

test('Paiement repris par la banque : ligne rouge et bloc sur la commande, « C\'est réglé » les retire', async () => {
  await a.tablettePreparee();
  const { abonnement } = await a.commanderEtPayer({ email: 'lucie@exemple.fr', nom: 'Lucie Morel' });
  await s.db.doc(`commandes/${abonnement}`).update({ expedition: 'envoyee', contestations: [{ id: 'dp_1', montant: 2990, motif: 'fraudulent', le: Date.now() - 200 * 864e5, issue: 'perdue' }] });
  await banc.admin.auth().createUser({ uid: a.TANGUY.uid, email: a.TANGUY.email, emailVerified: true, displayName: 'Tanguy' }).catch(() => {});
  const jeton = await banc.admin.auth().createCustomToken(a.TANGUY.uid, { admin: true });
  const { page: p, context } = await banc.telephone('admin-conteste', { largeur: 390, hauteur: 844 });
  await context.route('**/version.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await p.goto(`${banc.origine}/admin.html#commandes`);
  await p.evaluate(async ({ jeton: j, G }) => {
    const { getApp } = await import(`${G}firebase-app.js`);
    const { getAuth, signInWithCustomToken } = await import(`${G}firebase-auth.js`);
    await signInWithCustomToken(getAuth(getApp('admin')), j);
  }, { jeton, G: GSTATIC });
  const ligne = p.locator('li.ligne-tache:visible', { hasText: 'Lucie Morel doit encore 29,90 €' }).first();
  await ligne.waitFor({ timeout: 20_000 });
  await capture(p, 'admin-a-faire');
  await p.goto(`${banc.origine}/admin.html#commande/${abonnement}`);
  const bloc = p.getByRole('region', { name: 'À faire' }).filter({ hasText: 'Paiement contesté à la banque' });
  await bloc.waitFor({ timeout: 20_000 });
  await bloc.scrollIntoViewIfNeeded();
  await capture(p, 'admin-commande');
  await bloc.getByRole('button', { name: 'C\'est réglé' }).click();
  await p.locator('.dialog-back:not(.closing)').getByRole('button', { name: 'C\'est réglé' }).click();
  await bloc.waitFor({ state: 'detached', timeout: 20_000 });
  assert.ok((await s.lire(`commandes/${abonnement}`)).contestations[0].regleeLe);
});
