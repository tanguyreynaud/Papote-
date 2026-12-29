// Commande toujours pas reçue (Tanguy, 29/12) : une ligne par commande dans « À faire », et trois réponses dans la même fenêtre.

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

test('toujours pas reçue : attendre 7 jours, pas arrivé, reçu', async () => {
  for (const [id, fournisseur, jours] of [['r1', 'Amazon', 12], ['r2', 'Cdiscount', 15], ['r3', 'Temu', 20], ['r4', 'Boulanger', 3]]) {
    const date = s.Timestamp.fromMillis(Date.now() - jours * 864e5);
    await s.db.doc(`depenses/${id}`).set({ fournisseur, libelle: 'Tablette', categorie: 'tablettes', montant: 12000, date, numero: `N-${id}` });
    await s.db.doc(`stock/b-${id}`).set({ etat: 'commandee', modele: 'Blackview Tab 60', fournisseur, depense: id, acheteeLe: date, commande: null, prixAchat: 12000 });
  }
  const { page: p } = await ouvrirAdmin('admin-en-retard', '#colis', { largeur: 390, hauteur: 844 });
  const ligne = (vendeur) => p.locator('li.ligne-tache:visible', { hasText: `Commande ${vendeur}` });
  const fenetre = p.locator('.dialog-back:not(.closing) .dialog');
  // La liste du téléphone montre 3 lignes, puis « Voir les autres ».
  const liste = p.locator('[data-taches="Envois,Matériel"]:visible');
  await liste.locator('li').first().waitFor({ timeout: 20_000 });
  if (await liste.locator('.voir-plus button').count()) await liste.locator('.voir-plus button').click();
  await ligne('Amazon').waitFor({ timeout: 20_000 });
  assert.strictEqual(await ligne('Boulanger').count(), 0, 'achetée il y a 3 jours : trop tôt');

  await ligne('Amazon').locator('a').first().click();
  await fenetre.getByRole('button', { name: 'Attendre encore 7 jours' }).click();
  await fenetre.getByText('Le rappel revient dans 7 jours').waitFor();
  await fenetre.waitFor({ state: 'detached', timeout: 10_000 });
  await ligne('Amazon').waitFor({ state: 'detached' });
  assert.ok((await s.lire('depenses/r1')).attendreJusqua > Date.now() + 6 * 864e5);

  await ligne('Cdiscount').locator('a').first().click();
  await fenetre.getByRole('button', { name: 'Pas arrivé' }).click();
  await p.getByRole('button', { name: 'Signaler', exact: true }).click(); // tout est déjà compté « Pas arrivé »
  await p.getByRole('button', { name: 'Copier le message pour le vendeur' }).waitFor({ timeout: 20_000 });
  assert.deepStrictEqual((await s.lire('depenses/r2')).problemes[0].produits.map((q) => [q.probleme, q.n]), [['manquant', 1]]);

  await p.evaluate(() => { location.hash = '#colis'; });
  await ligne('Temu').locator('a').first().click();
  await fenetre.getByRole('button', { name: 'J\'ai reçu' }).click();
  await p.getByRole('button', { name: 'Recevoir 1 tablette' }).click(); // sa commande est déjà cochée, elle seule
  await p.getByText('Colis reçu : 1 boîte').waitFor({ timeout: 20_000 });
  assert.strictEqual((await s.lire('stock/b-r3')).etat, 'en-stock');
  assert.strictEqual((await s.lire('stock/b-r4')).etat, 'commandee');
});
