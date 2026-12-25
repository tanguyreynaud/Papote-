// Modifier une ligne d'une fiche au téléphone (Tanguy 25/12 : « chaque modif est compliquée et trop petite, il faut que
// ça ouvre un truc ») : toucher la ligne ouvre une fenêtre en bas de l'écran, titre = nom de la ligne, grand champ sur
// toute la largeur, « Enregistrer » / « Annuler » en grand ; une catégorie se choisit dans une vraie liste.
// Sur ordinateur, le champ reste dans la ligne.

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
  await s.db.doc('depenses/achat-cables').set({ libelle: '5 câbles USB Type-C, 1 m, charge rapide', fournisseur: 'Temu', categorie: 'materiel',
    montant: 430, tva: 72, numero: 'PO-069-01756015969910124', date: s.Timestamp.fromMillis(Date.UTC(2026, 10, 23, 10)),
    pieces: [{ nom: 'facture.pdf', url: 'https://example.invalid/f.pdf' }], creeLe: s.FieldValue.serverTimestamp() });
}

const D = process.env.IDEAL_DIR || null;
const capture = async (p, nom) => { if (D) { await p.waitForTimeout(500); require('fs').mkdirSync(D, { recursive: true }); await p.screenshot({ path: `${D}/${nom}.png` }); } };

test('admin au téléphone : une ligne se modifie dans une grande fenêtre en bas', async () => {
  await poserAchat();
  const t = await ouvrirAdmin('admin-modif-tel', '#depense/achat-cables', { largeur: 390, hauteur: 844 });
  const p = t.page;
  const ligne = p.locator('dd.modifiable', { hasText: '5 câbles USB' });
  await ligne.waitFor({ timeout: 20_000 });
  await ligne.scrollIntoViewIfNeeded();
  await ligne.click();
  const feuille = p.locator('dialog.feuille-saisie[open]');
  await feuille.waitFor();
  await p.waitForTimeout(400); // fin de l'animation d'ouverture
  assert.match(await feuille.locator('.feuille-titre').innerText(), /Ce qui a été acheté/);
  const champ = feuille.locator('.feuille-champ');
  assert.strictEqual(await champ.evaluate((c) => c.tagName), 'TEXTAREA', 'texte long : plusieurs lignes');
  const b = await champ.boundingBox();
  assert.ok(b.width >= 320, `champ sur toute la largeur (${b.width})`);
  const fb = await feuille.boundingBox();
  assert.ok(Math.abs(fb.y + fb.height - 844) < 2 && fb.width >= 389, `fenêtre posée en bas (${JSON.stringify(fb)})`);
  assert.strictEqual(await champ.inputValue(), '5 câbles USB Type-C, 1 m, charge rapide', 'texte entier, pas coupé');
  await capture(p, 'modifier-1-texte');
  // Annuler ne change rien.
  await feuille.getByRole('button', { name: 'Annuler' }).click();
  await feuille.waitFor({ state: 'detached' });
  await ligne.click();
  await champ.fill('Câbles USB-C (lot de 5)');
  await feuille.getByRole('button', { name: 'Enregistrer' }).click();
  await feuille.waitFor({ state: 'detached', timeout: 15_000 });
  for (let i = 0; i < 30 && (await s.lire('depenses/achat-cables')).libelle !== 'Câbles USB-C (lot de 5)'; i++) await new Promise((r) => setTimeout(r, 300));
  assert.strictEqual((await s.lire('depenses/achat-cables')).libelle, 'Câbles USB-C (lot de 5)');
  await p.locator('.bulle-annonce.visible').getByRole('button', { name: 'Annuler' }).waitFor({ timeout: 15_000 });

  // Montant : clavier à chiffres, « € » à côté, une seule ligne.
  await p.waitForFunction(() => !document.querySelector('.bulle-annonce.visible'), null, { timeout: 12_000 });
  const montant = p.locator('dd.modifiable', { hasText: '4,30' });
  await montant.click();
  await feuille.waitFor();
  assert.strictEqual(await champ.getAttribute('inputmode'), 'decimal');
  assert.strictEqual(await champ.evaluate((c) => c.tagName), 'INPUT');
  await capture(p, 'modifier-2-montant');
  await champ.fill('4,50');
  await champ.press('Enter');
  await feuille.waitFor({ state: 'detached', timeout: 15_000 });
  for (let i = 0; i < 30 && (await s.lire('depenses/achat-cables')).montant !== 450; i++) await new Promise((r) => setTimeout(r, 300));
  assert.strictEqual((await s.lire('depenses/achat-cables')).montant, 450);

  // Catégorie : une vraie liste, enregistrée au toucher.
  await p.locator('dd.modifiable', { hasText: /Accessoires \(support/ }).first().click();
  const liste = p.locator('.dialog-choix');
  await liste.waitFor();
  await capture(p, 'modifier-3-categorie');
  assert.ok(await liste.locator('.choix-ligne').count() > 3);
  await liste.locator('.choix-ligne', { hasText: /Emballage/ }).click();
  for (let i = 0; i < 30 && (await s.lire('depenses/achat-cables')).categorie !== 'emballage'; i++) await new Promise((r) => setTimeout(r, 300));
  assert.strictEqual((await s.lire('depenses/achat-cables')).categorie, 'emballage');
  await t.context.close();
});

test('admin sur ordinateur : le champ reste dans la ligne', async () => {
  await poserAchat();
  const t = await ouvrirAdmin('admin-modif-pc', '#depense/achat-cables', { largeur: 1280, hauteur: 900 });
  const p = t.page;
  await p.getByRole('button', { name: 'Modifier : Vendeur' }).click();
  await p.locator('.saisie-champ input').waitFor();
  assert.strictEqual(await p.locator('dialog.feuille-saisie').count(), 0);
  await t.context.close();
});
