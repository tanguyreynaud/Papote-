// Premier proche : connexion par e-mail, « Vos informations », puis sa famille avec la tablette.
// Commande du site : famille préparée dès le paiement, la tablette y entre seule, le proche donne le nom.
// L'installation pas à pas avec le code de la tablette n'existe plus dans l'appli (Tanguy 12/11, A29) : seul Papote
// relie une tablette ; les scénarios de mise-en-route.test.js vérifient qu'il n'en reste aucune trace.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

test('Connexion, vos informations et famille préparée à la commande : le nom, la tablette entrée seule, la première photo', async () => {
  const julie = await banc.telephone('Julie');
  await g.inscrire(julie, 'julie@exemple.fr', 'Julie');
  const tab = await g.tabletteAllumee({ commande: { email: 'julie@exemple.fr' } });
  const fid = await g.installer(julie, tab, { nom: 'Mamie Emma' });
  const famille = await g.lire(`families/${fid}`);
  assert.strictEqual(famille.name, 'Mamie Emma');
  assert.ok(!famille.nomAChoisir, 'nom donné');
  assert.strictEqual(famille.installation.etape, 'fini');
  assert.strictEqual(famille.installation.preparee, true);
  assert.strictEqual(famille.createdBy, (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id, 'celle qui a payé est responsable');
  const tablettes = (await g.liste(`families/${fid}/members`)).filter((m) => m.role === 'tablette');
  assert.strictEqual(tablettes.length, 2, 'la tablette est entrée (ses deux comptes)');
  assert.strictEqual(famille.abonnement.statut, 'actif', 'commande reliée');
  const posts = await g.liste(`families/${fid}/posts`);
  assert.strictEqual(posts.length, 1);
  assert.strictEqual(posts[0].type, 'photo');
  assert.strictEqual(posts[0].text, 'Bonjour Mamie');
  assert.ok(posts[0].storagePath, 'photo rangée dans Storage');
});

test('Entrer dans la famille : la demande arrive deux fois au serveur (réseau qui coupe), l\'appli s\'ouvre quand même', async () => {
  const julie = await banc.telephone('Julie');
  await g.inscrire(julie, 'julie@exemple.fr', 'Julie');
  const tab = await g.tabletteAllumee({ commande: { email: 'julie@exemple.fr' } });
  const { fid } = await g.lire(`pairings/${tab.code}`);
  await g.ouvrir(julie, `?code=${(await g.lire(`families/${fid}`)).code}`);
  await g.attendreVue(julie, 'view-invited', 30_000);
  // La 1re réponse se perd : le téléphone renvoie la même demande et ne voit que la réponse à la 2e.
  let doublees = 0;
  await julie.page.route('**/documents:commit*', async (r) => {
    if (r.request().method() === 'POST' && !doublees && /\/members\//.test(r.request().postData() || '')) {
      doublees += 1;
      assert.strictEqual((await r.fetch()).status(), 200, 'la 1re demande est passée');
    }
    return r.continue();
  });
  await julie.page.locator('#invitations form button[type=submit]', { hasText: 'Entrer dans ma famille' }).click();
  await g.attendreVue(julie, 'view-home', 30_000);
  assert.strictEqual(doublees, 1);
  assert.strictEqual((await g.liste(`families/${fid}/members`)).filter((m) => m.email === 'julie@exemple.fr').length, 1);
});

test('Entrer dans la famille : invitation annulée entre-temps, l\'appli le dit et n\'entre pas', async () => {
  const julie = await banc.telephone('Julie');
  await g.inscrire(julie, 'julie@exemple.fr', 'Julie');
  const tab = await g.tabletteAllumee({ commande: { email: 'julie@exemple.fr' } });
  const { fid } = await g.lire(`pairings/${tab.code}`);
  await g.ouvrir(julie, `?code=${(await g.lire(`families/${fid}`)).code}`);
  await g.attendreVue(julie, 'view-invited', 30_000);
  await banc.s.db.doc(`families/${fid}/invitations/julie@exemple.fr`).delete();
  await julie.page.locator('#invitations form button[type=submit]', { hasText: 'Entrer dans ma famille' }).click();
  await julie.page.locator('#invitations .error', { hasText: 'Impossible de rejoindre' }).waitFor({ timeout: 20_000 });
  assert.strictEqual(await g.vue(julie), 'view-invited');
  banc.tolerer(julie, /for 'create'|permission-denied/);
});
