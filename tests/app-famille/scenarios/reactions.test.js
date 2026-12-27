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

// Double toucher = « J'adore » (Tanguy, 27/12) : ❤️ sur une photo dans la liste ou en grand, et sur un message. Le
// toucher simple ouvre toujours la photo ; un double toucher de plus n'enlève rien et remplace une autre réaction.
test('Double toucher : ❤️ dans la liste, en grand et sur un message ; un seul toucher ouvre toujours la photo', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie.double@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  await g.rejoindre(julie, fid, paul, { email: 'paul.double@exemple.fr', prenom: 'Paul' });
  const uPaul = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'paul.double@exemple.fr').id;
  const reaction = async (type) => (await g.liste(`families/${fid}/posts`)).find((p) => (type === 'message') === (p.type === 'message') && p.reactions?.[uPaul])?.reactions[uPaul].e;
  const p = paul.page;
  const double = async (selecteur) => {
    const { x, y } = await g.centre(paul, selecteur);
    await p.touchscreen.tap(x, y);
    await p.waitForTimeout(90);
    await p.touchscreen.tap(x, y);
  };
  await g.ouvrirTuile(paul, 'photos');
  const image = '#photos li.shot .shot-frame';
  await p.locator(image).first().waitFor({ timeout: 30_000 });

  // Une autre réaction d'abord : le double toucher la remplace.
  await g.appuiLong(paul, image, 800);
  await p.locator('.reac-barre').getByRole('button', { name: 'Réagir 😂' }).click();
  await g.attendreBase(async () => (await reaction()) === '😂', '😂 de Paul');
  await p.locator('.reac-voile').waitFor({ state: 'detached' });
  await double(image);
  await p.locator('.coeur-double').waitFor({ state: 'attached' });
  await g.attendreBase(async () => (await reaction()) === '❤️', '❤️ de Paul au double toucher');
  await p.locator('#photos li.shot .shot-reac', { hasText: '❤️' }).waitFor();
  await p.locator('.coeur-double').waitFor({ state: 'detached' });
  assert.ok(await p.locator('#viewer').isHidden(), 'le double toucher n\'ouvre pas la photo');

  // Encore une fois : le cœur reste.
  await double(image);
  await p.locator('.coeur-double').waitFor({ state: 'attached' });
  await p.locator('.coeur-double').waitFor({ state: 'detached' });
  assert.strictEqual(await reaction(), '❤️');

  // Retirée par la ligne, puis remise depuis la photo ouverte en grand par un seul toucher.
  await p.locator('#photos li.shot .shot-reac').click();
  await p.getByRole('button', { name: /Retirer ma réaction/ }).click();
  await g.attendreBase(async () => (await reaction()) === undefined, 'réaction retirée');
  await p.locator('.dialog-reactions').waitFor({ state: 'hidden' });
  const c = await g.centre(paul, image);
  await p.touchscreen.tap(c.x, c.y);
  await p.locator('#viewer').waitFor({ state: 'visible' });
  await p.waitForTimeout(400);
  await double('#viewer-img');
  await g.attendreBase(async () => (await reaction()) === '❤️', '❤️ depuis la photo en grand');
  assert.ok(await p.locator('#viewer').isVisible(), 'la photo reste ouverte');
  await p.click('#viewer-close');
  await p.locator('#viewer').waitFor({ state: 'hidden' });

  // Un message écrit.
  await g.ouvrirTuile(julie, 'messages');
  await julie.page.fill('#message-text', 'On pense fort à toi');
  await julie.page.click('#btn-message');
  await julie.page.locator('#messages li.msg.mine:not(.en-route)', { hasText: 'On pense fort' }).waitFor({ timeout: 30_000 });
  await g.retourAccueil(paul);
  await g.ouvrirTuile(paul, 'messages');
  await p.locator('#messages li.msg.theirs', { hasText: 'On pense fort' }).waitFor({ timeout: 30_000 });
  await double('#messages li.msg.theirs .msg-texte');
  await g.attendreBase(async () => (await reaction('message')) === '❤️', '❤️ sur le message');
  await julie.page.locator('#messages li.msg.mine .shot-reac', { hasText: 'Paul' }).waitFor({ timeout: 15_000 });
});
