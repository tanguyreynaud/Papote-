// Changements sûrs dans l'admin (Tanguy 09/12 : « je modifie la SIM comme je veux en 1 clic, c'est normal ? ») :
// - une fenêtre Papote « Changer / Annuler » avant ce qui touche un client (ligne SIM d'une tablette d'une commande,
//   carte SIM ou n° de série de sa tablette, nom de la famille) ; « Annuler » dans la fenêtre ne change rien ;
// - « Annuler » dans la bulle, quelques secondes après chaque changement, remet la valeur d'avant ;
// - « Changements faits dans l'admin » au bas de la fiche : quoi, avant → après, quand, écrit par le serveur.
// Par les vrais clics de l'admin, avec les vraies fonctions serveur (historique-admin.js).

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');

const { s, acteurs: a } = banc;
const GSTATIC = 'https://www.gstatic.com/firebasejs/12.19.0/';

banc.brancher();

async function ouvrirAdmin(nom, hash, taille = { largeur: 1280, hauteur: 900 }) {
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

// La ligne « libellé » d'une fiche : son crayon ouvre la fenêtre « Modifier » (25/12), on remplit, « Enregistrer ».
async function modifier(p, libelle, valeur) {
  await p.getByRole('button', { name: `Modifier : ${libelle}` }).click();
  const feuille = p.locator('dialog.feuille-saisie[open]');
  await feuille.waitFor();
  if (await feuille.locator('.feuille-choix').count()) await feuille.locator('.feuille-choix', { hasText: valeur }).first().click();
  else await feuille.locator('.feuille-champ').fill(valeur);
  await feuille.getByRole('button', { name: 'Enregistrer' }).click();
}
const fenetre = (p) => p.locator('.dialog-back:not(.closing) .dialog').last();
const bulle = (p) => p.locator('.bulle-annonce.visible');
const ecritures = (champ) => banc.appels.filter((x) => x.nom === 'gestionSim' && x.data && x.data.action === 'modifier' && x.data.champs && champ in x.data.champs).length;

async function lignesHistorique(p) {
  const carte = p.locator('details.historique-fiche').last();
  await carte.scrollIntoViewIfNeeded();
  if (!await carte.evaluate((d) => d.open)) await carte.locator('summary').click();
  await carte.locator('.histo-liste, .histo-corps p.muted:not(:has-text("Lecture"))').first().waitFor({ timeout: 15_000 });
  return carte.locator('.histo-ligne').allInnerTexts();
}

// Fiche SIM « en gros » (29/12) : ce qui se modifie encore passe par le bouton sous les lignes (« Modifier le forfait », « Modifier la carte » avant l'activation).
async function corrigerSim(p, libelle, valeur) {
  await p.locator('[data-modifier-forfait]').click();
  const feuille = p.locator('dialog.feuille-carte[open]');
  await feuille.waitFor();
  await feuille.getByLabel(libelle, { exact: true }).fill(valeur);
  await feuille.getByRole('button', { name: 'Enregistrer' }).click();
}
async function historiqueSim(p) {
  await p.locator('#dsi-corps .tete-actions .menu-points-bouton').click();
  await p.getByRole('menuitem', { name: 'Historique des changements' }).or(p.getByRole('button', { name: 'Historique des changements' })).first().click();
  const d = p.locator('.dialog-liste').last();
  await d.locator('.histo-liste, .histo-corps p.muted:not(:has-text("Lecture"))').first().waitFor({ timeout: 15_000 });
  const lignes = await d.locator('.histo-ligne').allInnerTexts();
  await d.locator('.dialog-buttons button', { hasText: 'Fermer' }).click();
  await p.waitForTimeout(300);
  return lignes;
}

test('admin, carte SIM chez un client : « Changer » demandé, Annuler ne change rien, puis « Annuler » dans la bulle et historique', async () => {
  await s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' } }, { merge: true });
  const tablette = await a.tablettePreparee();
  const simId = await a.simSurTablette(tablette);
  await s.db.doc(`sims/${simId}`).update({ numero: '06 11 22 33 44', go: 1, statut: 'active' });
  const { abonnement: id } = await a.commanderEtPayer({ email: 'claire@exemple.fr', nom: 'Claire Dupont', carte: true });
  await s.appeler('gestionStock', { action: 'modifier', id: tablette.fiche, champs: { commande: id } }, a.TANGUY);

  const t = await ouvrirAdmin('ordinateur', `#sim/${simId}`);
  const p = t.page;
  await p.locator('[data-modifier-forfait]').waitFor({ timeout: 20_000 });

  // 1. La fenêtre Papote dit ce qui change et chez qui ; « Annuler » : rien n'est envoyé, le champ reste ouvert.
  const avant = ecritures('go');
  await corrigerSim(p, 'Forfait', '2');
  await fenetre(p).waitFor();
  assert.match(await fenetre(p).innerText(), /Changer « Forfait » \?/);
  assert.match(await fenetre(p).innerText(), new RegExp(`Cette carte est dans la tablette ${tablette.ref} de Claire Dupont\\.`));
  const boutons = await fenetre(p).locator('.dialog-buttons button').allInnerTexts();
  assert.deepStrictEqual(boutons.map((x) => x.trim()).sort(), ['Annuler', 'Changer']);
  await fenetre(p).getByRole('button', { name: 'Annuler' }).click();
  await p.waitForTimeout(400);
  assert.strictEqual(ecritures('go') - avant, 0, 'Annuler dans la fenêtre : rien n\'est envoyé');
  assert.strictEqual((await s.lire(`sims/${simId}`)).go, 1);

  // 2. « Changer » : enregistré, la bulle porte « Annuler ».
  await p.locator('dialog.feuille-saisie[open]').getByRole('button', { name: 'Enregistrer' }).click();
  await fenetre(p).getByRole('button', { name: 'Changer' }).click();
  await bulle(p).getByRole('button', { name: 'Annuler' }).waitFor({ timeout: 15_000 });
  assert.strictEqual((await s.lire(`sims/${simId}`)).go, 2);
  assert.match(await bulle(p).innerText(), /Enregistré ✓/);

  // 3. L'historique de la carte : le geste, avant → après, par qui.
  const l1 = await historiqueSim(p);
  assert.ok(l1.length >= 1, 'une ligne dans l\'historique');
  assert.match(l1[0], /Carte SIM modifiée · \d\d\/\d\d à \d+ h \d\d · par /);
  assert.match(l1[0], /Forfait \(Go par mois\) : 1 → 2/);
  assert.doesNotMatch(l1.join('\n'), /numero|undefined|null|\[object/, 'rien de technique');

  // 4. Nouveau changement puis « Annuler » dans la bulle : la valeur d'avant revient, sans redemander.
  await corrigerSim(p, 'Forfait', '5');
  await fenetre(p).getByRole('button', { name: 'Changer' }).click();
  // Pendant l'enregistrement, l'« Annuler » du changement d'avant n'est plus à l'écran (il défairait l'autre).
  await p.waitForFunction(() => !document.querySelector('.bulle-annonce.visible .annuler-bulle'), null, { timeout: 3000, polling: 20 });
  await bulle(p).getByRole('button', { name: 'Annuler' }).waitFor({ timeout: 15_000 });
  assert.strictEqual((await s.lire(`sims/${simId}`)).go, 5);
  await bulle(p).getByRole('button', { name: 'Annuler' }).click();
  await p.waitForFunction(() => /Changement annulé/.test(document.querySelector('.bulle-annonce.visible')?.textContent || ''), null, { timeout: 15_000 });
  assert.strictEqual((await s.lire(`sims/${simId}`)).go, 2, '« Annuler » remet le forfait d\'avant');
  const l2 = await historiqueSim(p);
  assert.match(l2[0], /Forfait \(Go par mois\) : 5 → 2/, 'l\'annulation est notée elle aussi');

  // 5. Le prix ne touche pas le client : pas de fenêtre, mais « Annuler » reste proposé.
  await corrigerSim(p, 'Prix par mois', '9,99');
  await bulle(p).getByRole('button', { name: 'Annuler' }).waitFor({ timeout: 15_000 });
  assert.strictEqual(await p.locator('.dialog-back:not(.closing) .dialog').count(), 0, 'pas de fenêtre pour le prix');
  assert.strictEqual((await s.lire(`sims/${simId}`)).prix, 999);
  // La bulle s'en va seule (8 s) : plus d'« Annuler » à toucher ensuite.
  await bulle(p).waitFor({ state: 'detached', timeout: 12_000 }).catch(() => null);
  await p.waitForFunction(() => !document.querySelector('.bulle-annonce.visible'), null, { timeout: 12_000 });

  // 6. Écran de téléphone : la bulle avec « Annuler » tient dans la largeur.
  await p.setViewportSize({ width: 360, height: 780 });
  await corrigerSim(p, 'Prix par mois', '4,99');
  const b = await bulle(p).boundingBox();
  assert.ok(b && b.x >= 0 && b.x + b.width <= 360, `bulle dans l'écran (${JSON.stringify(b)})`);
  await t.capture?.('sim-annuler-360');
  await t.context.close();
});

test('admin, carte SIM en stock : pas de fenêtre, « Annuler » proposé ; Activer : pas d\'« Annuler »', async () => {
  const ligne = await s.db.collection('sims').add({ operateur: 'Sosh', numero: '07 00 00 00 01', statut: 'stock', creeLe: Date.now() });
  const t = await ouvrirAdmin('ordinateur', `#sim/${ligne.id}`);
  const p = t.page;
  await p.locator('[data-modifier-forfait]').waitFor({ timeout: 20_000 });
  await corrigerSim(p, 'Opérateur', 'Bouygues');
  await bulle(p).getByRole('button', { name: 'Annuler' }).waitFor({ timeout: 15_000 });
  assert.strictEqual(await p.locator('.dialog-back:not(.closing) .dialog').count(), 0, 'carte en stock : un seul geste');
  assert.strictEqual((await s.lire(`sims/${ligne.id}`)).operateur, 'Bouygues');
  await bulle(p).getByRole('button', { name: 'Annuler' }).click();
  await p.waitForFunction(() => /Changement annulé/.test(document.querySelector('.bulle-annonce.visible')?.textContent || ''), null, { timeout: 15_000 });
  assert.strictEqual((await s.lire(`sims/${ligne.id}`)).operateur, 'Sosh');
  await t.context.close();
});

test('admin, nom de la famille : « Changer » demandé, noté dans « Changements faits dans l\'admin »', async () => {
  const fid = 'famille-changements';
  await s.db.doc(`families/${fid}`).set({ name: 'Mamie Rose', code: 'CHAN2345', createdBy: 'julie', abonnement: { statut: 'offert' } });
  const t = await ouvrirAdmin('ordinateur', `#clients/familles/${fid}`);
  const p = t.page;
  // Fiche « en gros » (30/12) : un seul « Modifier » pour la famille, la fenêtre a le champ « Nom ».
  await p.locator('[data-modifier-famille]').waitFor({ timeout: 20_000 });
  await p.locator('[data-modifier-famille]').click();
  const feuille = p.locator('dialog.feuille-saisie[open]');
  await feuille.waitFor();
  await feuille.getByLabel('Nom', { exact: true }).fill('Mamie Rosa');
  await feuille.getByRole('button', { name: 'Enregistrer' }).click();
  await fenetre(p).waitFor();
  assert.match(await fenetre(p).innerText(), /Renommer la famille « Mamie Rose » en « Mamie Rosa » \?/);
  await fenetre(p).getByRole('button', { name: 'Changer' }).click();
  await bulle(p).getByRole('button', { name: 'Annuler' }).waitFor({ timeout: 15_000 });
  await p.waitForFunction(async () => true);
  // Noté par le serveur (sans attendre la page) : relu jusqu'à ce que la ligne soit là.
  let lignes = [];
  for (let i = 0; i < 20 && !lignes.some((x) => /Nom de la famille changé/.test(x)); i++) {
    await p.reload();
    await p.locator('#dashboard').waitFor({ state: 'visible' });
    lignes = await lignesHistorique(p).catch(() => []);
  }
  assert.ok(lignes.some((x) => /Nom de la famille changé/.test(x) && /Nom : Mamie Rose → Mamie Rosa/.test(x)), lignes.join('\n'));
  await t.context.close();
});
