// Écran Messages, 3e passe (01/01) : changer de famille ne garde ni le texte commencé ni les messages de l'autre ; un
// message en attente supprimé ne part pas ; journée pleine : le message refusé est dit, jamais perdu sans un mot.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

const RESEAU = /ERR_|net::|WebChannel|Could not reach|mis en attente|nouvel essai|permission|PERMISSION|insufficient|Envoi gardé/i;
const ecrits = async (fid) => (await g.liste(`families/${fid}/posts`)).filter((p) => p.type === 'message');
const textes = async (fid) => (await ecrits(fid)).map((m) => m.text).sort();
const poser = (fid, id, text) => banc.s.db.doc(`families/${fid}/posts/${id}`).set({ type: 'message', text, authorUid: 'u-lea', authorName: 'Léa',
  createdAt: banc.s.Timestamp.fromMillis(Date.now() - 600_000), seenAt: null, hearts: 0 });
// Les écritures du téléphone attendent (réseau très lent), jusqu'à lacher().
async function ecrituresLentes(t) {
  let lent = true;
  const retenues = [];
  await t.context.route(/\/google\.firestore\.v1\.Firestore\/Write/, (route) => { if (lent) retenues.push(route); else route.fallback(); });
  return () => { lent = false; for (const r of retenues) r.fallback().catch(() => {}); };
}
const pleine = (fid) => banc.s.db.doc(`families/${fid}/compteurs/jour`).set({ bloqueJusqua: banc.s.Timestamp.fromMillis(Date.now() + 3600_000) }, { merge: true });
const fenetre = (t) => t.page.locator('.dialog-back:not(.closing) .dialog');

const lienDe = (code, pour) => `?code=${code}&pour=${encodeURIComponent(pour)}`;
async function changer(t, nom) {
  await t.page.click('#family-switch');
  await fenetre(t).locator('.famille-carte', { hasText: nom }).waitFor();
  await g.repondre(t, nom);
  await t.page.locator('#family-switch', { hasText: `Pour ${nom}` }).waitFor();
  await g.attendreVue(t, 'view-home');
}

/** Paul a sa famille (Papi Jean) et vient d'entrer dans celle de Julie (Mamie Emma), ouverte. */
async function paulDansDeuxFamilles() {
  const julie = await banc.telephone('Julie');
  const { fid: emma } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  const { fid: jean } = await g.familleInstallee(paul, { email: 'paul@exemple.fr', prenom: 'Paul', nom: 'Papi Jean', genre: 'homme' });
  const { code } = await g.lire(`families/${emma}`);
  await g.ouvrir(paul, lienDe(code, 'Mamie Emma'));
  await g.attendreVue(paul, 'view-join');
  await paul.page.click('#form-join button[type=submit]');
  await g.repondre(paul, 'OK');
  await g.attendreVue(paul, 'view-home');
  await g.ouvrirCarte(julie, '#badges-liste > .join-card:has-text("Paul")');
  await g.repondre(julie, 'Accepter');
  await g.attendreBase(async () => (await g.liste(`families/${emma}/members`)).find((m) => m.email === 'paul@exemple.fr')?.status === 'active', 'Paul accepté');
  await g.ouvrir(paul, lienDe(code, 'Mamie Emma'));
  await g.attendreVue(paul, 'view-home');
  await g.fermerAccueil(paul);
  banc.tolerer(paul, RESEAU);
  await paul.page.locator('#family-switch', { hasText: 'Pour Mamie Emma' }).waitFor();
  return { paul, emma, jean };
}

test('Deux familles : le message commencé pour Mamie Emma et ses messages ne suivent pas chez Papi Jean', async () => {
  const { paul, emma, jean } = await paulDansDeuxFamilles();
  await poser(emma, 'e1', 'Bravo Mamie pour ton gâteau');
  const p = paul.page;
  await g.ouvrirTuile(paul, 'messages');
  await p.locator('#messages li.msg', { hasText: 'Bravo Mamie' }).waitFor();
  await p.fill('#message-text', 'Mamie, on arrive samedi');
  await g.retourAccueil(paul);

  await changer(paul, 'Papi Jean');
  await g.reseau(paul, true);
  await g.ouvrirTuile(paul, 'messages');
  await p.waitForTimeout(1500);
  if (process.env.IMAGES) await p.screenshot({ path: `${process.env.IMAGES}/familles.png` });
  assert.deepStrictEqual({ champ: await p.inputValue('#message-text'), liste: await p.locator('#messages li.msg').count() }, { champ: '', liste: 0 }, 'rien d\'Emma chez Papi Jean');
  await g.reseau(paul, false);
  await p.fill('#message-text', 'Salut Papi');
  await p.click('#btn-message');
  await g.attendreBase(async () => (await ecrits(jean)).length === 1, 'parti chez Jean', 60_000);
  await g.retourAccueil(paul);

  await changer(paul, 'Mamie Emma');
  await g.ouvrirTuile(paul, 'messages');
  await p.locator('#messages li.msg', { hasText: 'Bravo Mamie' }).waitFor();
  assert.strictEqual(await p.inputValue('#message-text'), 'Mamie, on arrive samedi', 'le message commencé est retrouvé');
  assert.strictEqual(await p.locator('#messages li.msg', { hasText: 'Salut Papi' }).count(), 0);
});

test('Deux messages en attente, le réseau revient très lent : celui qu\'on supprime ne part pas, l\'autre n\'a qu\'une carte', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  banc.tolerer(julie, RESEAU);
  const p = julie.page;
  await g.ouvrirTuile(julie, 'messages');
  await g.reseau(julie, true);
  for (const texte of ['Le premier', 'À retirer']) {
    await p.fill('#message-text', texte);
    await p.click('#btn-message');
    await p.locator('#messages li.en-route', { hasText: texte }).locator('.bubble-del').waitFor();
  }
  const lacher = await ecrituresLentes(julie);
  await g.reseau(julie, false);
  await p.locator('#messages li.msg[data-post]', { hasText: 'Le premier' }).waitFor({ timeout: 60_000 });
  await g.retourAccueil(julie);
  await g.ouvrirTuile(julie, 'messages');
  await p.waitForTimeout(1500);
  if (process.env.IMAGES) await p.screenshot({ path: `${process.env.IMAGES}/double.png` });
  const cartes = await p.locator('#messages li.msg', { hasText: 'Le premier' }).count();
  await p.locator('#messages li.en-route', { hasText: 'À retirer' }).locator('.bubble-del').click();
  await g.repondre(julie, 'Supprimer');
  await g.faitBref(julie, 'Message supprimé');
  lacher();
  await g.attendreBase(async () => (await ecrits(fid)).length > 0, 'le premier parti', 60_000);
  await p.waitForTimeout(4000);
  assert.deepStrictEqual({ partis: await textes(fid), cartes }, { partis: ['Le premier'], cartes: 1 });
});

test('Journée pleine pendant un envoi très lent : le message refusé est dit, avec son texte', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  banc.tolerer(julie, RESEAU);
  const p = julie.page;
  await g.ouvrirTuile(julie, 'messages');
  await p.waitForTimeout(1500);
  const lacher = await ecrituresLentes(julie);
  await p.fill('#message-text', 'On passe à 15 h');
  await p.click('#btn-message');
  await p.waitForTimeout(13_000); // le serveur muet se dit après 15 s
  await g.toast(julie, 'Envoi en cours, il se termine automatiquement');
  await pleine(fid);
  lacher();
  await fenetre(julie).filter({ hasText: 'On passe à 15 h' }).waitFor({ timeout: 30_000 });
  assert.deepStrictEqual(await textes(fid), []);
});

test('Journée pleine, le message suivant déjà commencé : celui qui est refusé n\'est pas perdu sans un mot', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  banc.tolerer(julie, RESEAU);
  const p = julie.page;
  await g.ouvrirTuile(julie, 'messages');
  await p.waitForTimeout(1500);
  const lacher = await ecrituresLentes(julie);
  await pleine(fid);
  await p.fill('#message-text', 'On passe à 15 h');
  await p.click('#btn-message');
  await p.fill('#message-text', 'Et on apporte');
  lacher();
  await fenetre(julie).filter({ hasText: 'On passe à 15 h' }).waitFor({ timeout: 30_000 });
  assert.strictEqual(await p.inputValue('#message-text'), 'Et on apporte');
});

test('Deux familles, en changer pendant « Envoi… » : chaque message arrive chez la bonne personne, un refus est dit sans toucher l\'autre famille', async () => {
  const { paul, emma, jean } = await paulDansDeuxFamilles();
  const p = paul.page;
  await g.ouvrirTuile(paul, 'messages');
  await p.waitForTimeout(1500);
  let lacher = await ecrituresLentes(paul);
  await p.fill('#message-text', 'Pour Emma');
  await p.click('#btn-message');
  await g.retourAccueil(paul);
  await changer(paul, 'Papi Jean');
  await g.ouvrirTuile(paul, 'messages');
  await p.waitForTimeout(1000);
  assert.strictEqual(await p.locator('#messages li.msg').count(), 0, 'rien d\'Emma chez Jean');
  lacher();
  await g.attendreBase(async () => (await ecrits(emma)).length === 1, 'parti chez Emma', 60_000);
  assert.deepStrictEqual(await textes(jean), []);
  await g.retourAccueil(paul);

  // La journée d'Emma se remplit pendant l'envoi.
  await changer(paul, 'Mamie Emma');
  await g.ouvrirTuile(paul, 'messages');
  await p.waitForTimeout(1500);
  lacher = await ecrituresLentes(paul);
  await pleine(emma);
  await p.fill('#message-text', 'Refusé chez Emma');
  await p.click('#btn-message');
  await g.retourAccueil(paul);
  await changer(paul, 'Papi Jean');
  await g.ouvrirTuile(paul, 'messages');
  lacher();
  await fenetre(paul).filter({ hasText: 'Refusé chez Emma' }).waitFor({ timeout: 30_000 });
  assert.strictEqual(await p.inputValue('#message-text'), '', 'pas dans le champ de Jean');
  assert.strictEqual(await p.locator('#messages-limite').isVisible(), false, 'Jean n\'est pas bloqué');
  assert.deepStrictEqual({ emma: await textes(emma), jean: await textes(jean) }, { emma: ['Pour Emma'], jean: [] });
});
