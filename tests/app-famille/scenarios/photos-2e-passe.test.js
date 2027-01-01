// Page Photos, 2e passe du 31/12 : une photo supprimée en grand ne reste pas à l'écran ; un envoi de plusieurs photos
// dit combien partent ; ce qui arrive ne fait ni sauter la page ni revenir à la première photo ; texte agrandi lisible.
const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;

banc.brancher();

test('supprimer en grand, plusieurs photos, page qui ne saute pas', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  const url = async (texte, l, h) => `data:image/jpeg;base64,${(await g.photo({ texte, largeur: l, hauteur: h })).buffer.toString('base64')}`;
  const [a, b] = [await url('A', 400, 300), await url('B', 300, 420)];
  const poste = (id, minutes, plus = {}) => s.db.doc(`families/${fid}/posts/${id}`).set({
    type: 'photo', text: id, authorUid: 'anne', authorName: 'Anne', createdAt: s.Timestamp.fromMillis(Date.now() - minutes * 60_000),
    seenAt: null, hearts: 0, image: null, hasMedia: true, thumb: b, imageUrl: b, ...plus });
  const coeur = (id) => s.db.doc(`families/${fid}/posts/${id}`).update({ 'reactions.anne': { e: '❤️', nom: 'Anne', le: s.Timestamp.now() } });
  await poste('trois', 1, { photos: [a, b, a].map((u) => ({ thumb: u, imageUrl: u })) });
  for (let i = 1; i <= 5; i++) await poste(`p${i}`, 10 * i);
  await g.ouvrirTuile(julie, 'photos');
  const carte = (id) => p.locator(`#photos [data-post="${id}"]`);
  await carte('p5').waitFor();
  await p.waitForTimeout(600);

  // Sur la 3e photo d'un envoi : un ❤️ arrive, on y reste.
  await carte('trois').locator('.shot-strip').evaluate((e) => { e.scrollLeft = 2 * e.clientWidth; });
  await carte('trois').locator('.shot-count', { hasText: '3 / 3' }).waitFor();
  await coeur('trois');
  await carte('trois').locator('.shot-reac').waitFor();
  await p.waitForTimeout(400);
  assert.strictEqual(await carte('trois').locator('.shot-count').textContent(), '3 / 3');

  // Descendu dans la liste : une photo arrive au-dessus, la page ne bouge pas.
  await carte('p3').evaluate((e) => window.scrollBy(0, e.getBoundingClientRect().top - 150));
  await p.waitForTimeout(400);
  const haut = () => carte('p3').evaluate((e) => Math.round(e.getBoundingClientRect().top));
  const avant = await haut();
  await poste('neuve', 0);
  await carte('neuve').waitFor({ state: 'attached' });
  await p.waitForTimeout(700);
  assert.ok(Math.abs(await haut() - avant) <= 2, `la page a bougé : ${avant} puis ${await haut()}`);

  // Texte du téléphone agrandi : « Envoyé, pas vu » ne recouvre pas le nom.
  await p.addStyleTag({ content: ':root{-webkit-text-size-adjust:150%!important;text-size-adjust:150%!important}' });
  const chevauche = await carte('p3').evaluate((e) => {
    const [n, v] = ['.shot-qui strong', '.read-badge'].map((q) => { const r = document.createRange(); r.selectNodeContents(e.querySelector(q)); return r.getBoundingClientRect(); });
    return n.right > v.left && n.left < v.right && n.bottom > v.top && n.top < v.bottom;
  });
  assert.ok(!chevauche, 'le nom et « Envoyé, pas vu » se recouvrent');

  // Trois photos supprimées d'un coup : la question le dit, puis on revient à la liste.
  await carte('trois').locator('.shot-strip .shot-frame').first().evaluate((e) => e.click());
  await p.locator('#viewer').waitFor();
  await p.click('#viewer-delete');
  assert.match(await g.texteFenetre(julie), /Supprimer ces 3 photos/);
  await g.repondre(julie, 'Supprimer');
  await g.faitBref(julie, 'Photos supprimées');
  await p.locator('#viewer').waitFor({ state: 'hidden', timeout: 5000 });
  assert.strictEqual(await g.vue(julie), 'view-photos');

  // Retirée par un autre pendant que la question est ouverte, puis « Annuler » : elle ne reste pas en grand.
  await carte('p1').locator('.shot-frame').evaluate((e) => e.click());
  await p.locator('#viewer').waitFor();
  await p.click('#viewer-delete');
  assert.match(await g.texteFenetre(julie), /Supprimer cette photo/);
  await s.db.doc(`families/${fid}/posts/p1`).delete();
  await carte('p1').waitFor({ state: 'detached' });
  await g.repondre(julie, 'Annuler');
  await g.toast(julie, 'Cette photo a été retirée');
  await p.locator('#viewer').waitFor({ state: 'hidden', timeout: 5000 });
});
