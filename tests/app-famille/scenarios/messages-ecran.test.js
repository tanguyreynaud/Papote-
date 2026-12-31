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

// 2e passe du 31/12.
test('Un message tout prêt n\'efface pas ce qui est en train d\'être écrit ; réseau lent : le message suivant part sans attendre', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie.prets@exemple.fr', prenom: 'Julie' });
  banc.tolerer(julie, /ERR_|net::|WebChannel|Could not reach|mis en attente/);
  const p = julie.page;
  await g.ouvrirTuile(julie, 'messages');
  await p.fill('#message-text', 'On arrive dimanche');
  await p.locator('.quick-msg', { hasText: 'Je pense à toi' }).click();
  await p.locator('#messages li.msg', { hasText: 'Je pense à toi' }).waitFor();
  assert.strictEqual(await p.inputValue('#message-text'), 'On arrive dimanche');
  // Serveur lent : aucune réponse pour l'instant.
  let lent = true;
  const retenues = [];
  await julie.context.route(/\/google\.firestore\.v1\.Firestore\/Write/, (route) => { if (lent) retenues.push(route); else route.fallback(); });
  await p.click('#btn-message');
  await p.fill('#message-text', 'Avec le dessert');
  await p.click('#btn-message', { timeout: 3000 });
  assert.strictEqual(await p.inputValue('#message-text'), '');
  lent = false;
  for (const r of retenues) r.fallback().catch(() => {});
  await g.attendreBase(async () => (await ecrits(fid)).length === 3, 'les trois messages partis', 60_000);
  assert.deepStrictEqual((await ecrits(fid)).map((m) => m.text).sort(), ['Avec le dessert', 'Je pense à toi', 'On arrive dimanche']);
});

test('Deux fois le même message, le second sans réseau : il reste dans la liste, et lire plus haut ne ramène pas en bas', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie.double@exemple.fr', prenom: 'Julie' });
  banc.tolerer(julie, /ERR_|net::|WebChannel|Could not reach|mis en attente/);
  const { db, Timestamp } = banc.s;
  for (let i = 0; i < 14; i++) {
    await db.doc(`families/${fid}/posts/vieux${i}`).set({ type: 'message', text: `Vieux message ${i}`, authorUid: 'u-paul', authorName: 'Paul',
      createdAt: Timestamp.fromMillis(Date.now() - (20 - i) * 60_000), seenAt: null, hearts: 0 });
  }
  const p = julie.page;
  await g.ouvrirTuile(julie, 'messages');
  await p.locator('#messages li.msg', { hasText: 'Vieux message 13' }).waitFor();
  await p.fill('#message-text', 'Gros bisous');
  await p.click('#btn-message');
  await g.attendreBase(async () => (await ecrits(fid)).length === 15, 'premier parti');
  await p.locator('#messages li.en-route').waitFor({ state: 'detached' });
  await g.reseau(julie, true);
  await p.fill('#message-text', 'Gros bisous');
  await p.click('#btn-message');
  await p.locator('#messages li.en-route .bubble-del').waitFor();
  await p.waitForTimeout(600);
  await p.evaluate(() => window.scrollTo(0, 250));
  await p.waitForTimeout(300);
  await p.locator('#messages li.msg', { hasText: 'Vieux message 5' }).evaluate((li) => li.setAttribute('data-essai', '1'));
  await g.appuiLong(julie, '[data-essai]', 800);
  await p.locator('.reac-barre').waitFor();
  const avant = await p.evaluate(() => window.scrollY); // le geste a pu amener la carte à l'écran
  await p.locator('.reac-barre').getByRole('button', { name: 'Réagir ❤️' }).click();
  await p.locator('#messages li.msg .shot-reac', { hasText: 'Vous' }).waitFor();
  await p.waitForTimeout(500);
  const apres = await p.evaluate(() => window.scrollY);
  // Le bandeau « Pas de connexion » (64 px) peut arriver entre les deux mesures ; le bas de la liste est à plus de 800 px.
  assert.ok(Math.abs(apres - avant) < 120, `la liste n'a pas bougé (${avant} → ${apres})`);
  assert.strictEqual(await p.locator('#messages li.en-route').count(), 1, 'le message en attente est toujours là');
  await g.reseau(julie, false);
  await p.evaluate(() => window.dispatchEvent(new Event('online')));
  await g.attendreBase(async () => (await ecrits(fid)).length === 16, 'second parti', 60_000);
});

test('Appui long sur une carte tout en haut : les emojis et « Copier / Supprimer » ne se couvrent pas', async () => {
  const julie = await banc.telephone('Julie', { largeur: 320, hauteur: 568 });
  const { fid } = await g.familleInstallee(julie, { email: 'julie.menu@exemple.fr', prenom: 'Julie' });
  const { db, Timestamp } = banc.s;
  for (let i = 0; i < 8; i++) {
    await db.doc(`families/${fid}/posts/m${i}`).set({ type: 'message', text: `Message ${i}\ndeuxième ligne\ntroisième ligne`, authorUid: 'u-paul', authorName: 'Paul',
      createdAt: Timestamp.fromMillis(Date.now() - (20 - i) * 60_000), seenAt: null, hearts: 0 });
  }
  const p = julie.page;
  await g.ouvrirTuile(julie, 'messages');
  const carte = p.locator('#messages li.msg', { hasText: 'Message 3' });
  await carte.waitFor();
  await p.waitForTimeout(400);
  await carte.evaluate((li) => { li.setAttribute('data-essai', '1'); window.scrollBy(0, li.getBoundingClientRect().top - 30); });
  await p.waitForTimeout(300);
  await g.appuiLong(julie, '[data-essai]', 800);
  await p.locator('.reac-menu').waitFor();
  await p.waitForTimeout(400);
  const [a, b] = await p.evaluate(() => ['.reac-barre', '.reac-menu'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { haut: r.top, bas: r.bottom }; }));
  assert.ok(a.bas <= b.haut || b.bas <= a.haut, `emojis ${JSON.stringify(a)}, menu ${JSON.stringify(b)}`);
  assert.ok(b.bas <= 568 && a.haut >= 0, 'tout est dans l\'écran');
});
