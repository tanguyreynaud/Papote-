// Réactions entre proches (liste à faire ap11, Tanguy 21/12) : Paul fait un appui long sur la photo de Julie et
// touche ❤️ ; chez Julie, la carte montre « ❤️ Paul » et la cloche « Paul a réagi ❤️ à votre photo », sans compter
// dans le chiffre (pas de sonnerie). Paul change pour 😂 : une seule réaction, la dernière. La base ne garde que la
// case de Paul, avec l'heure du serveur.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

test('Réactions : appui long, ❤️ chez l\'auteur (carte et cloche), une seule par proche, hors du chiffre', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie.reac@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  await g.rejoindre(julie, fid, paul, { email: 'paul.reac@exemple.fr', prenom: 'Paul' });
  // La photo de Julie envoyée à l'installation : Paul la voit dans Photos.
  await g.ouvrirTuile(paul, 'photos');
  await paul.page.locator('#photos li.shot').first().waitFor({ timeout: 30_000 });
  await g.appuiLong(paul, '#photos li.shot .shot-frame', 800);
  await paul.page.locator('.reac-barre').getByRole('button', { name: 'Réagir ❤️' }).click();
  await paul.page.locator('#photos li.shot .shot-reac', { hasText: 'Vous' }).waitFor();
  // Dans la base : la case de Paul seulement.
  const membres = await g.liste(`families/${fid}/members`);
  const uPaul = membres.find((m) => m.email === 'paul.reac@exemple.fr').id;
  await g.attendreBase(async () => (await g.liste(`families/${fid}/posts`)).some((p) => p.reactions?.[uPaul]?.e === '❤️'), 'réaction de Paul');
  const post = (await g.liste(`families/${fid}/posts`)).find((p) => p.reactions);
  assert.deepStrictEqual(Object.keys(post.reactions), [uPaul]);
  assert.strictEqual(post.reactions[uPaul].nom, 'Paul');
  // Chez Julie : la carte, puis la cloche.
  await g.retourAccueil(julie);
  const badgeAvant = await julie.page.evaluate(() => { const b = document.getElementById('nav-badge'); return b.hidden ? 0 : Number(b.textContent) || 0; });
  await g.ouvrirTuile(julie, 'photos');
  const ligne = julie.page.locator('#photos li.shot .shot-reac').first();
  await ligne.waitFor({ timeout: 15_000 });
  assert.match(await ligne.innerText(), /❤️[\s\S]*Paul/);
  await g.retourAccueil(julie);
  const badgeApres = await julie.page.evaluate(() => { const b = document.getElementById('nav-badge'); return b.hidden ? 0 : Number(b.textContent) || 0; });
  assert.ok(badgeApres <= badgeAvant, 'une réaction ne compte pas dans le chiffre de la cloche');
  await julie.page.click('#btn-bell');
  await g.attendreVue(julie, 'view-notifs');
  await julie.page.locator('#notifs li', { hasText: 'Paul a réagi ❤️ à votre photo' }).waitFor({ timeout: 15_000 });
  // Paul change d'avis : 😂 remplace ❤️.
  await g.appuiLong(paul, '#photos li.shot .shot-frame', 800);
  await paul.page.locator('.reac-barre').getByRole('button', { name: 'Réagir 😂' }).click();
  await g.attendreBase(async () => (await g.liste(`families/${fid}/posts`)).some((p) => p.reactions?.[uPaul]?.e === '😂'), 'réaction changée');
  await julie.page.locator('#notifs li', { hasText: 'Paul a réagi 😂 à votre photo' }).waitFor({ timeout: 15_000 });
  assert.strictEqual(await julie.page.locator('#notifs li', { hasText: 'Paul a réagi ❤️' }).count(), 0, 'une seule réaction par proche');
});

// Écran Messages refait (Tanguy 23/12) : les messages écrits ont les mêmes réactions que les photos (appui long), avec
// « Copier » et « Supprimer » dessous. Julie voit « ❤️ Paul » sur sa carte et « Paul a réagi ❤️ à votre message ».
test('Réactions sur un message écrit : appui long, ❤️ sur la carte et dans la cloche de l\'auteur', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie.reacmsg@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  await g.rejoindre(julie, fid, paul, { email: 'paul.reacmsg@exemple.fr', prenom: 'Paul' });
  await g.ouvrirTuile(julie, 'messages');
  await julie.page.fill('#message-text', 'On pense fort à toi');
  await julie.page.click('#btn-message');
  await julie.page.locator('#messages li.msg.mine:not(.en-route)', { hasText: 'On pense fort' }).waitFor({ timeout: 30_000 });
  await g.ouvrirTuile(paul, 'messages');
  const carte = paul.page.locator('#messages li.msg.theirs', { hasText: 'On pense fort' });
  await carte.waitFor({ timeout: 30_000 });
  await g.appuiLong(paul, '#messages li.msg.theirs .msg-texte', 800);
  await paul.page.locator('.reac-menu').getByRole('button', { name: 'Copier' }).waitFor();
  await paul.page.locator('.reac-barre').getByRole('button', { name: 'Réagir ❤️' }).click();
  await carte.locator('.shot-reac', { hasText: 'Vous' }).waitFor();
  await julie.page.locator('#messages li.msg.mine .shot-reac', { hasText: 'Paul' }).waitFor({ timeout: 15_000 });
  await g.retourAccueil(julie);
  await julie.page.click('#btn-bell');
  await g.attendreVue(julie, 'view-notifs');
  await julie.page.locator('#notifs li', { hasText: 'Paul a réagi ❤️ à votre message' }).waitFor({ timeout: 15_000 });
});
