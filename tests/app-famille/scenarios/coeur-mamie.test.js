// Le cœur de Mamie (idée de Tanguy, 15/12) : sur la tablette, elle touche ❤️ à côté de « OK ». La tablette écrit
// seenAt et hearts (Sync.markSeen) ; chez Julie, « Vu ✓ » reste et le ❤️ rejoint les réactions, au nom de Mamie
// (Tanguy, 29/12 : « juste une réaction en plus »). Dans la cloche : « Mamie a adoré… », sans compter dans le chiffre.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

test('Cœur de Mamie : une réaction de plus sur la photo, « Vu ✓ » reste, une ligne dans la cloche', async () => {
  const { s } = banc;
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie.coeur@exemple.fr', prenom: 'Julie' });
  const photo = await g.attendreBase(async () => (await g.liste(`families/${fid}/posts`)).find((p) => p.type === 'photo'), 'photo de Julie');
  const ref = s.db.doc(`families/${fid}/posts/${photo.id}`);
  await g.ouvrirTuile(julie, 'photos');
  const badge = julie.page.locator('#photos li.shot .read-badge').first();
  await ref.update({ seenAt: s.FieldValue.serverTimestamp() });
  await badge.filter({ hasText: 'Vu ✓' }).waitFor({ timeout: 15_000 });
  await ref.update({ seenAt: s.FieldValue.serverTimestamp(), hearts: 1 });
  const ligne1 = julie.page.locator('#photos li.shot .shot-reac').first();
  await ligne1.waitFor({ timeout: 15_000 });
  const nom = (await s.db.doc(`families/${fid}`).get()).get('name');
  assert.strictEqual(await ligne1.locator('.shot-reac-qui').innerText(), nom);
  assert.strictEqual(await badge.innerText(), 'Vu ✓');
  // Julie met aussi un cœur : les deux ensemble, Mamie d'abord.
  await ref.update({ [`reactions.${photo.authorUid}`]: { e: '❤️', nom: 'Julie', le: s.FieldValue.serverTimestamp() } });
  await ligne1.filter({ hasText: `${nom} et vous` }).waitFor({ timeout: 15_000 });
  assert.match(await ligne1.locator('.shot-reac-pastille').innerText(), /❤️ 2/);
  await ligne1.click();
  const lignes = julie.page.locator('.dialog-reactions .reac-liste li');
  await lignes.first().waitFor();
  assert.deepStrictEqual(await lignes.locator('strong').allInnerTexts(), [nom, 'Vous']);
  assert.strictEqual(await lignes.first().locator('.reac-retirer').count(), 0, 'le cœur de Mamie ne se retire pas');
  await g.repondre(julie, 'Fermer');
  // Nom très long : une seule ligne, coupée proprement, rien ne déborde.
  await s.db.doc(`families/${fid}`).update({ name: 'Marie-Antoinette de la Rochefoucauld' });
  await ref.update({ hearts: 2 }); // l'envoi change : la carte se redessine avec le nom du moment
  await ligne1.filter({ hasText: 'Marie-Antoinette' }).waitFor({ timeout: 15_000 });
  assert.ok(await ligne1.evaluate((e) => e.offsetHeight < 60 && e.getBoundingClientRect().right <= innerWidth), 'une seule ligne');
  await g.retourAccueil(julie);
  assert.ok(await julie.page.evaluate(() => { const b = document.getElementById('nav-badge'); return b.hidden || !Number(b.textContent); }), 'hors du chiffre de la cloche');
  await julie.page.click('#btn-bell');
  await g.attendreVue(julie, 'view-notifs');
  const ligne = julie.page.locator('#notifs li.n-coeur', { hasText: 'a adoré la photo que vous avez envoyée' });
  await ligne.waitFor({ timeout: 15_000 });
  assert.match(await ligne.locator('.notif-icon').innerText(), /❤️/);
  assert.strictEqual(await julie.page.locator('#notifs li', { hasText: 'a vu la photo' }).count(), 0, 'une seule ligne');
});

test('Cœur sur un message écrit : une réaction de plus, « Vu ✓ » reste', async () => {
  const { s } = banc;
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie.coeur2@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'messages');
  await julie.page.fill('#message-text', 'Bisous de Lyon');
  await julie.page.click('#btn-message');
  const message = await g.attendreBase(async () => (await g.liste(`families/${fid}/posts`)).find((p) => p.type === 'message' && p.text === 'Bisous de Lyon'), 'message de Julie');
  const carte = julie.page.locator('#messages li.msg.mine', { hasText: 'Bisous de Lyon' });
  await s.db.doc(`families/${fid}/posts/${message.id}`).update({ seenAt: s.FieldValue.serverTimestamp(), hearts: 1 });
  await carte.locator('.shot-reac', { hasText: /❤️\s*Mamie/ }).waitFor({ timeout: 15_000 });
  assert.strictEqual(await carte.locator('.msg-vu').innerText(), 'Vu ✓');
  await g.retourAccueil(julie);
  await julie.page.click('#btn-bell');
  await g.attendreVue(julie, 'view-notifs');
  await julie.page.locator('#notifs li.n-coeur', { hasText: 'a adoré le message que vous avez envoyé' }).waitFor({ timeout: 15_000 });
});
