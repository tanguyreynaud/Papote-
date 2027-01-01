// 4e passe connexion (01/01) : deux fenêtres de Papote sur un téléphone partagé, réseau coupé au mauvais moment.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();
const { s } = banc;
// Écoutes de la base refusées pendant le changement de compte, réseau coupé exprès : attendus.
const PASSAGE = /shutting down|permission|PERMISSION_DENIED|Missing or insufficient|illisible|Familles|Entrée dans l'appli|primary lease|client has already been terminated|unavailable|ERR_FAILED|network-request-failed|Retrait non confirmé|offline|ERR_ABORTED/i;

async function famille(fid, name, email) {
  await s.db.doc(`families/${fid}`).set({ name, code: `CODE${fid.slice(-4).toUpperCase()}`, createdBy: 'u-julie', rev: 1, abonnement: { statut: 'actif' } });
  await s.db.doc(`families/${fid}/members/u-julie`).set({ name: 'Julie', role: 'famille', uid: 'u-julie', email: 'julie@exemple.fr', status: 'active' });
  await s.db.doc(`families/${fid}/invitations/${email}`).set({ email, fid, familyName: name, invitedBy: 'Julie', createdAt: s.Timestamp.now() });
}
const compte = (page) => page.evaluate(() => import('./js/firebase.js').then((m) => m.auth.currentUser?.email || ''));
async function entrer(t, email, prenom) {
  await g.seConnecter(t, email);
  await g.remplirMoi(t, { prenom, sansPhoto: true });
  await g.attendreVue(t, 'view-invited');
  await t.page.click('#invited-rejoindre');
  await g.attendreVue(t, 'view-home');
  await g.fermerAccueil(t);
}
async function sortir(t) {
  await g.ouvrirProfil(t);
  await t.page.click('#view-profile [data-action="logout"]');
  await g.repondre(t, 'Se déconnecter');
  await g.attendreVue(t, 'view-login');
}

test('Marc se déconnecte dans une fenêtre, Anne se connecte : l\'autre fenêtre suit, et un message y part sous le bon nom', async () => {
  await famille('fam-p4-emma', 'Mamie Emma', 'marc.p4@exemple.fr');
  await famille('fam-p4-jean', 'Papi Jean', 'anne.p4@exemple.fr');
  const t = await banc.telephone('Marc puis Anne');
  await g.ouvrir(t);
  await entrer(t, 'marc.p4@exemple.fr', 'Marc');
  const un = t.page;
  const deux = await t.context.newPage();
  t.page = deux;
  await g.ouvrir(t);
  await g.attendreVue(t, 'view-home');
  await sortir(t);
  t.page = un;
  await un.bringToFront();
  await g.attendreVue(t, 'view-login');
  assert.ok(!/Emma|marc\.p4/i.test(await un.evaluate(() => document.body.innerText)), 'rien de Marc à l\'écran');
  t.page = deux;
  await deux.bringToFront();
  await entrer(t, 'anne.p4@exemple.fr', 'Anne');
  t.page = un;
  await un.bringToFront();
  await g.attendreVue(t, 'view-home');
  await un.locator('#family-title', { hasText: 'Pour Papi Jean' }).waitFor();
  if (process.env.IMG) await un.screenshot({ path: `${process.env.IMG}/fenetre-suit.png` });
  await g.ouvrirTuile(t, 'messages');
  await un.fill('#message-text', 'Coucou Papi');
  await un.click('#btn-message');
  await g.attendreBase(async () => (await g.liste('families/fam-p4-jean/posts')).some((p) => p.text === 'Coucou Papi' && p.authorName === 'Anne'), 'message parti au nom d\'Anne');
  assert.strictEqual((await g.liste('families/fam-p4-emma/posts')).length, 0);
  banc.tolerer(t, PASSAGE);
});

test('« Vos informations » de Marc ouvertes dans une fenêtre, Anne se connecte dans l\'autre : Anne n\'entre jamais sous le nom de Marc', async () => {
  await famille('fam-p4-jean', 'Papi Jean', 'anne.p4b@exemple.fr');
  const t = await banc.telephone('Marc puis Anne');
  await g.ouvrir(t);
  await g.seConnecter(t, 'marc.p4b@exemple.fr');
  await g.moiPage(t, 'prenom');
  const un = t.page;
  await un.fill('#moi-prenom', 'Marc');
  const deux = await t.context.newPage();
  t.page = deux;
  await g.ouvrir(t);
  await g.moiPage(t, 'prenom');
  await deux.waitForTimeout(600);
  await deux.click('#moi-compte [data-action=logout]');
  await g.repondre(t, 'Se déconnecter');
  await g.attendreVue(t, 'view-login');
  await g.seConnecter(t, 'anne.p4b@exemple.fr');
  await g.remplirMoi(t, { prenom: 'Anne', sansPhoto: true });
  await g.attendreVue(t, 'view-invited');
  t.page = un;
  await un.bringToFront();
  await g.attendreVue(t, 'view-invited');
  assert.strictEqual(await compte(un), 'anne.p4b@exemple.fr');
  assert.strictEqual(await un.evaluate(() => localStorage.getItem('papote.prenom')), 'Anne');
  await un.waitForTimeout(600);
  if (process.env.IMG) await un.screenshot({ path: `${process.env.IMG}/infos-suivent.png` });
  await un.click('#invited-rejoindre');
  await g.attendreVue(t, 'view-home');
  const fiche = (await g.liste('families/fam-p4-jean/members')).find((m) => m.email === 'anne.p4b@exemple.fr');
  assert.strictEqual(fiche?.name, 'Anne');
  banc.tolerer(t, PASSAGE);
});

test('Le même compte sorti puis revenu dans l\'autre fenêtre : celle-ci répond encore, et un message part', async () => {
  await famille('fam-p4-emma', 'Mamie Emma', 'marc.p4c@exemple.fr');
  const t = await banc.telephone('Marc');
  await g.ouvrir(t);
  await entrer(t, 'marc.p4c@exemple.fr', 'Marc');
  const un = t.page;
  const deux = await t.context.newPage();
  t.page = deux;
  await g.ouvrir(t);
  await g.attendreVue(t, 'view-home');
  await sortir(t);
  await g.seConnecter(t, 'marc.p4c@exemple.fr');
  await g.attendreVue(t, 'view-home');
  t.page = un;
  await un.bringToFront();
  await un.waitForTimeout(2000);
  await g.attendreVue(t, 'view-home');
  await g.ouvrirTuile(t, 'messages');
  await un.fill('#message-text', 'Me revoilà');
  await un.click('#btn-message');
  await g.attendreBase(async () => (await g.liste('families/fam-p4-emma/posts')).some((p) => p.text === 'Me revoilà'), 'message parti');
  banc.tolerer(t, PASSAGE);
});

test('Retirée d\'une famille ouverte dans une fenêtre : l\'autre fenêtre, sur son autre famille, répond encore', async () => {
  await famille('fam-p4-emma', 'Mamie Emma', 'lea.p4@exemple.fr');
  const t = await banc.telephone('Léa');
  await g.ouvrir(t);
  await entrer(t, 'lea.p4@exemple.fr', 'Léa');
  const un = t.page;
  // Deuxième famille, acceptée entre-temps ; ouverte dans une deuxième fenêtre.
  const fiches = await g.liste('families/fam-p4-emma/members');
  const { id, ...moi } = fiches.find((m) => m.email === 'lea.p4@exemple.fr');
  await famille('fam-p4-jean', 'Papi Jean', 'personne@exemple.fr');
  await s.db.doc(`families/fam-p4-jean/members/${moi.uid}`).set(moi);
  const deux = await t.context.newPage();
  t.page = deux;
  await g.ouvrir(t, '?famille=fam-p4-jean');
  await g.attendreVue(t, 'view-home');
  await deux.locator('#family-switch', { hasText: 'Pour Papi Jean' }).waitFor();
  await g.fermerAccueil(t);
  await s.db.doc(`families/fam-p4-emma/members/${moi.uid}`).delete();
  await un.bringToFront();
  await un.locator('.dialog', { hasText: 'Vous ne faites plus partie de la famille de Mamie Emma' }).waitFor();
  await deux.bringToFront();
  await deux.waitForTimeout(3000);
  await g.attendreVue(t, 'view-home');
  await g.ouvrirTuile(t, 'messages');
  await deux.fill('#message-text', 'Toujours là');
  await deux.click('#btn-message');
  await g.attendreBase(async () => (await g.liste('families/fam-p4-jean/posts')).some((p) => p.text === 'Toujours là'), 'message parti');
  banc.tolerer(t, PASSAGE);
});

test('Code par e-mail accepté, réseau coupé juste après : « Valider » connecte au retour, sans nouveau code', async () => {
  const ines = await banc.telephone('Inès', { android: true });
  await ines.context.addInitScript(() => { const ua = `${navigator.userAgent} PapoteAndroid/1`; Object.defineProperty(navigator, 'userAgent', { get: () => ua }); });
  await g.ouvrir(ines);
  await g.attendreVue(ines, 'view-login');
  const p = ines.page;
  await p.fill('#login-email', 'ines.p4@exemple.fr');
  await p.click('#btn-email');
  await g.attendreVue(ines, 'view-code');
  await p.route(/signInWithCustomToken/, (r) => r.abort());
  await p.fill('#login-code', g.codeRecu('ines.p4@exemple.fr'));
  await p.locator('#code-error', { hasText: 'Vérifiez la connexion internet' }).waitFor();
  await p.unroute(/signInWithCustomToken/);
  await p.click('#btn-code');
  await g.moiPage(ines, 'prenom');
  assert.strictEqual(await compte(p), 'ines.p4@exemple.fr');
  banc.tolerer(ines, /network-request-failed|ERR_FAILED/);
});
