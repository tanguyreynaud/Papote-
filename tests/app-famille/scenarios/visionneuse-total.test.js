// Tanguy, 18/12 : la visionneuse affichait « 1 / 10 » puis « 1 / 20 » pour la même photo. L'onglet Photos ne charge
// les envois que 10 par 10, et le total comptait seulement ceux déjà chargés. Le vrai total vient maintenant du
// serveur (families/{fid}/compteurs/photos, functions/compteur-photos.js), et la visionneuse charge la suite quand on
// arrive au bout de ce qui est chargé.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;

banc.brancher();

const PIXEL = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';

test('Visionneuse : le vrai nombre de photos (« 1 / 15 »), même avec 10 envois chargés, et la suite se charge au bout', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const existantes = (await g.liste(`families/${fid}/posts`)).filter((p) => p.type === 'photo').length;
  const depart = Date.now() - 60 * 60_000;
  for (let i = 0; i < 15 - existantes; i++) {
    await s.db.collection(`families/${fid}/posts`).add({
      type: 'photo', text: `Photo ${i + 1}`, thumb: PIXEL, imageUrl: PIXEL, authorUid: 'x', authorName: 'Marc',
      createdAt: banc.admin.firestore.Timestamp.fromMillis(depart + i * 60_000), seenAt: null, hearts: 0,
    });
  }
  // Ce que tient le serveur (le déclencheur ne tourne pas dans le banc).
  await s.db.doc(`families/${fid}/compteurs/photos`).set({ photos: 15, envois: 15, videos: 0 });
  await g.ouvrirTuile(julie, 'photos');
  await julie.page.locator('#photos li.shot').first().locator('.shot-frame').click();
  await julie.page.locator('#viewer').waitFor({ state: 'visible' });
  await julie.page.locator('#viewer-rang', { hasText: '1 / 15' }).waitFor({ timeout: 10_000 });
  // On avance jusqu'à la 12e : la visionneuse a chargé la suite en route.
  for (let i = 2; i <= 12; i++) {
    await julie.page.keyboard.press('ArrowRight');
    await julie.page.locator('#viewer-rang', { hasText: `${i} / 15` }).waitFor({ timeout: 10_000 });
  }
  banc.tolerer(julie, /Failed to load resource|net::/);
});
