// Page Photos, 4e passe (01/01) : photo partagée depuis la galerie alors qu'une autre était mise de côté ; glisser plus
// vite que la suite n'arrive ; deux envois en route en même temps ; photo illisible, fenêtre déjà refermée.
const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;
banc.brancher();

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const GIF = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAAAAAAALAAAAAABAAEAAAIBRAA7';
const choisir = async (t, fichiers, legende) => {
  await t.page.click('.fab[data-add="photo"]');
  await t.page.locator('#sheet-post').waitFor();
  await t.page.setInputFiles('#in-photo-gallery', fichiers);
  await t.page.locator('#btn-send:not([disabled])').waitFor();
  if (legende) await t.page.fill('#post-text', legende);
};
// Ce que le service worker laisse derrière un « Partager vers Papote » (le vrai chemin est joué par partage.test.js).
const partager = (t, f) => t.page.evaluate(async ({ nom, type, b64 }) => {
  const cache = await caches.open('papote-partage');
  const octets = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  await cache.put('/partage/0', new Response(new Blob([octets], { type }), { headers: { 'Content-Type': type, 'X-Name': nom } }));
  await cache.put('/partage/meta', new Response(JSON.stringify({ count: 1 })));
}, { nom: f.name, type: f.mimeType, b64: f.buffer.toString('base64') });

test('photo mise de côté, puis une autre partagée depuis la galerie : aucune des deux n\'est perdue', { skip: banc.nonCouvert('webkit', '« Partager » vers Papote passe par l\'app Android (cible de partage, puis le service worker) : Safari d\'iPhone n\'a pas de cible de partage web et l\'app Android n\'existe pas sur iPhone') }, async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'photos');
  await choisir(julie, await g.photo({ texte: 'A' }), 'Gardée');
  await julie.page.goBack();
  await g.toast(julie, 'Gardé pour plus tard');
  await pause(500);
  await partager(julie, await g.photo({ texte: 'B' }));
  await julie.page.goto(`${banc.origine}/?partage=1`);
  await julie.page.locator('#sheet-post').waitFor();
  await julie.page.locator('#btn-send:not([disabled])').waitFor();
  await pause(500);
  assert.strictEqual(await julie.page.locator('#previews .preview').count(), 2, 'la photo gardée et la photo partagée');
  assert.strictEqual(await julie.page.inputValue('#post-text'), 'Gardée');

  // Papote en pause : sa fenêtre le dit, et rien ne reste « en préparation » derrière.
  await julie.page.goBack();
  await s.db.doc(`families/${fid}`).update({ 'abonnement.statut': 'suspendu' });
  await pause(1000);
  await partager(julie, await g.photo({ texte: 'C' }));
  await julie.page.goto(`${banc.origine}/?partage=1`);
  assert.match(await g.texteFenetre(julie), /en pause/);
});

test('en grand, glisser plus vite que la suite n\'arrive : la photo reste ouverte, et la suite vient', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  const envoi = (i) => ({ type: 'photo', text: `n° ${i + 1}`, authorUid: 'anne', authorName: 'Anne', createdAt: s.Timestamp.fromMillis(Date.now() - (i + 1) * 3600e3), seenAt: null, hearts: 0, image: null, hasMedia: true, thumb: GIF, imageUrl: GIF });
  for (let i = 0; i < 35; i++) await s.db.doc(`families/${fid}/posts/essai${i}`).set(envoi(i));
  await s.db.doc(`families/${fid}/compteurs/photos`).set({ photos: 35, videos: 0 });
  await g.ouvrirTuile(julie, 'photos');
  await p.locator('#photos .shot').nth(9).waitFor();
  await pause(1500);
  await g.reseau(julie, true);
  for (let i = 0; i < 4; i++) { await p.evaluate(() => window.scrollTo(0, 1e6)); await pause(500); } // ce que le téléphone a déjà
  const chargees = await p.locator('#photos .shot').count();
  assert.ok(chargees < 35, `la suite n'est pas encore là (${chargees})`);
  await p.locator('#photos .shot .shot-frame').nth(chargees - 1).click();
  await p.locator('#viewer').waitFor();
  await pause(600);
  const glisser = async () => {
    await p.mouse.move(300, 300); await p.mouse.down(); await p.mouse.move(200, 300, { steps: 4 }); await p.mouse.move(60, 300, { steps: 4 }); await p.mouse.up();
    await pause(700);
  };
  assert.match(await p.locator('#viewer-rang').innerText(), new RegExp(`^${chargees} / `));
  await glisser();
  assert.strictEqual(await p.locator('#viewer').isVisible(), true, 'la photo est toujours en grand');
  await g.reseau(julie, false);
  await p.waitForFunction(() => !document.getElementById('viewer-apres').hidden, null, { timeout: 20000 });
  await glisser();
  assert.match(await p.locator('#viewer-rang').innerText(), new RegExp(`^${chargees + 1} /`));
  banc.tolerer(julie, /ERR_INTERNET_DISCONNECTED|Failed to fetch|net::|WebChannel|Could not reach|unavailable/);
});

test('deux envois en route : la deuxième fenêtre montre le sien', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  let n = 0;
  let lacher;
  const ouverte = new Promise((r) => { lacher = r; });
  await julie.context.route(/\/v0\/b\/[^/]+\/o\?name=/, async (route) => { n++; await ouverte; await route.fallback(); });
  await g.ouvrirTuile(julie, 'photos');
  await choisir(julie, [await g.photo({ texte: 'A' }), await g.photo({ texte: 'B' })], 'Deux');
  await p.click('#btn-send');
  for (let i = 0; i < 100 && !n; i++) await pause(100);
  await p.click('#post-close');
  await pause(600);
  await choisir(julie, await g.photo({ texte: 'C' }), 'Une');
  await p.evaluate(() => { window.__mots = []; new MutationObserver(() => window.__mots.push(document.getElementById('btn-send').textContent)).observe(document.getElementById('btn-send'), { childList: true }); });
  await p.click('#btn-send');
  await pause(500);
  lacher();
  await g.attendreBase(async () => (await g.liste(`families/${fid}/posts`)).filter((x) => ['Deux', 'Une'].includes(x.text)).length === 2, 'les deux envois');
  const mots = await p.evaluate(() => window.__mots);
  assert.ok(mots.some((m) => /Photo/.test(m)), `avancement affiché : ${mots.join(' | ')}`);
  assert.ok(!mots.some((m) => / sur 2/.test(m)), `avancement de l'autre envoi : ${[...new Set(mots)].join(' | ')}`);
});

test('photo illisible, fenêtre refermée pendant la préparation : c\'est dit', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await g.ouvrirTuile(julie, 'photos');
  await p.click('.fab[data-add="photo"]');
  await p.locator('#sheet-post').waitFor();
  // Téléphone lent : l'image met une seconde à être refusée.
  await p.evaluate(() => {
    const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    Object.defineProperty(HTMLImageElement.prototype, 'src', { ...src, set(v) { if (String(v).startsWith('blob:')) setTimeout(() => src.set.call(this, v), 1500); else src.set.call(this, v); } });
  });
  await p.setInputFiles('#in-photo-gallery', { name: 'IMG_1.heic', mimeType: 'image/heic', buffer: Buffer.from('nul') });
  await p.goBack();
  await g.toast(julie, 'Une photo ne s\'ouvre pas');
  banc.tolerer(julie, /console\.error/);
});
