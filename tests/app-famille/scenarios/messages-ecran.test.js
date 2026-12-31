// Écran Messages, passe du 31/12 : remonté lire un ancien message, un ❤️ ou un nouveau message ne ramène plus tout en
// bas ; un message en attente de réseau revient dans la liste, avec sa corbeille, quand l'appli est fermée puis rouverte ;
// un message commencé puis repris est lisible en entier dans son champ.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

const ecrits = async (fid) => (await g.liste(`families/${fid}/posts`)).filter((p) => p.type === 'message');

test('Remonté lire un ancien message : un ❤️ ou un nouveau message ne ramène pas tout en bas', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie.haut@exemple.fr', prenom: 'Julie' });
  const { db, Timestamp } = banc.s;
  const poser = (i, texte) => db.doc(`families/${fid}/posts/ancien${i}`).set({ type: 'message', text: texte, authorUid: 'u-paul', authorName: 'Paul',
    createdAt: Timestamp.fromMillis(Date.now() - (20 - i) * 60_000), seenAt: null, hearts: 0 });
  for (let i = 0; i < 14; i++) await poser(i, `Ancien message ${i}`);
  await g.ouvrirTuile(julie, 'messages');
  const p = julie.page;
  await p.locator('#messages li.msg', { hasText: 'Ancien message 13' }).waitFor();
  await p.waitForFunction(() => window.scrollY > 300);
  await p.evaluate(() => window.scrollTo(0, 250));
  await p.waitForTimeout(300);
  await p.locator('#messages li.msg', { hasText: 'Ancien message 5' }).evaluate((li) => li.setAttribute('data-essai', '1'));
  await g.appuiLong(julie, '[data-essai]', 800);
  await p.locator('.reac-barre').getByRole('button', { name: 'Réagir ❤️' }).click();
  await p.locator('#messages li.msg .shot-reac', { hasText: 'Vous' }).waitFor();
  await p.waitForTimeout(500);
  assert.ok(Math.abs(await p.evaluate(() => window.scrollY) - 250) < 60, 'la liste n\'a pas bougé après le ❤️');
  await poser(19, 'Tout nouveau');
  await p.locator('#messages li.msg', { hasText: 'Tout nouveau' }).waitFor();
  await p.waitForTimeout(500);
  assert.ok(Math.abs(await p.evaluate(() => window.scrollY) - 250) < 60, 'ni à l\'arrivée d\'un message');
});

test('Message en attente, appli fermée puis rouverte, le réseau retombe : il est dans la liste, se supprime, l\'autre part une seule fois', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie.attente@exemple.fr', prenom: 'Julie' });
  banc.tolerer(julie, /ERR_INTERNET_DISCONNECTED|ERR_FAILED|Could not reach Cloud Firestore|WebChannelConnection|net::/);
  let p = julie.page;
  await g.reseau(julie, true);
  await g.ouvrirTuile(julie, 'messages');
  for (const texte of ['À garder', 'À retirer']) {
    await p.fill('#message-text', texte);
    await p.click('#btn-message');
    await p.locator('#messages li.en-route', { hasText: texte }).locator('.bubble-del').waitFor();
  }
  assert.strictEqual(await p.locator('#messages li.en-route').count(), 2, 'une seule carte par message');
  // Rouverte avec du réseau, qui retombe aussitôt : l'appli s'ouvre, mais rien ne part tout seul.
  await julie.context.addInitScript(() => { window.__coupe = true; Object.defineProperty(navigator, 'onLine', { get: () => !window.__coupe || document.readyState === 'loading', configurable: true }); });
  await g.fermerAppli(julie);
  await g.reseau(julie, false);
  p = julie.page;
  await p.goto(banc.origine);
  await p.waitForFunction(() => ['view-home', 'view-messages'].some((id) => !document.getElementById(id).hidden), null, { timeout: 30_000 });
  if (await p.locator('#view-home').isVisible()) await g.ouvrirTuile(julie, 'messages');
  await p.locator('#messages li.en-route', { hasText: 'À retirer' }).locator('.bubble-del').click();
  await g.repondre(julie, 'Supprimer');
  await g.faitBref(julie, 'Message supprimé');
  assert.strictEqual(await p.locator('#messages li.en-route').count(), 1, 'reste celui à garder');
  assert.deepStrictEqual(await ecrits(fid), [], 'rien n\'est encore parti');
  await p.evaluate(() => { window.__coupe = false; window.dispatchEvent(new Event('online')); });
  await p.locator('#messages li.msg:not(.en-route)', { hasText: 'À garder' }).waitFor();
  await p.locator('#messages li.en-route').waitFor({ state: 'detached' });
  assert.strictEqual(await p.locator('#messages li.msg', { hasText: 'À garder' }).count(), 1, 'une seule carte');
  await g.attendreBase(async () => (await ecrits(fid)).length > 0, 'message parti');
  assert.deepStrictEqual((await ecrits(fid)).map((x) => x.text), ['À garder']);
});

test('Message commencé, appli rouverte : le texte repris se lit en entier dans son champ', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie.reprise@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await g.ouvrirTuile(julie, 'messages');
  await p.fill('#message-text', 'Coucou Mamie, on est bien rentrés de vacances, les enfants ont adoré la plage. On passe dimanche !');
  await p.waitForTimeout(300);
  await p.reload();
  await g.attendreVue(julie, 'view-messages');
  await p.waitForFunction(() => { const c = document.getElementById('message-text'); return c.value && c.clientHeight >= c.scrollHeight - 4 && c.clientHeight > 60; }, null, { timeout: 5000 });
});
