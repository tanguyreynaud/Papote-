// Réglages > Automatique (Tanguy, 29/12) : une ligne par tâche, un interrupteur. Rien ne change au toucher : une fenêtre
// d'abord, « Annuler » ne touche à rien ; coupée = rappelée dans « À faire » si c'est de l'argent ; rallumée = effacée.
// Fonctions : gestionTache (PAPOTE_FONCTIONS=<dossier functions> tant que main ne l'a pas).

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

for (const [nom, taille] of [['ordinateur', { largeur: 1280, hauteur: 900 }], ['telephone', { largeur: 390, hauteur: 844 }]]) {
  test(`admin, ${nom} : couper puis rallumer une tâche, toujours par une fenêtre`, async () => {
    const t = await ouvrirAdmin(nom, '#outils/automatique', taille);
    const p = t.page;
    const inter = (id) => p.locator(`[data-tache="${id}"] [role="switch"]`);
    const fenetre = p.locator('.dialog-back:not(.closing) .dialog');
    const appels = (action) => banc.appels.filter((x) => x.nom === 'gestionTache' && x.data && x.data.action === action).length;
    const coupees = async () => Object.keys(((await s.lire('gestion/taches')) || {}).coupees || {});
    const ferme = () => p.locator('.dialog-back').waitFor({ state: 'detached', timeout: 15_000 });
    const avant = { couper: appels('couper'), rallumer: appels('rallumer') };

    await p.getByRole('button', { name: /^Argent/ }).click();
    await inter('factures').waitFor();
    // 5 lignes, puis « Voir plus » (Tanguy, 31/12).
    assert.strictEqual(await p.locator('.ta-liste li').count(), 5);
    await p.getByRole('button', { name: 'Voir plus (2)' }).click();
    assert.strictEqual(await p.locator('.ta-liste li').count(), 7);
    assert.strictEqual(await p.locator('.ta-plus').count(), 0);
    assert.strictEqual(await inter('factures').getAttribute('aria-checked'), 'true');
    // Le style est bien appliqué (29/12 : une accolade perdue dans une fusion l'avait effacé sur ordinateur).
    const boite = await inter('factures').boundingBox();
    assert.deepStrictEqual([boite.width, boite.height], [56, 48]);

    await inter('factures').click();
    await fenetre.getByRole('button', { name: 'Annuler' }).click();
    await ferme();
    assert.strictEqual(appels('couper'), avant.couper, 'rien après « Annuler »');

    await inter('factures').click();
    assert.match(await fenetre.innerText(), /Un client remboursé n'aura pas son avoir/);
    await fenetre.getByRole('button', { name: 'Couper' }).click();
    await fenetre.getByText('Tâche coupée').waitFor({ timeout: 15_000 });
    await ferme();
    assert.strictEqual(await inter('factures').getAttribute('aria-checked'), 'false');
    assert.deepStrictEqual(await coupees(), ['factures']);

    await p.evaluate(() => { location.hash = '#accueil'; });
    // Au téléphone, la liste complète est remplie mais cachée : la ligne se voit dans Services (« Papote a un souci »).
    const rappel = p.locator('#a-faire li', { hasText: 'Tâche coupée' }).filter({ hasText: 'Faire les factures et avoirs' });
    await rappel.waitFor({ state: 'attached' });
    await p.evaluate(() => { location.hash = '#outils/automatique'; });

    await inter('factures').click();
    await fenetre.getByRole('button', { name: 'Rallumer' }).click();
    await fenetre.getByText('Tâche rallumée').waitFor({ timeout: 15_000 });
    await ferme();
    assert.strictEqual(await inter('factures').getAttribute('aria-checked'), 'true');
    assert.deepStrictEqual(await coupees(), []);
    assert.strictEqual(await rappel.count(), 0);

    // Le matériel : ce qui partira est demandé au serveur avant la fenêtre.
    await inter('materiel').click();
    await fenetre.getByRole('button', { name: 'Couper' }).click();
    await fenetre.getByText('Tâche coupée').waitFor({ timeout: 15_000 });
    await ferme();
    await inter('materiel').click();
    await fenetre.getByText('Aucun prélèvement en attente.').waitFor({ timeout: 15_000 });
    await fenetre.getByRole('button', { name: 'Rallumer' }).click();
    await ferme();
    assert.deepStrictEqual(await coupees(), []);
    assert.strictEqual(appels('rallumer'), avant.rallumer + 2);

    // « Lancer » : la fenêtre dit que c'est fait, la ligne a son résultat.
    await p.locator('[data-tache="depenses"] .ta-nom').click();
    await fenetre.getByRole('button', { name: 'Lancer' }).click();
    await fenetre.getByText('C\'est fait').waitFor({ timeout: 30_000 });
    await ferme();
    assert.ok((await s.lire('gestion/taches')).resultats.depenses.le);

    // La sécurité n'a pas d'interrupteur.
    await p.getByRole('button', { name: /^Sécurité/ }).click();
    if (await p.locator('.ta-plus').count()) await p.locator('.ta-plus').click();
    assert.strictEqual(await p.locator('.ta-liste li').count(), 6);
    assert.strictEqual(await p.locator('.ta-liste [role="switch"]').count(), 0);
    await t.context.close();
  });
}
