// « Tout télécharger » mois par mois (ap41, Tanguy 20/12 : « robuste avec 1 000 photos et 150 vidéos, surtout sur
// iPhone ») : un fichier .zip par mois ; un fichier qui ne vient pas est réessayé, puis compté à part (« Réessayer ») ;
// connexion perdue : le mois s'arrête et « Réessayer » repart de là sans rien refaire ; mois téléchargés retenus après
// un rechargement ; gros mois coupé en parties ; iPhone : « Enregistrer » d'un toucher.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const JSZip = require('jszip');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;
banc.brancher();

const HOTE = 'https://media.exemple.test/';
const MINI = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==';

// Trois mois : celui-ci (3 photos et un message, plus la photo de l'installation), le précédent (2 photos et une
// vidéo), celui d'avant (1 photo). Les fichiers sont servis par la page (route) : on choisit lesquels ratent.
async function troisMois(julie, fid) {
  const maintenant = new Date();
  // Ce mois-ci : aujourd'hui juste après minuit, donc avant la photo de l'installation ; une minute d'écart chacun.
  const mois = (n, minute) => new Date(maintenant.getFullYear(), maintenant.getMonth() - n, n ? 14 : maintenant.getDate(), 0, minute);
  const posts = [
    { type: 'photo', n: 'a1', quand: mois(0, 1) }, { type: 'photo', n: 'a2', quand: mois(0, 2) }, { type: 'photo', n: 'a3', quand: mois(0, 3) },
    { type: 'message', text: 'Bisous du mois', quand: mois(0, 4) },
    { type: 'photo', n: 'b1', quand: mois(1, 1) }, { type: 'photo', n: 'b2', quand: mois(1, 2) }, { type: 'video', n: 'b3', quand: mois(1, 3) },
    { type: 'photo', n: 'c1', quand: mois(2, 1) },
  ];
  for (const p of posts) {
    const doc = { type: p.type, authorName: 'Julie', authorUid: 'autre', createdAt: p.quand, seenAt: null, hearts: 0 };
    if (p.type === 'photo') Object.assign(doc, { imageUrl: `${HOTE}${p.n}.jpg`, thumb: MINI, text: '' });
    if (p.type === 'video') Object.assign(doc, { videoUrl: `${HOTE}${p.n}.mp4`, thumb: MINI, mime: 'video/mp4', duration: 3, text: '' });
    if (p.type === 'message') doc.text = p.text;
    await s.db.collection(`families/${fid}/posts`).add(doc);
  }
  const image = (await g.photo({ texte: 'Zip' })).buffer;
  const video = Buffer.alloc(300_000, 7);
  const etat = { rate: new Set(), coupe: false, couperApres: null, vus: [] };
  const servir = (route, nom) => {
    const mp4 = nom.endsWith('.mp4');
    return route.fulfill({ status: 200, headers: { 'content-type': mp4 ? 'video/mp4' : 'image/jpeg', 'access-control-allow-origin': '*' }, body: mp4 ? video : image });
  };
  await julie.page.route((url) => url.href.startsWith(HOTE), async (route) => {
    const nom = route.request().url().slice(HOTE.length);
    etat.vus.push(nom);
    if (nom === etat.couperApres) {
      // Servie, puis plus de réseau : les fichiers demandés en même temps attendent un peu et ratent.
      etat.couperApres = null;
      etat.coupe = true;
      setTimeout(() => julie.context.setOffline(true), 50);
      return servir(route, nom);
    }
    if (etat.couperApres) await new Promise((r) => { setTimeout(r, 300); });
    if (etat.coupe || etat.rate.has(nom)) return route.abort('internetdisconnected');
    return servir(route, nom);
  });
  return etat;
}

const contenu = async (fichier) => Object.keys((await JSZip.loadAsync(fs.readFileSync(fichier.chemin), { checkCRC32: true })).files).sort();

test('Tout télécharger : un fichier par mois, fichier qui ne vient pas, connexion perdue, mois retenus', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie.zip@exemple.fr', prenom: 'Julie' });
  const etat = await troisMois(julie, fid);
  const p = julie.page;
  await g.ouvrirTuile(julie, 'photos');
  await p.click('#btn-photos-zip');
  await p.locator('#zip-mois .zip-ligne').nth(2).waitFor();

  // Le plus récent en haut, chaque mois dit ce qu'il contient ; un bouton « Télécharger » chacun.
  const lignes = await p.locator('#zip-mois .zip-contenu').allInnerTexts();
  assert.deepStrictEqual(lignes, ['4 photos · messages', '2 photos · 1 vidéo', '1 photo']);
  assert.deepStrictEqual(await p.locator('#zip-mois .zip-btn').allInnerTexts(), ['Télécharger', 'Télécharger', 'Télécharger']);
  assert.strictEqual(await p.locator('#zip-tout').innerText(), 'Télécharger tous les mois');

  // Le mois d'avant : sa 2e photo ne vient jamais (3 essais), le reste du mois arrive ; la ligne le dit, « Réessayer ».
  etat.rate.add('b2.jpg');
  const [precedent] = await g.toutTelecharger(julie, { ligne: 1 });
  assert.match(precedent.nom, /^Papote - .+ - \S+ \d{4}\.zip$/);
  assert.deepStrictEqual((await contenu(precedent)).filter((n) => !n.endsWith('/')).map((n) => n.split('/')[0]), ['Photos', 'Vidéos']);
  const ligne1 = p.locator('#zip-mois .zip-ligne').nth(1);
  await ligne1.locator('.zip-btn', { hasText: 'Réessayer' }).waitFor();
  assert.strictEqual(await ligne1.locator('.zip-note').innerText(), "1 fichier n'a pas pu être récupéré.");
  assert.strictEqual(etat.vus.filter((n) => n === 'b2.jpg').length, 3, 'trois essais, pas plus');

  // Ce mois-ci : la connexion tombe (téléphone hors ligne) juste après la 1re photo. Le mois s'arrête, calmement, avec
  // « Réessayer ».
  etat.rate.clear();
  etat.vus.length = 0;
  etat.couperApres = 'a1.jpg';
  const ligne0 = p.locator('#zip-mois .zip-ligne').first();
  await ligne0.locator('.zip-btn').click();
  await ligne0.locator('.zip-btn', { hasText: 'Réessayer' }).waitFor({ timeout: 60_000 });
  assert.strictEqual(await ligne0.locator('.zip-note').innerText(), 'Interrompu : la connexion a été perdue.');
  // Le bouton de la page Photos le dit aussi, fenêtre fermée ; fermée puis rouverte, la fenêtre garde où on en était.
  assert.strictEqual(await p.locator('#btn-photos-zip').innerText(), 'À reprendre');
  await p.click('#zip-close');
  await p.locator('#sheet-zip').waitFor({ state: 'hidden' });
  await p.click('#btn-photos-zip');
  await ligne0.locator('.zip-btn', { hasText: 'Réessayer' }).waitFor();
  // La connexion revient : « Réessayer » repart où il s'était arrêté (la 1re photo n'est pas relue).
  etat.coupe = false;
  await julie.context.setOffline(false);
  etat.vus.length = 0;
  const [ceMois] = await g.toutTelecharger(julie, { ligne: 0 });
  assert.ok(!etat.vus.includes('a1.jpg'), `photo déjà récupérée relue : ${etat.vus.join(', ')}`);
  assert.ok(etat.vus.includes('a2.jpg'));
  const noms = await contenu(ceMois);
  assert.strictEqual(noms.filter((n) => n.endsWith('.jpg')).length, 4, `4 photos : ${noms.join(', ')}`);
  assert.ok(noms.includes('Messages.txt'));
  await ligne0.locator('.zip-btn.zip-fait').waitFor();

  // Rechargée : le mois téléchargé reste marqué, les autres sont à faire ; « Téléchargé » touché : question d'abord.
  await p.reload();
  await g.ouvrirTuile(julie, 'photos');
  await p.click('#btn-photos-zip');
  await p.locator('#zip-mois .zip-ligne').nth(2).waitFor();
  assert.deepStrictEqual(await p.locator('#zip-mois .zip-btn').allInnerTexts(), ['Téléchargé', 'Télécharger', 'Télécharger']);
  assert.strictEqual(await p.locator('#zip-tout').innerText(), 'Télécharger les 2 mois restants');
  await p.locator('#zip-mois .zip-btn.zip-fait').click();
  await g.repondre(julie, 'Annuler');
  assert.strictEqual(await p.locator('#zip-mois .zip-btn').first().innerText(), 'Téléchargé');

  // Les deux restants à la suite (b2 revenue) : deux fichiers, puis tout est marqué.
  const fichiers = await g.toutTelecharger(julie, { bouton: '#zip-tout', parties: 2 });
  assert.strictEqual(fichiers.length, 2);
  await p.waitForFunction(() => [...document.querySelectorAll('#zip-mois .zip-btn')].every((b) => b.classList.contains('zip-fait')));
  await p.locator('#zip-tout').waitFor({ state: 'hidden' });
});

test('Tout télécharger : un gros mois coupé en plusieurs fichiers', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie.zip2@exemple.fr', prenom: 'Julie' });
  await troisMois(julie, fid);
  const p = julie.page;
  // Une limite toute petite (une photo par fichier, environ) à la place des 300 Mo.
  const taille = (await g.photo({ texte: 'Zip' })).buffer.length;
  await p.evaluate((t) => { window.__papoteZipMax = Math.round(t * 1.5); }, taille);
  await g.ouvrirTuile(julie, 'photos');
  const parties = await g.toutTelecharger(julie, { ligne: 1, parties: 3 });
  const noms = parties.map((f) => f.nom).sort();
  assert.ok(noms.every((n, i) => n.endsWith(`(${i + 1}).zip`)), noms.join(', '));
  let total = 0;
  for (const f of parties) total += (await contenu(f)).filter((n) => !n.endsWith('/')).length;
  assert.strictEqual(total, 3, '2 photos et la vidéo, chacune une fois');
  await p.locator('#zip-mois .zip-ligne').nth(1).locator('.zip-btn.zip-fait').waitFor();
});
