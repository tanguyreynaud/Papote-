// Modifier une ligne d'une fiche au téléphone (Tanguy 25/12 : « chaque modif est compliquée et trop petite, il faut que
// ça ouvre un truc ») : toucher la ligne ouvre une fenêtre en bas de l'écran, titre = nom de la ligne, grand champ sur
// toute la largeur, « Enregistrer » / « Annuler » en grand ; une catégorie se choisit dans une vraie liste.
// Sur ordinateur, la même fenêtre au centre (« pareil sur ordi, ça serait plus simple »).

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

async function poserAchat() {
  await s.db.doc('depenses/autre-vendeur').set({ libelle: 'Rallonge', fournisseur: 'Électro Dépôt', categorie: 'materiel', montant: 1232,
    date: s.Timestamp.fromMillis(Date.UTC(2026, 11, 20, 10)), creeLe: s.FieldValue.serverTimestamp() });
  await s.db.doc('depenses/achat-cables').set({ libelle: '5 câbles USB Type-C, 1 m, charge rapide', fournisseur: 'Temu', categorie: 'materiel',
    montant: 430, tva: 72, numero: 'PO-069-01756015969910124', date: s.Timestamp.fromMillis(Date.UTC(2026, 10, 23, 10)),
    pieces: [{ nom: 'facture.pdf', url: 'https://example.invalid/f.pdf' }], creeLe: s.FieldValue.serverTimestamp() });
}

const D = process.env.IDEAL_DIR || null;
const capture = async (p, nom) => { if (D) { await p.waitForTimeout(500); require('fs').mkdirSync(D, { recursive: true }); await p.screenshot({ path: `${D}/${nom}.png` }); } };

// Fiche en gros (29/12) : « Modifier » ouvre UNE fenêtre avec ce qui se modifie encore, en bas au téléphone,
// au centre sur ordinateur ; Enregistrer envoie tout ce qui a changé, « Annuler » dans la bulle remet tout.
test('admin au téléphone : « Modifier » ouvre une grande fenêtre en bas, plusieurs lignes d\'un coup', async () => {
  await poserAchat();
  const t = await ouvrirAdmin('admin-modif-tel', '#depense/achat-cables', { largeur: 390, hauteur: 844 });
  const p = t.page;
  const bouton = p.locator('#dd-corps [data-modifier-depense]');
  await bouton.waitFor({ timeout: 20_000 });
  await bouton.scrollIntoViewIfNeeded();
  await bouton.click();
  const feuille = p.locator('dialog.feuille-carte[open]');
  await feuille.waitFor();
  await p.waitForTimeout(400); // fin de l'animation d'ouverture
  assert.match(await feuille.locator('.feuille-titre').innerText(), /Modifier l'achat/);
  const libelle = feuille.getByLabel('Ce qui a été acheté', { exact: true });
  assert.strictEqual(await libelle.evaluate((c) => c.tagName), 'TEXTAREA', 'texte long : plusieurs lignes');
  const b = await libelle.boundingBox();
  assert.ok(b.width >= 300, `champ sur toute la largeur (${b.width})`);
  const fb = await feuille.boundingBox();
  assert.ok(Math.abs(fb.y + fb.height - 844) < 2 && fb.width >= 389, `fenêtre posée en bas (${JSON.stringify(fb)})`);
  assert.strictEqual(await libelle.inputValue(), '5 câbles USB Type-C, 1 m, charge rapide', 'texte entier, pas coupé');
  await capture(p, 'modifier-1-fenetre');
  // Annuler ne change rien.
  await libelle.fill('Autre chose');
  await feuille.getByRole('button', { name: 'Annuler' }).click();
  await feuille.waitFor({ state: 'detached' });
  assert.strictEqual((await s.lire('depenses/achat-cables')).libelle, '5 câbles USB Type-C, 1 m, charge rapide');
  // Trois lignes d'un coup : texte, montant (clavier à chiffres, « € » à côté), catégorie dans une liste.
  await bouton.click();
  await feuille.waitFor();
  await feuille.getByLabel('Ce qui a été acheté', { exact: true }).fill('Câbles USB-C (lot de 5)');
  const montant = feuille.getByLabel('Montant TTC', { exact: true });
  assert.strictEqual(await montant.getAttribute('inputmode'), 'decimal');
  await montant.fill('4,50');
  await feuille.getByLabel('Catégorie', { exact: true }).selectOption('emballage');
  await p.waitForTimeout(300);
  assert.strictEqual((await s.lire('depenses/achat-cables')).categorie, 'materiel', 'choisir dans la liste n\'enregistre pas encore');
  await feuille.getByRole('button', { name: 'Enregistrer' }).click();
  await feuille.waitFor({ state: 'detached', timeout: 20_000 });
  for (let i = 0; i < 30 && (await s.lire('depenses/achat-cables')).categorie !== 'emballage'; i++) await new Promise((r) => setTimeout(r, 300));
  const d = await s.lire('depenses/achat-cables');
  assert.deepStrictEqual([d.libelle, d.montant, d.categorie], ['Câbles USB-C (lot de 5)', 450, 'emballage']);
  await p.locator('.bulle-annonce.visible').getByRole('button', { name: 'Annuler' }).waitFor({ timeout: 15_000 });
  await t.context.close();
});

test('admin sur ordinateur : la même fenêtre, au centre ; Entrée enregistre, Échap annule, vendeurs proposés', async () => {
  await poserAchat();
  const t = await ouvrirAdmin('admin-modif-pc', '#depense/achat-cables', { largeur: 1280, hauteur: 800, ordinateur: true });
  const p = t.page;
  const bouton = p.locator('#dd-corps [data-modifier-depense]');
  await bouton.waitFor({ timeout: 20_000 });
  await bouton.click();
  const feuille = p.locator('dialog.feuille-carte[open]');
  await feuille.waitFor();
  await p.waitForTimeout(300);
  const fb = await feuille.boundingBox();
  assert.ok(Math.abs(fb.x + fb.width / 2 - 640) < 3 && fb.y >= 0, `fenêtre au centre (${JSON.stringify(fb)})`);
  const vendeur = feuille.getByLabel('Vendeur', { exact: true });
  await vendeur.fill('Amazon');
  await p.keyboard.press('Escape');
  await feuille.waitFor({ state: 'detached' });
  assert.strictEqual((await s.lire('depenses/achat-cables')).fournisseur, 'Temu');
  await bouton.click();
  await feuille.waitFor();
  // Vendeurs déjà utilisés proposés sous le champ (sans majuscules ni accents).
  await vendeur.fill('elec');
  assert.deepStrictEqual(await feuille.locator('.proposition').allInnerTexts(), ['Électro Dépôt']);
  await capture(p, 'modifier-2-vendeur');
  await vendeur.fill('Amazon');
  await vendeur.press('Enter');
  await feuille.waitFor({ state: 'detached', timeout: 15_000 });
  for (let i = 0; i < 30 && (await s.lire('depenses/achat-cables')).fournisseur !== 'Amazon'; i++) await new Promise((r) => setTimeout(r, 300));
  assert.strictEqual((await s.lire('depenses/achat-cables')).fournisseur, 'Amazon');
  await t.context.close();
});
