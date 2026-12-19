// Plusieurs photos dans un seul envoi (Tanguy, 31/10) : transfert coupé en route avec ou sans réseau,
// double appui sur Envoyer, ordre des photos, et la limite des 1 000 derniers envois de photos.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;

banc.brancher();

const RESEAU = /ERR_INTERNET_DISCONNECTED|ERR_CONNECTION|ERR_FAILED|net::|Storage indisponible|liaison|Failed to fetch|storage\/retry-limit|storage\/unknown|hors ligne|mis en attente/;
const LARGEURS = [1000, 900, 800, 700, 600];
const postsDe = async (fid, type) => (await g.liste(`families/${fid}/posts`)).filter((p) => p.type === type);

/** Cinq photos de largeurs décroissantes : la largeur dit laquelle est laquelle. */
async function cinqPhotos() {
  const photos = [];
  for (const [i, l] of LARGEURS.entries()) photos.push(await g.photo({ largeur: l, hauteur: 500, texte: `Photo ${i + 1}`, nom: `photo-${i + 1}.jpg` }));
  return photos;
}

/** Les fichiers de la famille dans Storage (émulateur). */
async function fichiers(fid) {
  const [h, p] = process.env.FIREBASE_STORAGE_EMULATOR_HOST.split(':');
  const r = await fetch(`http://${h}:${p}/v0/b/papote-famille-eu/o?prefix=${encodeURIComponent(`families/${fid}/media/`)}`, { headers: { Authorization: 'Bearer owner' } });
  assert.strictEqual(r.status, 200, `liste Storage : ${r.status}`);
  return ((await r.json()).items || []).map((f) => f.name);
}

/** Métadonnées personnelles d'un fichier dans Storage (émulateur). */
async function metadonnees(chemin) {
  const [h, p] = process.env.FIREBASE_STORAGE_EMULATOR_HOST.split(':');
  const r = await fetch(`http://${h}:${p}/v0/b/papote-famille-eu/o/${encodeURIComponent(chemin)}`, { headers: { Authorization: 'Bearer owner' } });
  assert.strictEqual(r.status, 200, `fichier Storage : ${r.status}`);
  return (await r.json()).metadata || {};
}

/** Largeur réelle de chaque photo d'un envoi, lue par le navigateur. */
function largeurs(t, post) {
  return t.page.evaluate((urls) => Promise.all(urls.map((u) => new Promise((ok, ko) => {
    const img = new Image();
    img.onload = () => ok(img.naturalWidth);
    img.onerror = () => ko(new Error(`photo illisible : ${u}`));
    img.src = u;
  }))), post.photos.map((p) => p.imageUrl));
}

async function choisirCinq(t) {
  await g.ouvrirTuile(t, 'photos');
  await t.page.click('.fab[data-add="photo"]');
  await t.page.locator('#sheet-post').waitFor({ state: 'visible' });
  await t.page.setInputFiles('#in-photo-gallery', await cinqPhotos());
  await g.visible(t, '#btn-send').waitFor();
  await t.page.locator('#previews img').nth(4).waitFor({ timeout: 20_000 });
  await t.page.waitForFunction(() => !document.getElementById('post-status') || document.getElementById('post-status').hidden, null, { timeout: 20_000 });
}

test('5 photos, transfert coupé à la 3e (réseau toujours là), double appui : un seul envoi de 5 photos, dans l\'ordre', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  let envois = 0;
  let coupe = false;
  await julie.context.route(/\/v0\/b\/[^/]+\/o\?name=/, (route) => {
    if (route.request().method() === 'POST' && ++envois === 3 && !coupe) { coupe = true; return route.abort('connectionreset'); }
    return route.fallback();
  });
  await choisirCinq(julie);
  await julie.page.fill('#post-text', 'Le week-end');
  // Deux appuis coup sur coup sur Envoyer.
  await julie.page.evaluate(() => { const b = document.getElementById('btn-send'); b.click(); b.click(); });
  await julie.page.locator('#sheet-post').waitFor({ state: 'hidden', timeout: 60_000 });
  const posts = await g.attendreBase(async () => { const l = (await postsDe(fid, 'photo')).filter((p) => p.text === 'Le week-end'); return l.length && l; }, 'photos parties');
  assert.ok(coupe, 'le transfert a bien été coupé une fois');
  assert.strictEqual(posts.length, 1, `un seul envoi (${posts.length} trouvés)`);
  assert.strictEqual((posts[0].photos || []).length, 5, 'les 5 photos dans l\'envoi');
  assert.ok(posts[0].photos.every((p) => /^https:\/\/firebasestorage/.test(p.imageUrl) && p.storagePath), 'toutes dans Storage');
  assert.deepStrictEqual(await largeurs(julie, posts[0]), LARGEURS, 'dans l\'ordre choisi');
  // Aucun fichier orphelin : la photo de l'installation + 5.
  assert.strictEqual((await fichiers(fid)).length, 6, 'pas de fichier en trop dans Storage');
  // Chaque fichier porte son auteur : Julie peut l'effacer sans être responsable (storage-eu.rules, règles 2, R4).
  for (const p of posts[0].photos) assert.strictEqual((await metadonnees(p.storagePath)).auteur, posts[0].authorUid, `auteur de ${p.storagePath}`);
  // L'écran : 1 (installation) + 1 envoi de 5, avec son compteur.
  await julie.page.locator('#photos li.shot').nth(1).waitFor();
  await julie.page.locator('#photos .shot-count', { hasText: '5' }).waitFor();
  banc.tolerer(julie, RESEAU);
});

test('5 photos, réseau coupé net à la 3e : rien n\'est perdu ni envoyé deux fois, l\'envoi part entier au retour du réseau', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  let envois = 0;
  await julie.context.route(/\/v0\/b\/[^/]+\/o\?name=/, async (route) => {
    if (route.request().method() === 'POST' && ++envois === 3) { await julie.context.setOffline(true); return route.abort('internetdisconnected'); }
    return route.fallback();
  });
  await choisirCinq(julie);
  await julie.page.fill('#post-text', 'Sans réseau');
  await julie.page.click('#btn-send');
  await julie.page.locator('#sheet-post').waitFor({ state: 'hidden', timeout: 60_000 });
  await julie.page.locator('#view-photos .outbox', { hasText: '1 envoi en attente de réseau' }).waitFor();
  assert.strictEqual((await postsDe(fid, 'photo')).filter((p) => p.text === 'Sans réseau').length, 0, 'rien de parti à moitié');
  // Le réseau revient : l'envoi part tout seul, entier.
  await julie.context.setOffline(false);
  await julie.page.locator('#view-photos .outbox').waitFor({ state: 'hidden', timeout: 60_000 });
  const posts = await g.attendreBase(async () => { const l = (await postsDe(fid, 'photo')).filter((p) => p.text === 'Sans réseau'); return l.length && l; }, 'envoi parti');
  assert.strictEqual(posts.length, 1, `un seul envoi (${posts.length} trouvés)`);
  assert.strictEqual((posts[0].photos || []).length, 5, 'les 5 photos dans l\'envoi');
  assert.deepStrictEqual(await largeurs(julie, posts[0]), LARGEURS, 'dans l\'ordre choisi');
  // Les 2 photos déjà transférées avant la coupure sont réutilisées : pas de fichier orphelin.
  assert.strictEqual((await fichiers(fid)).length, 6, 'pas de fichier en trop dans Storage');
  banc.tolerer(julie, RESEAU);
});

test('5 photos, Storage sans réponse plus de 10 s (4G faible, téléphone en ligne) : jamais coupées en 5 envois, elles partent ensemble au retour', async () => {
  // Tanguy, 17/12 : un envoi de 5 photos était arrivé en 5 envois (5 cartes, 10 lignes dans la cloche, 5 arrivées
  // chez Mamie) : le plan B passait par la base, une photo à la fois.
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  let envois = 0;
  let bloque = false;
  const coupe = (route) => {
    if (route.request().method() === 'POST' && ++envois === 3) bloque = true;
    return bloque ? route.abort('connectionreset') : route.fallback();
  };
  await julie.context.route(/\/v0\/b\/[^/]+\/o/, coupe);
  await choisirCinq(julie);
  await julie.page.fill('#post-text', 'Réseau faible');
  // Nouveaux essais de Storage : 2 minutes en vrai (19/12), 10 s ici.
  await julie.page.evaluate(() => { window.__papoteEssaisStorageMs = 10_000; });
  const avant = (await postsDe(fid, 'photo')).length;
  await julie.page.click('#btn-send');
  await julie.page.locator('#sheet-post').waitFor({ state: 'hidden', timeout: 60_000 });
  await g.toast(julie, 'Connexion instable. Vos 5 photos seront envoyées automatiquement');
  assert.strictEqual((await postsDe(fid, 'photo')).length, avant, 'rien de parti à moitié');
  // Storage répond de nouveau : l'envoi repart en un seul bloc, avec les 2 photos déjà transférées.
  await julie.context.unroute(/\/v0\/b\/[^/]+\/o/, coupe);
  await julie.page.evaluate(() => window.dispatchEvent(new Event('online')));
  const posts = await g.attendreBase(async () => { const l = (await postsDe(fid, 'photo')).filter((p) => p.text === 'Réseau faible'); return l.length && l; }, 'envoi parti', 90_000);
  await julie.page.waitForTimeout(2000);
  assert.strictEqual((await postsDe(fid, 'photo')).length, avant + 1, 'un seul envoi de plus');
  assert.strictEqual(posts.length, 1, `un seul envoi (${posts.length} trouvés)`);
  assert.strictEqual((posts[0].photos || []).length, 5, 'les 5 photos dans l\'envoi');
  assert.ok(posts[0].photos.every((p) => /^https:\/\/firebasestorage/.test(p.imageUrl) && p.storagePath), 'toutes dans Storage');
  assert.deepStrictEqual(await largeurs(julie, posts[0]), LARGEURS, 'dans l\'ordre choisi');
  assert.strictEqual((await fichiers(fid)).length, 6, 'pas de fichier en trop dans Storage');
  banc.tolerer(julie, RESEAU);
});

test('Un envoi raté plus tôt (erreur inconnue de Storage) ne fait plus partir les envois suivants photo par photo', async () => {
  // Tanguy, 18/12 : deux envois de plusieurs photos du frère de Tanguy étaient arrivés photo par photo. Une seule
  // erreur de Storage qui n'était ni une coupure ni un refus (storage/unknown) l'abandonnait pour toute la session.
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  let rate = false;
  const erreur = (route) => {
    if (!rate && route.request().method() === 'POST') { rate = true; return route.fulfill({ status: 400, contentType: 'application/json', body: '{"error":{"code":400,"message":"Bad Request"}}' }); }
    return route.fallback();
  };
  await julie.context.route(/\/v0\/b\/[^/]+\/o/, erreur);
  const avant = (await postsDe(fid, 'photo')).length;
  // Une photo seule : Storage répond par une erreur inconnue, elle part quand même (par la base).
  await g.ouvrirTuile(julie, 'photos');
  await julie.page.click('.fab[data-add="photo"]');
  await julie.page.locator('#sheet-post').waitFor({ state: 'visible' });
  await julie.page.setInputFiles('#in-photo-gallery', [await g.photo({ largeur: 640, hauteur: 480, texte: 'Seule', nom: 'seule.jpg' })]);
  await julie.page.locator('#previews img').first().waitFor({ timeout: 20_000 });
  await julie.page.waitForFunction(() => !document.getElementById('post-status') || document.getElementById('post-status').hidden, null, { timeout: 20_000 });
  await julie.page.fill('#post-text', 'Photo seule');
  await julie.page.click('#btn-send');
  await julie.page.locator('#sheet-post').waitFor({ state: 'hidden', timeout: 60_000 });
  await g.attendreBase(async () => (await postsDe(fid, 'photo')).some((p) => p.text === 'Photo seule'), 'photo seule partie', 60_000);
  assert.ok(rate, 'Storage a bien répondu par une erreur');
  await julie.context.unroute(/\/v0\/b\/[^/]+\/o/, erreur);
  // Puis 5 photos : un seul envoi, par Storage.
  await choisirCinq(julie);
  await julie.page.fill('#post-text', 'Cinq ensemble');
  await julie.page.click('#btn-send');
  await julie.page.locator('#sheet-post').waitFor({ state: 'hidden', timeout: 60_000 });
  const posts = await g.attendreBase(async () => { const l = (await postsDe(fid, 'photo')).filter((p) => p.text === 'Cinq ensemble'); return l.length && l; }, 'envoi parti', 60_000);
  await julie.page.waitForTimeout(2000);
  assert.strictEqual((await postsDe(fid, 'photo')).length, avant + 2, 'la photo seule, puis un seul envoi de 5');
  assert.strictEqual((posts[0].photos || []).length, 5, 'les 5 photos dans l\'envoi');
  assert.ok(posts[0].photos.every((p) => /^https:\/\/firebasestorage/.test(p.imageUrl) && p.storagePath), 'toutes dans Storage');
  banc.tolerer(julie, new RegExp(`${RESEAU.source}|status of 400`));
});

test('5 photos, Storage refuse une fois (iPhone : appli quittée pendant l\'envoi, connexion périmée) : l\'envoi attend et part en un seul bloc', async () => {
  // Tanguy, 18/12 : envois de son frère (iPhone) arrivés photo par photo. Un refus passager de Storage coupait l'envoi
  // en une photo par envoi tout de suite ; il attend maintenant et repart entier (coupé seulement après 3 refus).
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  let envois = 0;
  const refuse = (route) => {
    if (route.request().method() === 'POST' && ++envois === 3) return route.fulfill({ status: 401, contentType: 'application/json', body: '{"error":{"code":401,"message":"Unauthenticated"}}' });
    return route.fallback();
  };
  await julie.context.route(/\/v0\/b\/[^/]+\/o/, refuse);
  await choisirCinq(julie);
  await julie.page.fill('#post-text', 'Refus passager');
  const avant = (await postsDe(fid, 'photo')).length;
  await julie.page.click('#btn-send');
  await julie.page.locator('#sheet-post').waitFor({ state: 'hidden', timeout: 60_000 });
  // Un refus n'est pas le réseau : rien sur la connexion (19/12).
  await g.toast(julie, 'Vos 5 photos partiront automatiquement dans un instant.');
  await julie.page.waitForTimeout(1500);
  assert.strictEqual((await postsDe(fid, 'photo')).length, avant, 'rien de parti en morceaux');
  await julie.page.evaluate(() => window.dispatchEvent(new Event('online')));
  const posts = await g.attendreBase(async () => { const l = (await postsDe(fid, 'photo')).filter((p) => p.text === 'Refus passager'); return l.length && l; }, 'envoi parti', 90_000);
  await julie.page.waitForTimeout(2000);
  assert.strictEqual((await postsDe(fid, 'photo')).length, avant + 1, 'un seul envoi de plus');
  assert.strictEqual((posts[0].photos || []).length, 5, 'les 5 photos dans l\'envoi');
  assert.deepStrictEqual(await largeurs(julie, posts[0]), LARGEURS, 'dans l\'ordre choisi');
  await julie.context.unroute(/\/v0\/b\/[^/]+\/o/, refuse);
  banc.tolerer(julie, new RegExp(`${RESEAU.source}|status of 401|unauthenticated`));
});

test('Limite : au-delà de 1 000 envois de photos, les plus anciens (plus de 7 jours) sont effacés après un envoi', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  // 1 001 vieux envois (il y a 30 jours), par lots.
  const posts = s.db.collection(`families/${fid}/posts`);
  let lot = s.db.batch();
  let n = 0;
  for (let i = 0; i < 1001; i++) {
    lot.set(posts.doc(), {
      type: 'photo', text: `Vieille ${i}`, image: null, thumb: null, imageUrl: null, authorUid: 'x', authorName: 'Léo',
      createdAt: s.Timestamp.fromMillis(Date.now() - 30 * 86_400_000 + i * 1000), seenAt: null, hearts: 0,
    });
    if (++n === 400) { await lot.commit(); lot = s.db.batch(); n = 0; }
  }
  await lot.commit();
  await g.ouvrirTuile(julie, 'photos');
  await julie.page.click('.fab[data-add="photo"]');
  await julie.page.locator('#sheet-post').waitFor({ state: 'visible' });
  await julie.page.setInputFiles('#in-photo-gallery', [await g.photo({ texte: 'Neuve', nom: 'neuve.jpg' })]);
  await g.visible(julie, '#btn-send').waitFor();
  await julie.page.click('#btn-send');
  await julie.page.locator('#sheet-post').waitFor({ state: 'hidden', timeout: 30_000 });
  // 1 (installation) + 1 001 + 1 = 1 003, moins les plus vieux au-delà de 1 000.
  await g.attendreBase(async () => (await postsDe(fid, 'photo')).length === 1000, 'retour à 1 000 envois de photos');
  const restants = await postsDe(fid, 'photo');
  assert.ok(!restants.some((p) => p.text === 'Vieille 0' || p.text === 'Vieille 1' || p.text === 'Vieille 2'), 'les 3 plus vieux effacés');
  assert.ok(restants.some((p) => p.text === 'Vieille 1000'), 'les récents gardés');
});
