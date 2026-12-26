// Papote ouverte sans internet (Tanguy, 26/12, vrai téléphone) : 4G et Wi-Fi coupés, l'appli restait sur son grand logo,
// puis, une fois ouverte, ne disait rien (« La connexion est lente, la suite arrive » en bas des photos). Son VPN était
// allumé : le téléphone se croit alors en ligne et chaque demande reste sans réponse. Les deux cas sont joués ici, avec
// le service worker (la copie de l'appli gardée par le téléphone).

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');
const { s } = banc;

banc.brancher();
const SW = { skip: banc.nonCouvert('webkit', 'service worker : le WebKit de Playwright ne laisse pas le banc servir Firebase aux requêtes du service worker (voir premiere-visite.test.js)') };
const RESEAU = /Could not reach Cloud Firestore|offline|ERR_|unavailable|Failed to fetch|network|injoignable|WebChannel/i;
const IMAGE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="#9fd0ea"/><circle cx="300" cy="95" r="38" fill="#ffd66b"/><path d="M0 260 120 130 230 260 310 180 400 270V400H0z" fill="#5d8a6b"/><path d="M0 320Q200 260 400 330V400H0z" fill="#86b56f"/></svg>')}`;

const image = (t, nom) => (process.env.PAPOTE_IMAGES ? t.page.screenshot({ path: path.join(process.env.PAPOTE_IMAGES, `${nom}.png`) }) : null);
const copiePrete = (t) => t.page.waitForFunction(async () => {
  if (!navigator.serviceWorker.controller) return false;
  const cache = await caches.open('papote-app-1');
  const cles = (await cache.keys()).map((k) => new URL(k.url).pathname);
  return cles.includes('/') && cles.includes('/js/famille.js') && cles.includes('/css/famille.css') && cles.some((c) => c.endsWith('firebase-firestore.js'));
}, null, { timeout: 30_000 }).then(() => t.page.waitForTimeout(1500));

/** Réseau muet : tout part, rien ne revient, et navigator.onLine reste vrai (VPN allumé, 4G et Wi-Fi coupés). */
async function muet(t) {
  let coupe = true;
  const retenues = new Set();
  await t.context.route(/^https?:/, (route) => {
    if (!coupe) return route.fallback();
    retenues.add(route);
    return new Promise(() => {});
  });
  return { async revenir() { coupe = false; for (const r of retenues) await r.abort('connectionreset').catch(() => {}); retenues.clear(); } };
}

/** L'appli balayée puis rouverte : une page neuve. Rend le nombre de secondes avant l'accueil. */
async function rouvrir(t) {
  await t.page.close();
  const debut = Date.now();
  t.page = await t.context.newPage();
  t.page.goto(banc.origine).catch(() => {});
  await t.page.waitForFunction(() => {
    const cache = (id) => document.getElementById(id)?.hidden !== false;
    return document.getElementById('view-home') && !cache('view-home') && cache('loading') && cache('hors-ligne');
  }, null, { timeout: 20_000 }).catch(async () => assert.fail(`l'accueil ne s'ouvre pas (écran : ${await g.vue(t).catch(() => 'rien')})`));
  return (Date.now() - debut) / 1000;
}
const bandeau = (t) => t.page.locator('#hors-ligne-bandeau');

async function famille(email) {
  const t = await banc.telephone('Julie', { serviceWorker: true });
  const { fid } = await g.familleInstallee(t, { email, prenom: 'Julie' });
  return { t, fid };
}

test('4G et Wi-Fi coupés : l\'accueil s\'ouvre tout de suite sur ce que le téléphone a gardé, le bandeau le dit, tout repart seul', SW, async () => {
  const { t } = await famille('julie.coupe@exemple.fr');
  await copiePrete(t);
  await g.reseau(t, true);
  const delai = await rouvrir(t);
  console.log(`# coupé : accueil en ${delai.toFixed(1)} s`);
  assert.ok(delai < 5, `accueil en ${delai} s`);
  await bandeau(t).waitFor({ state: 'visible', timeout: 2000 });
  await t.page.waitForTimeout(600); // fondu d'entrée fini
  await image(t, 'accueil-coupe');
  await g.reseau(t, false);
  await bandeau(t).waitFor({ state: 'hidden', timeout: 15_000 });
  assert.strictEqual(await g.vue(t), 'view-home');
  banc.tolerer(t, RESEAU);
});

test('Le téléphone se croit en ligne mais rien ne répond (VPN) : l\'accueil s\'ouvre, le bandeau le dit, les photos ne parlent plus de lenteur, tout repart seul', SW, async () => {
  const { t, fid } = await famille('julie.vpn@exemple.fr');
  for (let i = 0; i < 45; i++) {
    await s.db.doc(`families/${fid}/posts/p${i}`).set({ type: 'photo', thumb: IMAGE, imageUrl: IMAGE, authorUid: 'paul', authorName: 'Paul', createdAt: s.Timestamp.fromMillis(Date.now() - (i + 1) * 3600e3) });
  }
  await g.ouvrirTuile(t, 'photos');
  await t.page.locator('#photos li[data-post]').nth(9).waitFor();
  await copiePrete(t);
  const reseau = await muet(t);
  const delai = await rouvrir(t);
  console.log(`# réseau muet : accueil en ${delai.toFixed(1)} s`);
  assert.ok(delai < 8, `accueil en ${delai} s`);
  assert.strictEqual(await t.page.evaluate(() => navigator.onLine), true, 'le téléphone se croit en ligne');
  await bandeau(t).waitFor({ state: 'visible', timeout: 8000 });
  await image(t, 'accueil-vpn');

  await g.ouvrirTuile(t, 'photos');
  await t.page.waitForFunction(() => {
    window.scrollTo(0, document.body.scrollHeight);
    return document.querySelector('#photos-more.attend.coupe .suite-mot')?.textContent === 'La suite arrivera toute seule.';
  }, null, { timeout: 15_000, polling: 300 });
  await image(t, 'photos-vpn');
  const avant = await t.page.locator('#photos li[data-post]').count();
  await g.retourAccueil(t);
  await g.ouvrirTuile(t, 'messages');
  await t.page.fill('#message-text', 'Écrit sans internet');
  await t.page.click('#btn-message');
  await t.page.locator('#view-messages', { hasText: 'En attente de réseau' }).waitFor({ timeout: 5000 });
  await t.page.click('#view-messages .back');
  await g.ouvrirTuile(t, 'photos');

  await t.page.evaluate(() => { window.__memePage = true; });
  await reseau.revenir();
  await bandeau(t).waitFor({ state: 'hidden', timeout: 15_000 });
  await g.attendreBase(async () => (await g.liste(`families/${fid}/posts`)).filter((p) => p.text === 'Écrit sans internet').length === 1, 'le message est parti tout seul');
  await t.page.waitForFunction((n) => { window.scrollTo(0, document.body.scrollHeight); return document.querySelectorAll('#photos li[data-post]').length > n; }, avant, { timeout: 30_000, polling: 300 });
  assert.strictEqual(await t.page.evaluate(() => window.__memePage), true, 'la page n\'a pas été rechargée');
  banc.tolerer(t, RESEAU);
});

test('Internet disparaît pendant que l\'appli est ouverte, le téléphone se croyant en ligne : le bandeau arrive, puis repart', SW, async () => {
  const { t } = await famille('julie.pendant@exemple.fr');
  const reseau = await muet(t);
  await bandeau(t).waitFor({ state: 'visible', timeout: 35_000 });
  await reseau.revenir();
  await bandeau(t).waitFor({ state: 'hidden', timeout: 15_000 });
  banc.tolerer(t, RESEAU);
});

test('Réseau lent, nouvelle version publiée : la copie s\'ouvre d\'un bloc (jamais une vieille page avec des scripts neufs), puis se met à jour derrière', SW, async () => {
  const { t } = await famille('julie.version@exemple.fr');
  await copiePrete(t);
  await t.page.evaluate(async () => {
    const cache = await caches.open('papote-app-1');
    for (const [cle, avant, type] of [['/', '<body', 'text/html'], ['/js/suite.js', '', 'text/javascript']]) {
      const texte = await (await cache.match(`${location.origin}${cle}`, { ignoreSearch: true })).text();
      const vieux = avant ? texte.replace(avant, '<body data-vieille="1"') : `window.__vieuxScript = 1;\n${texte}`;
      await cache.put(`${location.origin}${cle}`, new Response(vieux, { headers: { 'Content-Type': `${type}; charset=utf-8` } }));
    }
  });
  await t.context.route((u) => u.origin === banc.origine && !u.search.includes('verif'), async (route) => {
    await new Promise((ok) => setTimeout(ok, 2500));
    await route.fallback().catch(() => {});
  });
  await rouvrir(t);
  assert.deepStrictEqual(await t.page.evaluate(() => [document.body.dataset.vieille, window.__vieuxScript]), ['1', 1], 'page et scripts de la même version');
  assert.strictEqual(await bandeau(t).isVisible(), false, 'lent n\'est pas coupé');
  await t.page.waitForFunction(async () => {
    const cache = await caches.open('papote-app-1');
    const lire = async (cle) => (await cache.match(`${location.origin}${cle}`, { ignoreSearch: true })).text();
    return !(await lire('/')).includes('data-vieille') && !(await lire('/js/suite.js')).includes('__vieuxScript');
  }, null, { timeout: 30_000, polling: 500 });
  banc.tolerer(t, RESEAU);
});
