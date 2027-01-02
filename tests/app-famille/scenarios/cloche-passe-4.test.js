// La cloche, 4e passe (1er janvier) : toucher un SOS d'avant montre ce SOS-là, même juste après un autre ; un nouveau SOS
// prend sa place. Une photo arrivée appli derrière, puis vue dans Photos, n'est plus annoncée.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;
banc.brancher();
const HEURE = 3600e3;
const le = (h) => s.Timestamp.fromMillis(Date.now() - h * HEURE);

async function depart() {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const fam = s.db.doc(`families/${fid}`);
  const moi = (await fam.collection('members').get()).docs.find((d) => d.data().name === 'Julie');
  await moi.ref.update({ joinedAt: le(900) });
  return { julie, p: julie.page, fam, tab };
}
const fenetre = (p, motif) => p.waitForFunction((m) => [...document.querySelectorAll('.dialog-sos')].some((x) => new RegExp(m).test(x.innerText)), motif, { timeout: 8_000 });

test('un SOS d\'avant touché dans la cloche : le sien, pas le dernier ; un nouveau SOS passe devant', async () => {
  const { julie, p, fam, tab } = await depart();
  const tablette = fam.collection('members').doc(tab.tabletUid);
  const appel = (id, h, calleeName, plus = {}) => fam.collection('calls').doc(id).set({ state: 'missed', callerUid: tab.callsUid, callerName: 'Mamie Emma', calleeUid: null, calleeName, answer: null, createdAt: le(h), endedAt: le(h), ...plus });
  await appel('p', 50, 'SOS', { state: 'ended', answer: { uid: 'paul', name: 'Paul' } });
  await appel('h1', 26, 'SOS');
  await appel('h2', 25.99, 'SOS 2');
  await appel('r', 0.2, 'SOS', { state: 'ended' });
  await tablette.update({ sos: { debut: Date.now() - 0.2 * HEURE, fin: 'arrete', uid: '', nom: '' } });
  await p.click('#btn-bell');
  await g.attendreVue(julie, 'view-notifs');
  const ligne = (texte) => p.locator('#notifs li.n-sos', { hasText: texte });

  // Avant : « Mamie Emma a arrêté le SOS », celui d'il y a 12 minutes. La fiche qui change ne l'y fait pas revenir.
  await ligne('Paul a répondu').click();
  await fenetre(p, 'Paul a répondu');
  await tablette.update({ batterie: 55 });
  await p.waitForTimeout(800);
  assert.match(await p.locator('.dialog-sos').innerText(), /Paul a répondu/);
  await p.locator('.dialog-sos').getByRole('button', { name: 'OK' }).click();
  await p.locator('.dialog-sos').waitFor({ state: 'detached' });

  // Le dernier reste le sien.
  await ligne('arrêté sur la tablette').click();
  await fenetre(p, 'a arrêté le SOS');
  await p.locator('.dialog-sos').getByRole('button', { name: 'OK' }).click();
  await p.locator('.dialog-sos').waitFor({ state: 'detached' });

  await ligne('personne n\'a pu répondre').click();
  await fenetre(p, 'Personne n.a pu répondre');
  // Mamie appuie de nouveau pendant qu'on lit l'ancien : le nouveau, tout de suite, et une seule fenêtre.
  await tablette.update({ sos: { debut: Date.now(), fin: '', uid: '', nom: '' } });
  await fenetre(p, 'La tablette prévient la famille');
  await p.waitForTimeout(600);
  assert.strictEqual(await p.locator('.dialog-sos').count(), 1);
  await p.locator('.dialog-sos').getByRole('button', { name: 'Je m\'en occupe' }).waitFor();
});

test('photo arrivée appli derrière, vue dans Photos au retour : plus sur la cloche', async () => {
  const { julie, p, fam } = await depart();
  await g.ouvrirTuile(julie, 'photos');
  const ecran = (etat) => p.evaluate((v) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
    document.dispatchEvent(new Event('visibilitychange'));
  }, etat);
  await ecran('hidden');
  await fam.collection('posts').doc('x').set({ type: 'photo', url: 'icons/badge-96.png', text: 'Hop', authorUid: 'paul', authorName: 'Paul', createdAt: s.Timestamp.now() });
  await p.waitForFunction(() => document.getElementById('nav-badge').textContent === '1', null, { timeout: 8_000 });
  await ecran('visible');
  await p.locator('#photos li[data-post=x]').waitFor();
  await g.retourAccueil(julie);
  assert.strictEqual(await p.locator('#nav-badge').isHidden(), true);
});
