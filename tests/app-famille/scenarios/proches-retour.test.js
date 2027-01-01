// Première connexion des autres proches, 3e passe (01/01) : réseau perdu au moment de rejoindre, famille complète ou
// invitation annulée, invitation reçue pendant « Rejoindre une famille », deux demandes, un deuxième compte.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();
const { s } = banc;

const famille = async (fid, code, nom, plus = {}) => {
  await s.db.doc(`families/${fid}`).set({ name: nom, code, createdBy: 'x', ...plus });
  await s.db.doc(`invites/${code}`).set({ fid, createdBy: 'x' });
};
const inviter = (fid, email, nom) => s.db.doc(`families/${fid}/invitations/${email}`).set({
  email, fid, familyName: nom, invitedBy: 'Zoé', createdAt: s.FieldValue.serverTimestamp(),
});
// Ailleurs un moment (la boîte mail), puis de retour sur l'appli.
const revenir = (t) => t.page.evaluate(() => {
  for (const v of ['hidden', 'visible']) {
    Object.defineProperty(document, 'visibilityState', { value: v, configurable: true });
    Object.defineProperty(document, 'hidden', { value: v === 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }
});
const rejoindre = (t) => t.page.click('#form-join button[type=submit]');

test('Réseau perdu en touchant « Rejoindre » : dit, la flèche ramène, aucune demande ne part plus tard toute seule', async () => {
  await famille('fa1', 'AAAA2222', 'Papi Louis');
  await famille('fa2', 'AAAA3333', 'Mamie Emma');
  const k = await banc.telephone('Kevin');
  await g.inscrire(k, 'kevin@exemple.fr', 'Kevin', { genre: 'homme', suite: '?code=AAAA2222&pour=Papi%20Louis' });
  await g.attendreVue(k, 'view-join');
  await rejoindre(k);
  await g.attendreVue(k, 'view-pending');
  await k.page.goto(`${banc.origine}/?code=AAAA3333&pour=Mamie%20Emma`);
  await g.attendreVue(k, 'view-join');
  await k.page.waitForTimeout(600);
  await g.reseau(k, true);
  await rejoindre(k);
  await k.page.locator('#join-error', { hasText: 'Vérifiez la connexion internet' }).waitFor({ timeout: 13_000 });
  await k.page.click('#btn-join-back');
  await g.attendreVue(k, 'view-pending');
  await g.reseau(k, false);
  await k.page.waitForTimeout(4000);
  assert.strictEqual((await g.liste('families/fa2/members')).length, 0, 'demande abandonnée : rien ne part');
  banc.tolerer(k, /PasDeReseauError|offline/);
});

test('Famille complète, invitation annulée : la vraie raison, pas la connexion', async () => {
  await famille('fb1', 'BBBB2222', 'Mamie Emma', { nbProches: 30 });
  const k = await banc.telephone('Kevin');
  await g.inscrire(k, 'kevin2@exemple.fr', 'Kevin', { genre: 'homme', suite: '?code=BBBB2222&pour=Mamie%20Emma' });
  await g.attendreVue(k, 'view-join');
  await rejoindre(k);
  await k.page.locator('#join-error', { hasText: 'La famille est peut-être complète' }).waitFor();
  await inviter('fb1', 'kevin2@exemple.fr', 'Mamie Emma');
  await k.page.goto(`${banc.origine}/`);
  await g.attendreVue(k, 'view-invited');
  await s.db.doc('families/fb1/invitations/kevin2@exemple.fr').delete();
  await k.page.click('#invited-rejoindre');
  await k.page.locator('#invited-error', { hasText: 'Demandez à Zoé de vous en envoyer une autre' }).waitFor();
  banc.tolerer(k, /PERMISSION_DENIED|evaluation error/);
});

test('Invitation reçue pendant « Rejoindre une famille » : là au retour sur l\'appli ; un code en train d\'être tapé reste ; « Plus tard » ne vaut pas pour le compte suivant', async () => {
  await famille('fc1', 'CCCC2222', 'Mamie Emma');
  const k = await banc.telephone('Kevin');
  await g.inscrire(k, 'kevin3@exemple.fr', 'Kevin', { genre: 'homme' });
  await g.attendreVue(k, 'view-join');
  await revenir(k);
  await k.page.waitForTimeout(1500);
  await g.attendreVue(k, 'view-join'); // rien de nouveau : rien ne bouge
  await inviter('fc1', 'kevin3@exemple.fr', 'Mamie Emma');
  await k.page.fill('#join-code', 'ABCD');
  await revenir(k);
  await k.page.waitForTimeout(1500);
  assert.strictEqual(await k.page.inputValue('#join-code'), 'ABCD');
  await g.attendreVue(k, 'view-join');
  await k.page.fill('#join-code', '');
  await revenir(k);
  await g.attendreVue(k, 'view-invited');

  await k.page.waitForTimeout(600);
  await k.page.click('#btn-skip-invites');
  await g.attendreVue(k, 'view-join');
  await revenir(k);
  await k.page.waitForTimeout(1500);
  await g.attendreVue(k, 'view-join'); // « Plus tard » reste dit
  await k.page.click('#join-logout');
  await g.repondre(k, 'Se déconnecter');
  await g.attendreVue(k, 'view-login');
  assert.strictEqual(await k.page.evaluate(() => localStorage.getItem('papote.fid')), null);
  // Même page, sans rechargement : le lien ouvert dans un autre onglet connecte aussi celui-ci.
  await inviter('fc1', 'lea@exemple.fr', 'Mamie Emma');
  await k.page.fill('#login-email', 'lea@exemple.fr');
  await k.page.click('#btn-email');
  await k.page.locator('#email-sent').waitFor({ state: 'visible' });
  const mails = await g.attendreBase(async () => { const l = await g.codesEmail('lea@exemple.fr'); return l.length && l; }, 'e-mail de Léa');
  const onglet = await k.context.newPage();
  await onglet.goto(g.adresseDuLienMail(mails[mails.length - 1]));
  await g.attendreVue(k, 'view-moi');
  await onglet.close();
  await g.remplirMoi(k, { prenom: 'Léa' });
  await g.attendreVue(k, 'view-invited');
});

test('Deux demandes, la première acceptée : sa famille s\'ouvre au retour ; une demande ailleurs ne change pas la famille ouverte', async () => {
  await famille('fd1', 'DDDD2222', 'Alpha');
  await famille('fd2', 'DDDD3333', 'Beta');
  const k = await banc.telephone('Kevin');
  await g.inscrire(k, 'kevin4@exemple.fr', 'Kevin', { genre: 'homme', suite: '?code=DDDD3333&pour=Beta' });
  await g.attendreVue(k, 'view-join');
  await rejoindre(k);
  await g.attendreVue(k, 'view-pending');
  await k.page.waitForTimeout(600);
  await k.page.click('.pending-sortie');
  await g.attendreVue(k, 'view-join');
  await k.page.waitForTimeout(600);
  await k.page.fill('#join-code', 'DDDD2222');
  await rejoindre(k);
  await g.attendreVue(k, 'view-pending');
  const [{ id }] = await g.liste('families/fd2/members');
  await s.db.doc(`families/fd2/members/${id}`).update({ status: 'active' });
  await k.page.waitForTimeout(600);
  await revenir(k);
  await k.page.waitForFunction(() => localStorage.getItem('papote.fid') === 'fd2');
  await g.attendreVue(k, 'view-sans-abo');

  // Membre d'Alpha et de Beta, Beta ouverte : demander Gamma laisse Beta à l'écran (avant : Alpha, la première).
  await s.db.doc(`families/fd1/members/${id}`).update({ status: 'active' });
  await famille('fd3', 'DDDD4444', 'Gamma');
  await k.page.goto(`${banc.origine}/?code=DDDD4444&pour=Gamma`);
  await g.attendreVue(k, 'view-join');
  await k.page.waitForTimeout(600);
  await rejoindre(k);
  await k.page.locator('.dialog-back', { hasText: 'Demande envoyée' }).waitFor();
  assert.strictEqual(await k.page.evaluate(() => localStorage.getItem('papote.fid')), 'fd2');
});
