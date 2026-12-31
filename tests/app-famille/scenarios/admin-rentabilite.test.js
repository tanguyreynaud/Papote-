// Rentabilité « en gros » (30/12, hypothèses refaites avec Tanguy) : trois grands chiffres, les lignes du calcul, et
// « Modifier » qui change les hypothèses (un client reste, publicité, casse et impayés, frais fixes) dans une fenêtre.
// Il faut des fonctions qui connaissent ces réglages (PAPOTE_FONCTIONS=<dossier functions> tant que main ne les a pas).

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const banc = require('../banc');

const { s, acteurs: a } = banc;
const GSTATIC = 'https://www.gstatic.com/firebasejs/12.19.0/';

banc.brancher();

const fonctions = process.env.PAPOTE_FONCTIONS || path.join(__dirname, '..', '.fonctions', 'functions');
const avecReglages = () => /fraisFixes/.test(fs.readFileSync(path.join(fonctions, 'gestion.js'), 'utf8'));

async function ouvrirAdmin(nom, { largeur, hauteur }) {
  await banc.admin.auth().createUser({ uid: a.TANGUY.uid, email: a.TANGUY.email, emailVerified: true, displayName: 'Tanguy' }).catch(() => {});
  const jeton = await banc.admin.auth().createCustomToken(a.TANGUY.uid, { admin: true });
  const t = await banc.telephone(nom, { largeur, hauteur });
  await t.context.route('**/version.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await t.page.goto(`${banc.origine}/admin.html#compta/bilan/rentabilite`);
  await t.page.evaluate(async ({ jeton: j, G }) => {
    const { getApp } = await import(`${G}firebase-app.js`);
    const { getAuth, signInWithCustomToken } = await import(`${G}firebase-auth.js`);
    await signInWithCustomToken(getAuth(getApp('admin')), j);
  }, { jeton, G: GSTATIC });
  await t.page.locator('#dashboard').waitFor({ state: 'visible' });
  return t;
}

test('admin : « Rentabilité » en gros, « Modifier » change les frais fixes et le nombre d\'abonnés à trouver suit', async (ctx) => {
  if (!avecReglages()) { ctx.skip('fonctions sans les hypothèses de rentabilité'); return; }
  const t = await ouvrirAdmin('ordinateur', { largeur: 1280, hauteur: 900 });
  const carte = t.page.locator('#rentabilite');
  const chiffres = carte.locator('.fg-chiffre');
  await chiffres.first().waitFor({ state: 'visible', timeout: 20_000 });
  assert.strictEqual(await chiffres.count(), 3);
  assert.match(await chiffres.nth(1).innerText(), /abonnés pour payer les frais/);
  const avant = Number((await chiffres.nth(1).locator('b').innerText()).trim());
  assert.match(await carte.locator('.fg-lignes').innerText(), /Frais fixes\s*215,00\s€/);

  await carte.locator('[data-modifier-rentabilite]').click();
  const fenetre = t.page.locator('dialog.feuille-saisie[open]');
  await fenetre.waitFor({ state: 'visible' });
  await fenetre.getByLabel('Frais fixes').fill('430');
  await fenetre.getByRole('button', { name: 'Enregistrer' }).click();
  await fenetre.waitFor({ state: 'detached' });
  await t.page.waitForFunction(() => /Frais fixes\s*430,00\s€/.test(document.querySelector('#rentabilite .fg-lignes').innerText), null, { timeout: 20_000 });
  const apres = Number((await chiffres.nth(1).locator('b').innerText()).trim());
  assert.ok(apres >= 2 * avant - 1 && apres <= 2 * avant, `${avant} → ${apres} abonnés`);
  assert.strictEqual((await s.db.doc('gestion/reglages').get()).get('fraisFixes'), 43000);

  // Le détail du départ d'un client est dans le ⋮.
  await carte.locator('.rentabilite-boutons .menu-points-bouton').click();
  await t.page.locator('.menu-points-liste:visible, [role=menu]:visible').getByText('Départ d\'un client, en détail').click();
  const liste = t.page.locator('.dialog-back:not(.closing) .dialog-liste');
  await liste.waitFor({ state: 'visible' });
  assert.match(await liste.innerText(), /Tablette[\s\S]*Envoi[\s\S]*Publicité : 30,00\s€[\s\S]*Mise en service \(en moins\)/);
  assert.deepStrictEqual(t.erreurs || [], []);
});
