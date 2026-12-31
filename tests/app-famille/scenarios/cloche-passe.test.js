// La cloche, passe du 31/12 : jamais « Rien de nouveau » tant que la liste n'est pas arrivée, un appel manqué caché sous
// les 5 lignes est annoncé par le bouton, un SOS réglé dit par qui, un anniversaire touché s'éclaire.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;
banc.brancher();
const HEURE = 3600e3;

test('la cloche : attente, nouvelles sous les 5 lignes, SOS réglé, anniversaire', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  const fam = s.db.doc(`families/${fid}`);
  const le = (h) => s.Timestamp.fromMillis(Date.now() - h * HEURE);
  const moi = (await fam.collection('members').get()).docs.find((d) => d.data().name === 'Julie');
  await moi.ref.update({ joinedAt: le(200) });

  // Famille sans envoi ni appel : le serveur le confirme, « Rien de nouveau » ou l'arrivée, sans points d'attente.
  await g.rechargerAccueil(julie);
  await p.click('#btn-bell');
  await g.attendreVue(julie, 'view-notifs');
  await p.waitForFunction(() => !document.querySelector('#notifs-more.attend'), null, { timeout: 15_000 });
  await g.retourAccueil(julie);

  // Un SOS d'hier auquel Paul a répondu, un appel manqué, puis 6 messages de Paul par-dessus.
  await fam.collection('calls').doc('sos').set({ state: 'ended', callerUid: tab.tabletUid, callerName: 'Mamie Emma', calleeName: 'SOS', answer: { uid: 'paul', name: 'Paul' }, createdAt: le(26), endedAt: le(26) });
  await fam.collection('calls').doc('manque').set({ state: 'missed', callerUid: tab.tabletUid, callerName: 'Mamie Emma', calleeUid: moi.id, calleeName: 'Julie', createdAt: le(1), endedAt: le(1) });
  for (let i = 0; i < 6; i++) await fam.collection('posts').doc(`m${i}`).set({ type: 'message', text: `Message ${i}`, authorUid: 'paul', authorName: 'Paul', createdAt: le(0.5) });
  await fam.collection('birthdays').doc('leo').set({ name: 'Léo', day: 2, month: 11, createdBy: 'Paul', auteur: 'paul', createdAt: le(20) });
  await moi.ref.update({ notifsVues: le(100) });
  await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('papote.notifs')) localStorage.removeItem(k); });
  await g.rechargerAccueil(julie);
  await p.waitForFunction(() => document.getElementById('nav-badge').textContent === '8', null, { timeout: 15_000 });
  await p.click('#btn-bell');
  await g.attendreVue(julie, 'view-notifs');
  assert.strictEqual(await p.locator('#notifs-plus').innerText(), 'Voir les 3 autres nouvelles');
  await p.click('#notifs-plus');
  await p.locator('#notifs li', { hasText: 'Appel manqué de Mamie Emma' }).waitFor();
  assert.strictEqual(await p.locator('#notifs-plus').textContent(), 'Voir les plus anciennes');

  await p.locator('#notifs li', { hasText: 'a appuyé sur SOS : Paul a répondu' }).click();
  const f = p.locator('.dialog-sos');
  await f.waitFor();
  const texte = await f.innerText();
  assert.match(texte, /Paul a répondu/);
  assert.doesNotMatch(texte, /n'a pu répondre/);
  await f.getByRole('button', { name: 'OK' }).click();
  await f.waitFor({ state: 'detached' });

  await p.locator('#notifs li', { hasText: 'Paul a ajouté l\'anniversaire de Léo' }).click();
  await p.locator('#birthdays li.eclaire-notif[data-anniv="leo"]').waitFor({ timeout: 4000 });
});

test('la cloche ouverte avant la réponse du serveur : des points, pas « Rien de nouveau »', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await p.evaluate(async () => {
    const { startNotifs, stopNotifs } = await import('./js/notifs.js');
    stopNotifs();
    window.__essaiNotifs = startNotifs;
  });
  // Une autre famille, illisible : rien n'arrive jamais. L'attente se voit, la page ne dit pas qu'il n'y a rien.
  await p.evaluate(() => window.__essaiNotifs({ fid: 'jamais', uid: 'x', family: { name: 'Mamie Emma' }, member: {} }));
  await p.evaluate(async () => (await import('./js/notifs.js')).setNotifMembers([]));
  assert.deepStrictEqual(await p.evaluate(() => [document.getElementById('notifs-empty').hidden, document.getElementById('notifs-more').classList.contains('attend')]), [true, true]);
});
