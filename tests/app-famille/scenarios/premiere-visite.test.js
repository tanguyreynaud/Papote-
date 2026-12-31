// L'appli avec son service worker actif (web/sw.js), comme chez un vrai proche. Partout ailleurs les essais le coupent
// (banc.js, serviceWorkers: 'block') : la toute première visite, où il s'installe et prend la main en cours de route,
// et la réouverture sans réseau n'étaient donc jamais jouées (revue du 02/12, après l'essai sur un vrai iPhone).

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

// Le service worker est installé, tient la page, et a fini sa copie de l'appli.
const copiePrete = (t) => t.page.waitForFunction(async () => {
  if (!navigator.serviceWorker.controller) return false;
  const cache = await caches.open('papote-app-1');
  const cles = (await cache.keys()).map((k) => new URL(k.url).pathname);
  return cles.includes('/') && cles.includes('/js/famille.js') && cles.includes('/css/famille.css') && cles.some((c) => c.endsWith('firebase-firestore.js'));
}, null, { timeout: 30_000 }).catch(() => assert.fail(`[${t.nom}] le service worker n'a pas gardé de copie de l'appli`))
  // Il vient de prendre la main (clients.claim) : un instant pour que le navigateur lui confie aussi les ouvertures de page.
  .then(() => t.page.waitForTimeout(1500));

test('une seule visite, puis plus de réseau : l\'appli se rouvre quand même (rien ne manque dans la copie gardée)', { skip: banc.nonCouvert('webkit', 'service worker : le WebKit de Playwright ne laisse pas le banc servir Firebase aux requêtes du service worker (elles partiraient sur internet) ; la copie hors ligne est donc jouée dans Chromium seulement, et contrôlée sans navigateur par tests/copie-hors-ligne.test.js') }, async () => {
  const lea = await banc.telephone('Léa', { serviceWorker: true });
  await g.ouvrir(lea);
  await g.attendreVue(lea, 'view-login');
  await copiePrete(lea);
  await g.reseau(lea, true);
  await lea.page.reload();
  // L'appli elle-même démarre (ses scripts viennent de la copie) : l'écran de connexion arrive sous le message
  // « Pas de connexion ». S'il manque un seul fichier, rien ne démarre et l'écran de chargement reste.
  await lea.page.waitForFunction(() => document.getElementById('loading').hidden && !document.getElementById('view-login').hidden, null, { timeout: 20_000 })
    .catch(async () => assert.fail(`l'appli n'a pas démarré sans réseau (écran : ${await g.vue(lea)})\n${lea.console.slice(-8).join('\n')}`));
  assert.ok(await lea.page.locator('#hors-ligne').isVisible(), '« Pas de connexion internet » est dit');
  // Le réseau revient : l'appli repart toute seule.
  await g.reseau(lea, false);
  await lea.page.locator('#hors-ligne').waitFor({ state: 'hidden', timeout: 20_000 });
  await g.attendreVue(lea, 'view-login');
  banc.tolerer(lea, /Could not reach Cloud Firestore backend|client is offline|ERR_INTERNET_DISCONNECTED|unavailable/i);
});

test('première connexion avec le service worker actif : « Envoyer une photo » marche du premier coup ; appli rouverte sans réseau : l\'accueil est là', { skip: banc.nonCouvert('webkit', 'service worker : le WebKit de Playwright ne laisse pas le banc servir Firebase aux requêtes du service worker (elles partiraient sur internet) ; la copie hors ligne est donc jouée dans Chromium seulement, et contrôlée sans navigateur par tests/copie-hors-ligne.test.js') }, async () => {
  const julie = await banc.telephone('Julie', { serviceWorker: true });
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  assert.strictEqual(await julie.page.evaluate(() => !!navigator.serviceWorker.controller), true, 'le service worker tient la page');
  // Le bouton de l'accueil, la galerie, l'envoi : comme la première fois sur un vrai téléphone.
  await julie.page.click('#photo-nudge');
  await julie.page.locator('#sheet-post').waitFor({ state: 'visible' });
  const galerie = julie.page.waitForEvent('filechooser');
  await julie.page.click('#pick-gallery');
  await (await galerie).setFiles(await g.photo({ texte: 'Avec le service worker', nom: 'sw.jpg' }));
  await g.visible(julie, '#btn-send').waitFor();
  await julie.page.click('#btn-send');
  await g.toast(julie, 'Envoyé');
  await g.attendreBase(async () => (await g.liste(`families/${fid}/posts`)).filter((p) => p.type === 'photo').length === 2, 'la photo est partie');

  // Appli fermée, rouverte sans réseau : l'accueil s'affiche (copie de l'appli + données gardées), avec le bandeau.
  await copiePrete(julie);
  await g.reseau(julie, true);
  await julie.page.reload();
  await julie.page.waitForFunction(() => !document.getElementById('view-home').hidden && document.getElementById('loading').hidden, null, { timeout: 30_000 })
    .catch(async () => assert.fail(`l'accueil ne s'ouvre pas sans réseau (écran : ${await g.vue(julie)})\n${julie.console.slice(-8).join('\n')}`));
  await g.reseau(julie, false);
  await julie.page.locator('#hors-ligne').waitFor({ state: 'hidden', timeout: 20_000 });
  banc.tolerer(julie, /Could not reach Cloud Firestore backend|client is offline|ERR_INTERNET_DISCONNECTED|unavailable|Failed to get document/i);
});

// Relecture du 24/12 : au-delà de 6 s, sw.js rend l'ancienne page gardée, avec les scripts neufs. Juste après une
// publication, agenda.js écrivait la date dans une tuile que l'ancienne page n'a pas : l'appli ne démarrait plus.
test('première ouverture après une publication, réseau lent : ancienne page et scripts neufs, l\'appli s\'ouvre', { skip: banc.nonCouvert('webkit', 'service worker : le WebKit de Playwright ne laisse pas le banc servir Firebase aux requêtes du service worker (elles partiraient sur internet) ; la copie hors ligne est donc jouée dans Chromium seulement, et contrôlée sans navigateur par tests/copie-hors-ligne.test.js') }, async () => {
  const lea = await banc.telephone('Léa', { serviceWorker: true });
  await g.ouvrir(lea);
  await g.attendreVue(lea, 'view-login');
  await copiePrete(lea);
  // La page gardée est celle d'avant les icônes : pas de date dans la tuile « Rappels ».
  await lea.page.evaluate(async () => {
    const cache = await caches.open('papote-app-1');
    const cle = `${location.origin}/`;
    const page = await (await cache.match(cle, { ignoreSearch: true })).text();
    await cache.put(cle, new Response(page.replace(/<text id="il-(mois|jour)"[^>]*><\/text>/g, ''), { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
  });
  // La page met plus de 6 s à venir ; les scripts, eux, arrivent.
  await lea.context.route((u) => u.pathname === '/' || u.pathname === '/index.html', async (route) => {
    await new Promise((ok) => setTimeout(ok, 9000));
    await route.continue().catch(() => {});
  });
  await lea.page.reload();
  assert.strictEqual(await lea.page.evaluate(() => document.getElementById('il-mois')), null, 'c\'est bien l\'ancienne page');
  await lea.page.waitForFunction(() => document.getElementById('loading').hidden && !document.getElementById('view-login').hidden, null, { timeout: 20_000 })
    .catch(async () => assert.fail(`l'appli n'a pas démarré (écran : ${await g.vue(lea)})\n${lea.console.slice(-8).join('\n')}\n${lea.erreurs.join('\n')}`));
});

// Relecture du 30/12 : la page d'avant les premiers pas n'a pas les éléments que les scripts neufs lisent au démarrage.
// Écran vide. Maintenant, l'appli attend la nouvelle page, puis se recharge une fois.
test('première ouverture après une grosse publication, réseau lent : la page d\'avant laisse la place à la nouvelle', { skip: banc.nonCouvert('webkit', 'service worker : le WebKit de Playwright ne laisse pas le banc servir Firebase aux requêtes du service worker (elles partiraient sur internet) ; la copie hors ligne est donc jouée dans Chromium seulement, et contrôlée sans navigateur par tests/copie-hors-ligne.test.js') }, async () => {
  const lea = await banc.telephone('Léa', { serviceWorker: true });
  await g.ouvrir(lea);
  await g.attendreVue(lea, 'view-login');
  await copiePrete(lea);
  await lea.page.evaluate(async () => {
    const cache = await caches.open('papote-app-1');
    const cle = `${location.origin}/`;
    const doc = new DOMParser().parseFromString(await (await cache.match(cle, { ignoreSearch: true })).text(), 'text/html');
    doc.querySelector('meta[name="papote-page"]').remove();
    for (const id of ['premier-retour', 'premier-envoyer', 'premier-tard', 'login-retour']) doc.getElementById(id).remove();
    await cache.put(cle, new Response(`<!doctype html>${doc.documentElement.outerHTML}`, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
  });
  await lea.context.route((u) => u.pathname === '/' || u.pathname === '/index.html', async (route) => {
    await new Promise((ok) => setTimeout(ok, 9000));
    await route.continue().catch(() => {});
  });
  await lea.page.reload();
  assert.strictEqual(await lea.page.evaluate(() => document.getElementById('premier-retour')), null, 'c\'est bien l\'ancienne page');
  await lea.page.waitForFunction(() => document.getElementById('loading').hidden && !document.getElementById('view-login').hidden && !!document.getElementById('premier-retour'), null, { timeout: 45_000 })
    .catch(async () => assert.fail(`l'appli n'a pas démarré (écran : ${await g.vue(lea)})\n${lea.console.slice(-8).join('\n')}\n${lea.erreurs.join('\n')}`));
  banc.tolerer(lea, /ancienne page, nouveaux scripts/);
});
