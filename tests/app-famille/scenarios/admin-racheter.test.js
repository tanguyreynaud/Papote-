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
  const modifier = p.locator('#dx-corps .gf-boutons').getByRole('button', { name: 'Modifier' });
  await modifier.waitFor({ timeout: 20_000 });
  assert.strictEqual(await p.locator('#dx-corps a.racheter').count(), 0, 'pas de bouton sans lien');
  await modifier.click();
  const feuille = p.locator('dialog.feuille-saisie[open]');
  await feuille.getByLabel('Page d\'achat').first().fill('pas un lien');
  await feuille.getByRole('button', { name: 'Enregistrer' }).click();
  await p.getByText('Collez l\'adresse de la page du vendeur').waitFor();
  await feuille.getByLabel('Page d\'achat').first().fill('Regarde cet article : https://www.exemple.fr/pochette?taille=A4 à bientôt');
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

test('la fiche d\'un article se lit sans contradiction, et le bureau reste hors des colis (29/12)', async () => {
  await s.db.doc('accessoires/verre').set({ nom: 'Verre trempé', rayon: 'tablette', quantite: 2, parEnvoi: '', prixAchat: 425, creeLe: s.FieldValue.serverTimestamp() });
  const t = await ouvrirAdmin('admin-article', '#accessoire/verre', { largeur: 390, hauteur: 844 });
  const p = t.page;
  const fiche = p.locator('#dx-corps .gf');
  await fiche.getByText('Jamais').waitFor({ timeout: 20_000 });
  assert.doesNotMatch(await fiche.innerText(), /onsommé|Au retour|par colis/);
  const feuille = p.locator('dialog.feuille-saisie[open]');
  await fiche.getByRole('button', { name: 'Modifier' }).click();
  await feuille.locator('select[aria-label="Dans les colis"]').selectOption('tous');
  await feuille.getByRole('button', { name: 'Enregistrer' }).click();
  await fiche.getByText('1 dans chaque colis').waitFor({ timeout: 20_000 });
  // Le rare est dans le ⋮ : reste collé sur la tablette.
  await fiche.locator('.menu-points-bouton').click();
  await p.getByRole('menuitem', { name: 'Corriger la fiche' }).click();
  await feuille.locator('select[aria-label="Au retour"]').selectOption('colle');
  await feuille.getByRole('button', { name: 'Enregistrer' }).click();
  await fiche.getByText('Reste collé sur la tablette').waitFor({ timeout: 20_000 });
  // Cassé : le résultat s'affiche dans la fenêtre.
  await fiche.getByRole('button', { name: 'Cassé ou perdu' }).click();
  await feuille.getByRole('button', { name: 'Enregistrer' }).click();
  await feuille.getByText('Il en reste 1.').waitFor({ timeout: 20_000 });
  await feuille.getByRole('button', { name: 'OK' }).click();
  assert.strictEqual((await s.lire('accessoires/verre')).quantite, 1);
  // Onglet Bureau : « + Ajouter » ne parle pas de colis.
  await p.evaluate(() => { location.hash = '#stock/bureau'; });
  await p.locator('#btn-bureau').click();
  const f = p.locator('#f-accessoire');
  await f.locator('[name="nom"]').fill('Souris');
  await f.locator('[name="quantite"]').fill('1');
  assert.strictEqual(await f.locator('[name="parEnvoi"]').isVisible(), false);
  await f.getByRole('button', { name: 'Enregistrer' }).click();
  await fiche.getByText('Catégorie').waitFor({ timeout: 20_000 });
  const souris = (await s.db.collection('accessoires').where('nom', '==', 'Souris').get()).docs[0];
  assert.deepStrictEqual([souris.get('rayon'), souris.get('parEnvoi'), souris.get('retour')], ['bureau', '', false]);
  // Il part finalement chez un client : « Modifier », Catégorie.
  await fiche.getByRole('button', { name: 'Modifier' }).click();
  const colis = feuille.locator('select[aria-label="Dans les colis"]');
  const combien = feuille.locator('input[aria-label="Combien par colis"]');
  assert.strictEqual(await colis.isVisible(), false);
  await feuille.locator('select[aria-label="Catégorie"]').selectOption('tablette');
  assert.deepStrictEqual([await colis.isVisible(), await colis.inputValue(), await combien.isVisible()], [true, '', false]);
  await colis.selectOption('option');
  await combien.fill('2');
  await feuille.getByRole('button', { name: 'Enregistrer' }).click();
  await fiche.getByText('En option, par 2').waitFor({ timeout: 20_000 });
});

test('entrées et sorties : leur propre page, un mois par ligne, et la recherche (29/12)', async () => {
  const le = (mois, jour) => new Date(2026, mois, jour, 12).getTime();
  const mouvements = [{ le: le(8, 1), n: 50, motif: 'Colis reçu' }, ...Array.from({ length: 30 }, (_, i) => ({ le: le(8, 2) + i * 60_000, n: -1, motif: 'Utilisé hors envoi' })),
    { le: le(9, 3), n: -1, motif: 'Casse', note: 'Prise abîmée' }];
  await s.db.doc('accessoires/chargeur').set({ nom: 'Chargeur', rayon: 'tablette', quantite: 19, parEnvoi: 'tous', mouvements, creeLe: s.FieldValue.serverTimestamp() });
  const t = await ouvrirAdmin('admin-mouvements', '#accessoire/chargeur', { largeur: 390, hauteur: 844 });
  const p = t.page;
  await p.locator('#dx-corps .gf .menu-points-bouton').click({ timeout: 20_000 });
  await p.getByRole('menuitem', { name: 'Entrées et sorties' }).click();
  const page = p.locator('#dx-corps');
  await page.getByRole('heading', { name: 'Entrées et sorties : Chargeur' }).waitFor();
  await page.locator('button[data-mois="2026-10"]').click(); // tout est replié
  await page.getByText('Prise abîmée').waitFor();
  const septembre = page.locator('button[data-mois="2026-09"]');
  assert.match((await septembre.innerText()).replace(/\s+/g, ' '), /Septembre 2026 \+50 −30/);
  await septembre.click();
  // 5 lignes, puis 5 de plus à chaque toucher (Tanguy 31/12), jusqu'au « Voir 1 de plus ».
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Voir 5 de plus' }).click();
  await page.getByRole('button', { name: 'Voir 1 de plus' }).click();
  assert.strictEqual(await page.locator('.mv-lignes li').count(), 32);
  await page.locator('.mv-recherche').fill('abimee');
  await page.getByText('1 ligne').waitFor();
  assert.strictEqual(await page.locator('.mv-lignes li').count(), 1);
  await p.locator('#retour-accessoire').click();
  await page.getByRole('button', { name: 'Modifier' }).waitFor();
  assert.strictEqual(await p.locator('#retour-accessoire').innerText(), 'Matériel');
});
