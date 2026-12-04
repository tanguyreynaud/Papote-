// Le réseau qui flanche pendant un envoi (passe réseau du 04/12) : une 4G faible où le transfert d'une photo dure
// plus de 15 s, l'appli fermée (ou le téléphone verrouillé) en plein transfert, et l'appli fermée pendant que la base
// ne répond pas à un envoi en attente. Rien de perdu, rien en double, et la fenêtre dit ce qui se passe.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

const RESEAU = /ERR_INTERNET_DISCONNECTED|ERR_CONNECTION|ERR_NAME_NOT_RESOLVED|ERR_FAILED|net::|Could not reach Cloud Firestore|WebChannelConnection|Storage indisponible|Failed to fetch|Load failed|network|storage\/retry-limit|storage\/unknown|storage\/canceled|client is offline|Envoi mis en attente|Envois en attente/i;
const BASE = /\/google\.firestore\.v1\.Firestore\//;

const postsDe = async (fid, texte) => (await g.liste(`families/${fid}/posts`)).filter((p) => p.text === texte);

/** Une photo pleine de détails (lourde une fois réduite, comme une vraie photo), fabriquée dans la page. */
async function photoLourde(t, nom) {
  const base64 = await t.page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 2400; c.height = 1800;
    const x = c.getContext('2d');
    for (let i = 0; i < 9000; i++) {
      x.fillStyle = `hsl(${Math.random() * 360}, ${40 + Math.random() * 50}%, ${30 + Math.random() * 50}%)`;
      x.fillRect(Math.random() * 2400, Math.random() * 1800, 20 + Math.random() * 60, 20 + Math.random() * 60);
    }
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92));
    const buf = new Uint8Array(await blob.arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 8192) bin += String.fromCharCode(...buf.subarray(i, i + 8192));
    return btoa(bin);
  });
  return { name: nom, mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') };
}

async function choisirPhoto(t, fichier, texte) {
  await g.ouvrirTuile(t, 'photos');
  await t.page.click('.fab[data-add="photo"]');
  await t.page.locator('#sheet-post').waitFor({ state: 'visible' });
  await t.page.setInputFiles('#in-photo-gallery', [fichier]);
  await g.visible(t, '#btn-send').waitFor();
  await t.page.fill('#post-text', texte);
}

/** 4G faible : chaque morceau de fichier (256 ko) met `ms` à arriver chez Storage ; `tenir` les garde sans réponse. */
async function transfertLent(t, ms) {
  const c = { morceaux: 0, tenir: false, ms };
  c.route = async (route) => {
    const r = route.request();
    if (r.method() !== 'POST' || !/^upload/.test(r.headers()['x-goog-upload-command'] || '')) return route.fallback();
    c.morceaux++;
    if (c.tenir) return undefined; // la requête reste en l'air, comme un transfert qui n'avance plus
    await new Promise((ok) => setTimeout(ok, c.ms));
    return route.fallback();
  };
  await t.context.route(/\/v0\/b\/[^/]+\/o/, c.route);
  return c;
}

const pourCent = (t) => t.page.evaluate(() => Number((document.getElementById('btn-send').textContent.match(/(\d+) %/) || [])[1] || -1));

test('4G faible : une photo qui met plus de 20 s à partir garde sa fenêtre ouverte avec l\'avancement, puis « Photo envoyée »', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await choisirPhoto(julie, await photoLourde(julie, 'b.jpg'), 'Quatre G faible');
  const lent = await transfertLent(julie, 11_000);
  const debut = Date.now();
  await julie.page.click('#btn-send');
  const vus = new Set();
  let fermeeA = 0;
  while (Date.now() - debut < 120_000) {
    if (!await julie.page.locator('#sheet-post').isVisible()) { fermeeA = Date.now() - debut; break; }
    const p = await pourCent(julie);
    if (p >= 0) vus.add(p);
    await julie.page.waitForTimeout(500);
  }
  const toasts = await julie.page.evaluate(() => (window.__toastsVus || []).map((x) => x.texte));
  console.log(`4G faible : ${lent.morceaux} morceaux, fenêtre fermée après ${Math.round(fermeeA / 1000)} s, avancements vus : ${[...vus].join(', ')}`);
  assert.ok(lent.morceaux >= 2, `la photo doit partir en 2 morceaux au moins pour durer (ici ${lent.morceaux})`);
  assert.ok(fermeeA > 20_000, `la fenêtre s'est refermée après ${fermeeA} ms, avant la fin du transfert`);
  assert.ok([...vus].some((v) => v > 0 && v < 100), `l'avancement doit se voir pendant le transfert (vus : ${[...vus].join(', ')})`);
  assert.ok(!toasts.some((x) => /partira tout seul/.test(String(x))), 'pas de « partira tout seul » pendant un transfert qui avance');
  await g.toast(julie, 'Photo envoyée');
  const posts = await g.attendreBase(async () => { const l = await postsDe(fid, 'Quatre G faible'); return l.length && l; }, 'photo partie');
  assert.strictEqual(posts.length, 1, 'une seule photo');
  assert.match(posts[0].imageUrl || '', /^https:\/\/firebasestorage\.googleapis\.com\//, 'par Storage, sans repli');
  // Rien ne reste « en attente » à l'écran.
  await julie.page.waitForFunction(() => ![...document.querySelectorAll('.outbox')].some((e) => !e.hidden), null, { timeout: 10_000 });
  banc.tolerer(julie, RESEAU);
});

test('Appli fermée en plein transfert d\'une photo (téléphone verrouillé, appli balayée) : la photo part à la prochaine ouverture, une seule fois', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await choisirPhoto(julie, await photoLourde(julie, 'c.jpg'), 'Fermée en route');
  const lent = await transfertLent(julie, 0);
  lent.tenir = true;
  await julie.page.click('#btn-send');
  // Le transfert a commencé et n'avance plus : on ferme l'appli.
  await g.attendreBase(async () => lent.morceaux > 0, 'transfert commencé');
  await julie.page.waitForTimeout(2000);
  assert.strictEqual((await postsDe(fid, 'Fermée en route')).length, 0, 'rien n\'est encore parti');
  await julie.page.close();
  banc.tolerer(julie, RESEAU);
  await julie.context.unroute(/\/v0\/b\/[^/]+\/o/, lent.route);

  julie.page = await julie.context.newPage();
  await julie.page.goto(banc.origine);
  await g.attendreVue(julie, 'view-home');
  const posts = await g.attendreBase(async () => { const l = await postsDe(fid, 'Fermée en route'); return l.length && l; }, 'photo partie à la réouverture', 60_000);
  assert.strictEqual(posts.length, 1, 'une seule photo');
  assert.ok(posts[0].imageUrl || posts[0].image, 'avec son image');
  await julie.page.waitForFunction(() => ![...document.querySelectorAll('.outbox')].some((e) => !e.hidden), null, { timeout: 30_000 });
  await julie.page.waitForTimeout(3000);
  assert.strictEqual((await postsDe(fid, 'Fermée en route')).length, 1, 'toujours une seule après coup');
  banc.tolerer(julie, RESEAU);
});

test('Envois en attente, réseau revenu mais base muette, appli fermée puis rouverte : message et photo arrivent une seule fois', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  // Sans réseau : un message et une photo sont mis en attente.
  await g.reseau(julie, true);
  await g.ouvrirTuile(julie, 'messages');
  await julie.page.fill('#message-text', 'Écrit dans le tunnel');
  await julie.page.click('#btn-message');
  await g.toast(julie, 'Pas de réseau : l\'envoi partira tout seul');
  await julie.page.click('#view-messages .back');
  await g.attendreVue(julie, 'view-home');
  await choisirPhoto(julie, await g.photo({ texte: 'T', nom: 't.jpg' }), 'Photo du tunnel');
  await julie.page.click('#btn-send');
  await g.toast(julie, 'Pas de réseau');
  await julie.page.locator('#sheet-post').waitFor({ state: 'hidden' });

  // Le réseau revient à moitié (4G très faible) : le téléphone se dit en ligne, les photos passent, mais la base
  // ne répond à aucune écriture. L'appli tente ses envois en attente, puis on la ferme.
  let muettes = 0;
  const muet = (route) => { muettes++; /* jamais de réponse */ };
  await julie.context.route(BASE, muet);
  await g.reseau(julie, false);
  await julie.page.waitForTimeout(8000);
  assert.ok(muettes > 0, 'la base est bien restée muette');
  assert.strictEqual((await g.liste(`families/${fid}/posts`)).filter((p) => /tunnel/.test(p.text)).length, 0, 'rien n\'a pu partir');
  await julie.page.close();
  banc.tolerer(julie, RESEAU);
  await julie.context.unroute(BASE, muet);

  // Réouverture avec un bon réseau.
  julie.page = await julie.context.newPage();
  await julie.page.goto(banc.origine);
  await g.attendreVue(julie, 'view-home');
  await g.attendreBase(async () => (await postsDe(fid, 'Écrit dans le tunnel')).length && (await postsDe(fid, 'Photo du tunnel')).length, 'envois partis à la réouverture', 90_000);
  await julie.page.waitForFunction(() => ![...document.querySelectorAll('.outbox')].some((e) => !e.hidden), null, { timeout: 90_000 });
  await julie.page.waitForTimeout(5000);
  assert.strictEqual((await postsDe(fid, 'Écrit dans le tunnel')).length, 1, 'le message une seule fois');
  assert.strictEqual((await postsDe(fid, 'Photo du tunnel')).length, 1, 'la photo une seule fois');
  banc.tolerer(julie, RESEAU);
});

test('Un transfert raté (Storage sans réponse 10 s, téléphone en ligne) ne condamne pas la suite : la photo part quand même, et la suivante repasse par Storage', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  // Coupure passagère : tout ce qui va vers Storage tombe.
  let tombees = 0;
  const coupe = (route) => { tombees++; return route.abort('connectionreset'); };
  await julie.context.route(/\/v0\/b\/[^/]+\/o/, coupe);
  await choisirPhoto(julie, await g.photo({ texte: 'U', nom: 'u.jpg' }), 'Pendant la coupure');
  await julie.page.click('#btn-send');
  await julie.page.locator('#sheet-post').waitFor({ state: 'hidden', timeout: 40_000 });
  const premiere = await g.attendreBase(async () => { const l = await postsDe(fid, 'Pendant la coupure'); return l.length && l; }, 'première photo partie', 40_000);
  assert.strictEqual(premiere.length, 1, 'la première photo est partie, une fois');
  assert.ok(tombees > 0, 'Storage est bien resté sans réponse');
  assert.ok(!premiere[0].imageUrl && premiere[0].hasMedia, 'par la base, faute de Storage');
  await julie.context.unroute(/\/v0\/b\/[^/]+\/o/, coupe);

  // Le réseau va bien de nouveau : la photo suivante passe par Storage (taille pleine), sans attendre.
  await g.retourAccueil(julie);
  await choisirPhoto(julie, await g.photo({ texte: 'V', nom: 'v.jpg' }), 'Après la coupure');
  const debut = Date.now();
  await julie.page.click('#btn-send');
  await g.toast(julie, 'Photo envoyée');
  const seconde = await g.attendreBase(async () => { const l = await postsDe(fid, 'Après la coupure'); return l.length && l; }, 'deuxième photo partie');
  assert.strictEqual(seconde.length, 1);
  assert.match(seconde[0].imageUrl || '', /^https:\/\/firebasestorage\.googleapis\.com\//, 'la deuxième photo est repassée par Storage');
  assert.ok(Date.now() - debut < 10_000, 'sans attente');
  banc.tolerer(julie, RESEAU);
});
