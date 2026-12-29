// Racheter un article en un clic (Tanguy, 28/12) : le lien du vendeur se colle une fois sur la fiche (même au milieu d'un
// texte « Partager »), puis « Racheter » est sur la fiche, dans la liste et dans « À faire » quand le stock est bas.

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

test('le lien collé une fois, « Racheter » partout où le stock se voit', async () => {
  await s.db.doc('accessoires/pochettes').set({ nom: 'Pochette à bulles', rayon: 'emballage', quantite: 2, seuil: 5, parEnvoi: '', creeLe: s.FieldValue.serverTimestamp() });
  const t = await ouvrirAdmin('admin-racheter', '#accessoire/pochettes', { largeur: 390, hauteur: 844 });
  const p = t.page;
  const ligne = p.locator('#dx-corps dd.modifiable', { hasText: 'lien à ajouter' });
  await ligne.waitFor({ timeout: 20_000 });
  assert.strictEqual(await p.locator('#dx-corps a.racheter').count(), 0, 'pas de bouton sans lien');
  await ligne.click();
  const feuille = p.locator('dialog.feuille-saisie[open]');
  await feuille.locator('.feuille-champ').fill('pas un lien');
  await feuille.getByRole('button', { name: 'Enregistrer' }).click();
  await p.getByText('Collez l\'adresse de la page du vendeur').waitFor();
  await p.keyboard.press('Escape');
  if (!await feuille.count()) await ligne.click();
  await feuille.locator('.feuille-champ').fill('Regarde cet article : https://www.exemple.fr/pochette?taille=A4 à bientôt');
  await feuille.getByRole('button', { name: 'Enregistrer' }).click();
  const bouton = p.locator('#dx-corps a.racheter');
  await bouton.waitFor({ timeout: 20_000 });
  assert.strictEqual(await bouton.getAttribute('href'), 'https://www.exemple.fr/pochette?taille=A4');
  assert.strictEqual(await bouton.getAttribute('target'), '_blank');
  await p.evaluate(() => { location.hash = '#stock/emballage'; });
  await p.locator('#t-emballage a.racheter[href*="exemple.fr"]').waitFor();
  // « À faire » : le même lien sur la ligne du stock bas, sans ouvrir la fiche.
  await p.waitForFunction(() => [...document.querySelectorAll('li.ligne-tache')].some((li) => /Pochette à bulles/.test(li.textContent) && li.querySelector('a.racheter')));
});
