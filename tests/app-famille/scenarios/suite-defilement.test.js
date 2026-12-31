// La suite d'une liste (Tanguy, 25/12 : « il faut une animation quand on scrolle vers le bas en attendant que le reste
// des photos, vidéos, messages, notifs apparaissent ») : trois points au bout de la liste tant que la suite n'est pas
// là, sur les quatre pages ; ils s'effacent dès qu'elle arrive, et sans réseau une phrase le dit. Messages : la suite
// (les plus anciens) vient en remontant, sans bouger ce qu'on lit.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;

banc.brancher();

const DOSSIER = process.env.PAPOTE_ECRANS;
const dessin = (couleur) => `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="%23${couleur}"/></svg>`;
const COULEURS = ['c9b8e8', 'b8d8e8', 'e8d3b8', 'bfe3c4'];

async function remplir(chemin, fiches) {
  const lot = s.db.batch();
  for (const f of fiches) lot.set(s.db.collection(chemin).doc(f.id), f.data);
  await lot.commit();
}

/** Réseau lent : chaque demande à la base part `ms` plus tard (0 : normal). */
async function lenteur(t, ms) {
  if (!t.lenteur) {
    t.lenteur = { ms: 0 };
    await t.context.route(/google\.firestore\.v1\.Firestore|\/documents:/, async (route) => {
      if (t.lenteur.ms) await new Promise((r) => { setTimeout(r, t.lenteur.ms); });
      await route.fallback();
    });
  }
  t.lenteur.ms = ms;
}

const attend = (id) => document.getElementById(id).classList.contains('attend');
/** On va au bout de la liste (haut : en remontant) jusqu'à voir les points bouger à l'écran. */
const aLEcran = (t, id, haut = false) => t.page.waitForFunction(([x, h]) => {
  window.scrollTo(0, h ? 0 : document.body.scrollHeight);
  const r = document.querySelector(`#${x}.attend .suite-points`)?.getBoundingClientRect();
  return r && r.bottom > 0 && r.top < window.innerHeight && getComputedStyle(document.querySelector(`#${x} .suite-points span`)).animationName !== 'none';
}, [id, haut], { timeout: 15_000, polling: 100 });
const nombre = (t, liste) => t.page.evaluate((x) => document.querySelectorAll(`#${x} li[data-post]`).length, liste);
const enBas = (t) => t.page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));

async function capture(t, nom) {
  if (!DOSSIER) return;
  fs.mkdirSync(DOSSIER, { recursive: true });
  await t.page.waitForTimeout(250);
  await t.page.screenshot({ path: path.join(DOSSIER, `${nom}.png`) });
}

async function preparer(email) {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email, prenom: 'Julie' });
  const maintenant = Date.now();
  const le = (h) => s.Timestamp.fromMillis(maintenant - h * 3600e3);
  const base = { authorUid: 'paul', authorName: 'Paul' };
  await remplir(`families/${fid}/posts`, [
    ...Array.from({ length: 45 }, (_, i) => ({ id: `photo${i}`, data: { ...base, type: 'photo', thumb: dessin(COULEURS[i % 4]), imageUrl: dessin(COULEURS[i % 4]), createdAt: le(2 + i * 12) } })),
    ...Array.from({ length: 12 }, (_, i) => ({ id: `video${i}`, data: { ...base, type: 'video', thumb: dessin(COULEURS[i % 4]), duration: 12, createdAt: le(600 + i * 12) } })),
    ...Array.from({ length: 130 }, (_, i) => ({ id: `mot${i}`, data: { ...base, type: 'message', text: `Message numéro ${i}`, createdAt: le(800 + i * 5) } })),
  ]);
  await g.rechargerAccueil(julie);
  await lenteur(julie, 0);
  // Avec la photo de bienvenue, s'il y en a une.
  const total = async (type) => (await s.db.collection(`families/${fid}/posts`).where('type', '==', type).get()).size;
  return { julie, fid, photos: await total('photo'), videos: await total('video') };
}

test('Photos et vidéos : les points sautillent en bas, puis la suite arrive', async () => {
  const { julie, photos, videos } = await preparer('julie.suite1@exemple.fr');
  const p = julie.page;
  for (const [page, total] of [['photos', photos], ['videos', videos]]) {
    await g.ouvrirTuile(julie, page);
    await p.waitForFunction((x) => document.querySelectorAll(`#${x} li[data-post]`).length === 10, page, { timeout: 15_000 });
    await p.waitForTimeout(500);
    assert.strictEqual(await nombre(julie, page), 10, 'dix au départ, pas plus tant qu\'on ne défile pas');
    assert.strictEqual(await p.evaluate(attend, `${page}-more`), false);
    await lenteur(julie, 2500);
    await aLEcran(julie, `${page}-more`);
    await capture(julie, `${page}-attente`);
    const avant = await nombre(julie, page);
    await p.waitForFunction(([x, n]) => document.querySelectorAll(`#${x} li[data-post]`).length > n, [page, avant], { timeout: 15_000 });
    await lenteur(julie, 0);
    for (let i = 0; i < 40 && await nombre(julie, page) < total; i++) { await enBas(julie); await p.waitForTimeout(400); }
    assert.strictEqual(await nombre(julie, page), total, 'tout est arrivé');
    await enBas(julie);
    await p.waitForFunction((x) => !document.getElementById(x).classList.contains('attend'), `${page}-more`, { timeout: 10_000 });
    await g.retourAccueil(julie);
  }
});

test('Sans réseau en bas des photos : une phrase calme, puis la suite au retour du réseau', async () => {
  const { julie, photos } = await preparer('julie.suite2@exemple.fr');
  const p = julie.page;
  await g.ouvrirTuile(julie, 'photos');
  await p.waitForFunction(() => document.querySelectorAll('#photos li[data-post]').length === 10, null, { timeout: 15_000 });
  await g.reseau(julie, true);
  // La copie du téléphone peut déjà avoir quelques photos de plus (la cloche les a lues) : on descend jusqu'au bout.
  await p.waitForFunction(() => {
    window.scrollTo(0, document.body.scrollHeight);
    return /La suite arrivera toute seule/.test(document.querySelector('#photos-more.attend.coupe .suite-mot')?.textContent || '');
  }, null, { timeout: 15_000, polling: 300 });
  await capture(julie, 'photos-sans-reseau');
  const avant = await nombre(julie, 'photos');
  assert.ok(avant >= 10);
  await g.reseau(julie, false);
  await p.waitForFunction((n) => {
    window.scrollTo(0, document.body.scrollHeight);
    return document.querySelectorAll('#photos li[data-post]').length === n && !document.querySelector('#photos-more.attend');
  }, photos, { timeout: 45_000, polling: 300 });
});

test('Messages : les plus anciens viennent en remontant, sans bouger ce qu\'on lit ; notifications : mêmes points', async () => {
  const { julie, fid } = await preparer('julie.suite3@exemple.fr');
  const p = julie.page;
  await g.ouvrirTuile(julie, 'messages');
  await p.waitForFunction(() => document.querySelectorAll('#messages li[data-post]').length === 60, null, { timeout: 15_000 });
  await p.waitForTimeout(600);
  assert.strictEqual(await nombre(julie, 'messages'), 60, 'ouverte sur les derniers, rien de plus');
  assert.ok(await p.evaluate(() => document.documentElement.scrollHeight - innerHeight - scrollY < 5), 'en bas, sur le dernier message');
  await lenteur(julie, 2500);
  await aLEcran(julie, 'messages-more', true);
  await capture(julie, 'messages-attente');
  const place = (id) => p.evaluate((x) => document.querySelector(`#messages li[data-post="${x}"]`).getBoundingClientRect().top, id);
  const avant = await place('mot59');
  await p.waitForFunction(() => document.querySelectorAll('#messages li[data-post]').length === 120, null, { timeout: 15_000 });
  await lenteur(julie, 0);
  await p.waitForTimeout(300);
  const apres = await place('mot59');
  assert.ok(Math.abs(avant - apres) < 3, `le message lu ne bouge pas (${avant} puis ${apres})`);
  await capture(julie, 'messages-suite');
  // Un message arrive pendant qu'on lit les anciens : on y reste.
  await s.db.doc(`families/${fid}/posts/neuf`).set({ type: 'message', text: 'Tout neuf', authorUid: 'paul', authorName: 'Paul', createdAt: s.Timestamp.now() });
  await p.waitForFunction(() => document.querySelector('#messages li[data-post="neuf"]'), null, { timeout: 15_000 });
  await p.waitForTimeout(300);
  assert.ok(Math.abs(await place('mot59') - apres) < 3, 'un message neuf ne ramène pas en bas');
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.waitForFunction(() => document.querySelectorAll('#messages li[data-post]').length === 131 && !document.querySelector('#messages-more.attend'), null, { timeout: 15_000 });
  await g.retourAccueil(julie);

  // Rouverte : de nouveau en bas.
  await g.ouvrirTuile(julie, 'messages');
  await p.waitForFunction(() => document.querySelectorAll('#messages li[data-post]').length === 60 && document.documentElement.scrollHeight - innerHeight - scrollY < 5, null, { timeout: 15_000 });
  await g.retourAccueil(julie);

  await p.click('#btn-bell');
  await g.attendreVue(julie, 'view-notifs');
  assert.strictEqual(await p.locator('#notifs li').count(), 5, 'cinq lignes à l\'ouverture');
  await p.click('#notifs-plus');
  const lignes = await p.locator('#notifs li').count();
  await lenteur(julie, 2500);
  await aLEcran(julie, 'notifs-more');
  assert.strictEqual(await p.locator('#notifs-plus').isHidden(), true, 'les points à la place du bouton');
  await capture(julie, 'notifs-attente');
  await p.waitForFunction((n) => document.querySelectorAll('#notifs li').length > n, lignes, { timeout: 20_000 });
});
