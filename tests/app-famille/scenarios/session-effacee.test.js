// Mémoire du téléphone effacée (03/12, jamais joué) : Safari vide ce que garde un site après 7 jours sans visite,
// un nettoyage d'iPhone ou de Chrome aussi. Trois cas : tout effacé, seulement la connexion effacée, seulement les
// petits réglages effacés (la connexion reste). Jamais d'écran bloqué, jamais « Vos informations » à refaire.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

const effacerConnexion = (t) => t.page.evaluate(async () => {
  const bases = await indexedDB.databases();
  await Promise.all(bases.map((b) => new Promise((ok) => { const r = indexedDB.deleteDatabase(b.name); r.onsuccess = r.onerror = r.onblocked = ok; })));
});
const effacerReglages = (t) => t.page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });

async function retrouverAccueil(t, quoi) {
  await t.page.waitForFunction(() => !document.getElementById('view-home').hidden || !document.getElementById('view-moi').hidden
    || !document.getElementById('view-join').hidden || !document.getElementById('view-invited').hidden, null, { timeout: 20_000 })
    .catch(async () => assert.fail(`${quoi} : ni accueil ni autre écran (${await g.vue(t)})`));
  assert.strictEqual(await g.vue(t), 'view-home', `${quoi} : l'accueil de la famille, sans rien redemander`);
  await g.fermerAccueil(t).catch(() => {});
  // L'appli marche : « Envoyer une photo » s'ouvre.
  await t.page.click('#photo-nudge');
  await t.page.locator('#sheet-post').waitFor({ state: 'visible' });
  await t.page.click('#post-close');
  await t.page.locator('#sheet-post').waitFor({ state: 'hidden' });
}

test('petits réglages du téléphone effacés, connexion gardée : l\'accueil revient tout seul, rien à ressaisir', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await effacerReglages(julie);
  await julie.page.reload();
  await retrouverAccueil(julie, 'réglages effacés');
});

test('connexion effacée (Safari, 7 jours sans visite), le reste gardé : écran de connexion, puis l\'accueil sans « Vos informations »', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await julie.page.goto(`${banc.origine}/manifest.webmanifest`);
  await effacerConnexion(julie);
  await g.ouvrir(julie);
  await g.attendreVue(julie, 'view-login');
  await g.seConnecter(julie, 'julie@exemple.fr');
  await retrouverAccueil(julie, 'connexion effacée');
});

test('tout effacé : écran de connexion, puis l\'accueil sans « Vos informations » (le serveur connaît déjà Julie)', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await julie.page.goto(`${banc.origine}/manifest.webmanifest`);
  await effacerConnexion(julie);
  await effacerReglages(julie);
  await g.ouvrir(julie);
  await g.attendreVue(julie, 'view-login');
  await g.seConnecter(julie, 'julie@exemple.fr');
  await retrouverAccueil(julie, 'tout effacé');
});
