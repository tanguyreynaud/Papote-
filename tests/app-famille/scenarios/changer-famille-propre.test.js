// Deux familles (2e agent neuf, 31/12) : rien de commencé ou d'affiché pour l'une ne passe chez l'autre.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;
banc.brancher();

const RESEAU = /ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_FAILED|Could not reach Cloud Firestore|WebChannelConnection|net::|internet|hors ligne|Failed to fetch|Load failed|offline|unavailable/i;
const fenetre = (t) => t.page.locator('.dialog-back:not(.closing) .dialog');

/** Paul, responsable de Papi Jean, est aussi un proche de Mamie Emma ; l'appli est ouverte sur Papi Jean. */
async function deuxFamilles() {
  const julie = await banc.telephone('Julie');
  const { fid: emma } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  const { fid: jean } = await g.familleInstallee(paul, { email: 'paul@exemple.fr', prenom: 'Paul', nom: 'Papi Jean', genre: 'homme' });
  const fiche = (await g.liste(`families/${jean}/members`)).find((m) => m.email === 'paul@exemple.fr');
  const { id: uid, ...donnees } = fiche;
  await s.db.doc(`families/${emma}/members/${uid}`).set({ ...donnees, role: 'famille', status: 'active' });
  await g.ouvrir(paul);
  await g.attendreVue(paul, 'view-home');
  await paul.page.locator('#family-switch', { hasText: 'Pour Papi Jean' }).waitFor();
  return { paul };
}
async function changer(t, nom) {
  await t.page.click('#family-switch');
  await fenetre(t).locator('.famille-carte', { hasText: nom }).click();
  await t.page.locator('#family-switch', { hasText: `Pour ${nom}` }).waitFor();
  await g.attendreVue(t, 'view-home');
}

test('Message commencé pour Papi Jean : jamais dans le champ de Mamie Emma, et il attend chez Papi Jean', async () => {
  const { paul } = await deuxFamilles();
  await g.ouvrirTuile(paul, 'messages');
  await paul.page.fill('#message-text', 'Papi, ta fille arrive samedi');
  await g.retourAccueil(paul);
  await changer(paul, 'Mamie Emma');
  await g.ouvrirTuile(paul, 'messages');
  assert.strictEqual(await paul.page.inputValue('#message-text'), '');
  await g.retourAccueil(paul);
  await changer(paul, 'Papi Jean');
  await g.ouvrirTuile(paul, 'messages');
  assert.strictEqual(await paul.page.inputValue('#message-text'), 'Papi, ta fille arrive samedi');
});

test('Message envoyé sans réseau à Papi Jean : sa bulle « En attente » n\'apparaît pas chez Mamie Emma', async () => {
  const { paul } = await deuxFamilles();
  banc.tolerer(paul, RESEAU);
  await changer(paul, 'Mamie Emma'); // les deux familles lues : le téléphone en garde la copie
  await changer(paul, 'Papi Jean');
  await g.reseau(paul, true);
  await g.ouvrirTuile(paul, 'messages');
  await paul.page.fill('#message-text', 'Secret pour Papi');
  await paul.page.click('#btn-message');
  await g.toast(paul, 'Pas de réseau. L\'envoi partira automatiquement');
  await g.retourAccueil(paul);
  await changer(paul, 'Mamie Emma');
  await g.ouvrirTuile(paul, 'messages');
  await paul.page.waitForTimeout(1500);
  assert.doesNotMatch(await paul.page.locator('#messages').innerText(), /Secret pour Papi/);
});
