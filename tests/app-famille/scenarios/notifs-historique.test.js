// Historique des notifications (Tanguy, 25/12 : « pourquoi les notifs disparaissent au bout d'un moment ? »). La page
// s'ouvre sur 5 lignes (Tanguy, 31/12) ; « Voir les plus anciennes » montre les récentes, puis la suite arrive seule en bas de la liste, sans trou,
// jusqu'au premier envoi. La cloche ne compte rien de plus ; une vieille photo touchée s'ouvre sur elle ; sans réseau,
// un mot et rien de perdu.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;

banc.brancher();

const HEURE = 3600e3;
const VIGNETTE = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="80" height="60"><rect width="80" height="60" fill="%23c9b8e8"/></svg>';

/** Écrit n fiches d'un coup, comme le temps les aurait laissées. */
async function remplir(chemin, fiches) {
  const lot = s.db.batch();
  for (const f of fiches) lot.set(s.db.collection(chemin).doc(f.id), f.data);
  await lot.commit();
}

const lignes = (t) => t.page.locator('#notifs li .notif-body p:first-child').allInnerTexts();
const cachee = (t, id) => t.page.evaluate((x) => document.getElementById(x).hidden, id);
const photo = async (t, nom) => {
  const dossier = process.env.PAPOTE_ECRANS;
  if (!dossier) return;
  fs.mkdirSync(dossier, { recursive: true });
  await t.page.waitForTimeout(400);
  await t.page.screenshot({ path: path.join(dossier, `${nom}.png`) });
};

async function voirPlus(t) {
  const avant = (await lignes(t)).length;
  await t.page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await t.page.waitForFunction((n) => document.querySelectorAll('#notifs li').length > n && !document.querySelector('#notifs-more.attend'), avant, { timeout: 15_000 });
}

test('« Voir les plus anciennes » : tout l\'historique, dans l\'ordre, sans toucher au chiffre de la cloche', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  assert.strictEqual(await cachee(julie, 'notifs-plus'), true, 'rien de plus ancien : pas de bouton');
  assert.strictEqual(await cachee(julie, 'notifs-fin'), true);

  // 70 photos de Paul (une toutes les 12 h) et 40 appels de Mamie à Julie (un par jour, de moins en moins loin que les
  // photos) : les deux collections ne s'arrêtent pas au même jour.
  const maintenant = Date.now();
  const le = (h) => s.Timestamp.fromMillis(maintenant - h * HEURE);
  await remplir(`families/${fid}/posts`, Array.from({ length: 70 }, (_, i) => ({
    id: `photo${i}`, data: { type: 'photo', text: `Photo numéro ${i}`, thumb: VIGNETTE, imageUrl: VIGNETTE, authorUid: 'paul', authorName: 'Paul', createdAt: le(2 + i * 12) },
  })));
  await remplir(`families/${fid}/calls`, Array.from({ length: 40 }, (_, i) => ({
    id: `appel${i}`, data: { state: 'missed', callerUid: tab.tabletUid, callerName: 'Mamie Emma', calleeUid: 'paul', calleeName: `Paul${i}`, createdAt: le(3 + i * 24), endedAt: le(3 + i * 24) },
  })));
  await g.rechargerAccueil(julie);
  await p.waitForFunction(() => document.querySelectorAll('#notifs li').length === 5, null, { timeout: 15_000 });
  const badge = await p.locator('#nav-badge').innerText().catch(() => '');

  await p.click('#btn-bell');
  await g.attendreVue(julie, 'view-notifs');
  // Cinq lignes : arriver en bas ne déroule rien tout seul, il faut toucher le bouton.
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await p.waitForTimeout(400);
  assert.strictEqual((await lignes(julie)).length, 5, 'cinq lignes à l\'ouverture');
  await p.click('#notifs-plus');
  await p.waitForFunction(() => document.querySelectorAll('#notifs li').length === 50);

  // Le QR code se prépare en avance, à un moment libre : s'il tombe pendant la coupure voulue, l'appli note l'échec.
  banc.prevoirIncidents(/^script non chargé : qrcode\.js$/);
  // Sans réseau, arrivé en bas : un mot, la liste reste, le bouton aussi (un seul essai, pas en boucle).
  await g.reseau(julie, true);
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await g.toast(julie, 'Les plus anciennes n\'ont pas pu être chargées');
  assert.strictEqual(await p.locator('#notifs-plus').innerText(), 'Réessayer');
  await photo(julie, 'apres-bas-de-liste');
  assert.strictEqual((await lignes(julie)).length, 50);
  assert.strictEqual(await p.locator('#notifs-plus').isEnabled(), true);

  // Le réseau revient : la suite arrive toute seule. La ligne qu'on regardait ne bouge pas.
  const repere = await p.evaluate(() => { const l = document.querySelector('#notifs li:last-child'); return { cle: l.dataset.cle, haut: l.getBoundingClientRect().top }; });
  await g.reseau(julie, false);
  await p.waitForFunction(() => document.querySelectorAll('#notifs li').length > 50, null, { timeout: 30_000 });
  const haut = await p.evaluate((c) => [...document.querySelectorAll('#notifs li')].find((l) => l.dataset.cle === c).getBoundingClientRect().top, repere.cle);
  assert.ok(Math.abs(haut - repere.haut) < 3, `la dernière ligne regardée reste en place (${repere.haut} puis ${haut})`);
  await photo(julie, 'apres-suite');

  // Un nouvel envoi arrive pendant la lecture : en haut, et rien ne manque au milieu.
  await s.db.doc(`families/${fid}/posts/neuve`).set({ type: 'photo', text: 'Toute neuve', thumb: VIGNETTE, imageUrl: VIGNETTE, authorUid: 'paul', authorName: 'Paul', createdAt: s.Timestamp.now() });
  await p.waitForFunction(() => document.querySelector('#notifs li').innerText.includes('Toute neuve'));

  for (let i = 0; i < 6 && await cachee(julie, 'notifs-fin'); i++) await voirPlus(julie);
  const tout = await lignes(julie);
  for (let i = 0; i < 70; i++) assert.strictEqual(tout.filter((x) => x.endsWith(`« Photo numéro ${i} »`)).length, 1, `photo ${i} une fois`);
  for (let i = 0; i < 40; i++) assert.strictEqual(tout.filter((x) => x === `Paul${i} n'a pas répondu`).length, 1, `appel ${i} une fois`);
  const dates = await p.evaluate(() => [...document.querySelectorAll('#notifs li')].map((l) => Number(l.dataset.cle.split('|')[0])));
  assert.deepStrictEqual(dates, [...dates].sort((a, b) => b - a), 'du plus récent au plus ancien');
  assert.strictEqual(await cachee(julie, 'notifs-fin'), false, 'la fin est dite');
  await p.locator('#notifs-fin').scrollIntoViewIfNeeded();
  await photo(julie, 'apres-fin');

  // La plus vieille photo touchée : la page Photos en charge assez et la montre.
  await p.locator('#notifs li', { hasText: 'Photo numéro 69' }).click();
  await g.attendreVue(julie, 'view-photos');
  await p.waitForFunction(() => {
    const r = document.querySelector('#photos li[data-post="photo69"]')?.getBoundingClientRect();
    return r && r.bottom > 0 && r.top < window.innerHeight;
  }, null, { timeout: 15_000 });
  // Retour : la liste ouverte est toujours là.
  await p.goBack();
  await g.attendreVue(julie, 'view-notifs');
  assert.strictEqual((await lignes(julie)).length, tout.length);

  // La cloche : rien de vieux ne redevient non lu.
  await g.retourAccueil(julie);
  assert.strictEqual(await cachee(julie, 'nav-badge'), true, `badge vide après lecture (${badge} avant)`);

  // Repassée par l'accueil, ou page rechargée : de nouveau cinq lignes.
  assert.strictEqual(await p.locator('#notifs li').count(), 5, 'repliée en passant par l\'accueil');
  await g.rechargerAccueil(julie);
  await p.waitForFunction(() => document.querySelectorAll('#notifs li').length === 5, null, { timeout: 15_000 });

  // Sept nouvelles : la cloche les compte toutes, la page n'en montre que cinq.
  await remplir(`families/${fid}/posts`, Array.from({ length: 7 }, (_, i) => ({
    id: `du-jour${i}`, data: { type: 'photo', text: `Du jour ${i}`, thumb: VIGNETTE, imageUrl: VIGNETTE, authorUid: 'paul', authorName: 'Paul', createdAt: s.Timestamp.now() },
  })));
  await p.waitForFunction(() => document.getElementById('nav-badge').textContent === '7', null, { timeout: 15_000 });
  assert.strictEqual(await p.locator('#notifs li').count(), 5);
});
