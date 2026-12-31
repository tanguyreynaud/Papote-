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
  return { paul, emma, jean };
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

test('Sans réseau, passé chez Mamie Emma : ni la conversation, ni les photos, ni les rappels de Papi Jean', async () => {
  const { paul, jean } = await deuxFamilles();
  banc.tolerer(paul, RESEAU);
  const quand = s.FieldValue.serverTimestamp();
  await s.db.collection(`families/${jean}/posts`).add({ type: 'message', text: 'Conversation de Papi', authorUid: 'x', authorName: 'Luc', createdAt: quand, seenAt: null });
  await s.db.collection(`families/${jean}/reminders`).add({ title: 'Cachet de Papi', kind: 'autre', repeat: 'daily', time: '09:00', days: [], avanceMin: 15, finLe: null, createdBy: 'Luc', createdAt: quand, lastAck: null });
  const page = async (nom) => { await g.ouvrirTuile(paul, nom); };
  await page('messages');
  await paul.page.locator('#messages', { hasText: 'Conversation de Papi' }).waitFor();
  await g.retourAccueil(paul);
  await page('photos');
  await paul.page.locator('#photos li').first().waitFor();
  await g.retourAccueil(paul);
  await page('agenda');
  await paul.page.locator('#reminders', { hasText: 'Cachet de Papi' }).waitFor();
  await g.retourAccueil(paul);
  await g.reseau(paul, true);
  await changer(paul, 'Mamie Emma');
  await page('messages');
  assert.doesNotMatch(await paul.page.locator('#messages').innerText(), /Papi/);
  await g.retourAccueil(paul);
  await page('photos');
  assert.doesNotMatch(await paul.page.locator('#photos').innerText(), /Paul/);
  await g.retourAccueil(paul);
  await page('agenda');
  assert.doesNotMatch(await paul.page.locator('#reminders').innerText(), /Papi/);
});

test('Photo pour Papi Jean encore en route quand on passe chez Mamie Emma : « envoyée à Papi Jean », et elle est chez lui', async () => {
  const { paul, emma, jean } = await deuxFamilles();
  const st = banc.hote('FIREBASE_STORAGE_EMULATOR_HOST');
  const lent = banc.retenue();
  let tenues = 0;
  await paul.page.route((u) => Number(u.port) === st.p, async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    tenues++;
    return lent.tenir(route);
  });
  await g.ouvrirTuile(paul, 'photos');
  await paul.page.click('.fab[data-add="photo"]');
  await paul.page.setInputFiles('#in-photo-gallery', await g.photo({ texte: 'Papi' }));
  await paul.page.locator('#previews img').first().waitFor();
  await paul.page.locator('#btn-send:not([disabled])').waitFor();
  await paul.page.fill('#post-text', 'Pour Papi');
  await paul.page.click('#btn-send');
  await g.attendreBase(() => tenues > 0, 'transfert commencé');
  await paul.page.locator('#post-close').click();
  await paul.page.locator('#sheet-post').waitFor({ state: 'hidden' });
  await g.retourAccueil(paul);
  await changer(paul, 'Mamie Emma');
  lent.lacher();
  await g.toast(paul, 'Photo envoyée à Papi Jean');
  // L'essai d'installation y a déjà laissé « Bonjour Mamie » : on suit la légende de celle-ci.
  const chez = async (fid) => (await g.liste(`families/${fid}/posts`)).filter((p) => p.text === 'Pour Papi').length;
  await g.attendreBase(async () => await chez(jean) === 1, 'photo chez Papi Jean');
  assert.strictEqual(await chez(emma), 0);
});
