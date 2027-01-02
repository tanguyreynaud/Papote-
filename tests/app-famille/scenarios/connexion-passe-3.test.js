// 3e passe connexion et première ouverture (01/01) : réseau lent ou coupé au mauvais moment, deuxième fenêtre ouverte.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();
const { s } = banc;
const RESEAU = /PasDeReseauError|ERR_INTERNET_DISCONNECTED|ERR_FAILED|Could not reach Cloud Firestore|WebChannelConnection|net::|hors ligne|Failed to fetch|Load failed|offline|unavailable|Familles|Entrée dans l'appli|FirebaseError: internal|FirebaseError: network|network-request-failed/i;

const FAM = 'fam-passe3';
/** Une famille sur le serveur, et l'invitation par e-mail de cette adresse. */
async function famille(email, fid = FAM) {
  await s.db.doc(`families/${fid}`).set({ name: 'Mamie Emma', code: 'EMMA2345', createdBy: 'u-julie', rev: 1, abonnement: { statut: 'actif' } });
  await s.db.doc(`families/${fid}/members/u-julie`).set({ name: 'Julie', role: 'famille', uid: 'u-julie', email: 'julie@exemple.fr', status: 'active' });
  await s.db.doc('invites/EMMA2345').set({ fid, createdBy: 'u-julie' });
  if (email) await s.db.doc(`families/${fid}/invitations/${email}`).set({ email, fid, familyName: 'Mamie Emma', invitedBy: 'Julie', createdAt: s.Timestamp.now() });
}

test('Numéro corrigé pendant que le premier SMS part : le code part au bon numéro', async () => {
  await famille('paul.p3@exemple.fr');
  const paul = await banc.telephone('Paul');
  await g.ouvrir(paul);
  await g.seConnecter(paul, 'paul.p3@exemple.fr');
  await g.moiPage(paul, 'prenom');
  const p = paul.page;
  let premier = true;
  await p.route('**/demanderCodeTelephone', async (r) => { if (premier && r.request().method() === 'POST') { premier = false; await new Promise((ok) => setTimeout(ok, 4000)); } await r.continue(); });
  await p.fill('#moi-prenom', 'Paul');
  await p.click('#moi-suite');
  await p.waitForTimeout(600);
  await p.click('#moi-sans');
  await g.moiPage(paul, 'tel');
  await p.fill('#moi-tel', '0611111111');
  await p.click('#moi-suite');
  await g.attendreVue(paul, 'view-moi-tel');
  await p.waitForTimeout(600);
  await p.click('#moi-code-retour');
  await g.moiPage(paul, 'tel');
  await p.fill('#moi-tel', '0622222222');
  await p.click('#moi-suite');
  await g.attendreVue(paul, 'view-moi-tel');
  assert.match(await p.locator('#moi-tel-numero').innerText(), /06 22 22 22 22/);
  await p.waitForTimeout(6500);
  const demandes = banc.appels.filter((a) => a.nom === 'demanderCodeTelephone');
  assert.deepStrictEqual(demandes.map((d) => d.data.tel), ['06 11 11 11 11', '06 22 22 22 22']);
  assert.strictEqual((await s.db.doc(`codesTel/${demandes[0].uid}`).get()).get('tel'), '0622222222');
  assert.match(await p.locator('#moi-code-renvoyer').innerText(), /^Renvoyer \(\d+ s\)$/);
  await p.fill('#moi-code', await g.codeEnvoye('0622222222'));
  await g.moiPage(paul, 'anniv');
});

test('Invité par e-mail, réseau coupé pendant « Vos informations » : jamais « Entrez le code famille »', async () => {
  await famille('lea.p3@exemple.fr');
  const lea = await banc.telephone('Léa');
  banc.tolerer(lea, RESEAU);
  await g.ouvrir(lea);
  await g.seConnecter(lea, 'lea.p3@exemple.fr');
  await g.moiPage(lea, 'prenom');
  const p = lea.page;
  await p.fill('#moi-prenom', 'Léa');
  await p.click('#moi-suite');
  await p.waitForTimeout(600);
  await p.click('#moi-sans');
  await p.waitForTimeout(600);
  await p.click('#moi-sans');
  await g.repondre(lea, 'Continuer');
  await g.moiPage(lea, 'anniv');
  await g.reseau(lea, true);
  await p.evaluate(() => { for (const [id, v] of [['moi-jour', '12'], ['moi-mois', '5'], ['moi-annee', '1985']]) { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); } });
  await p.click('#moi-suite');
  await g.attendreVue(lea, 'view-invited', 40_000);
  await g.reseau(lea, false);
  await p.waitForTimeout(600);
  await p.click('#invited-rejoindre');
  await g.attendreVue(lea, 'view-home');
});

test('« Vos informations » finies dans l\'autre onglet : celui-ci ne les redemande pas', async () => {
  await famille('zoe.p3@exemple.fr');
  const zoe = await banc.telephone('Zoé');
  await g.ouvrir(zoe);
  await g.seConnecter(zoe, 'zoe.p3@exemple.fr');
  await g.moiPage(zoe, 'prenom');
  const premier = zoe.page;
  zoe.page = await zoe.context.newPage();
  await g.ouvrir(zoe);
  await g.remplirMoi(zoe, { prenom: 'Zoé', sansPhoto: true });
  await g.attendreVue(zoe, 'view-invited');
  await zoe.page.click('#invited-rejoindre');
  await g.attendreVue(zoe, 'view-home');
  await zoe.page.close();
  zoe.page = premier;
  await premier.bringToFront();
  await premier.waitForTimeout(3000);
  await g.attendreVue(zoe, 'view-home');
});

test('Lien de l\'e-mail d\'Anne touché sur un téléphone connecté au compte de Marc : c\'est dit, et le lien marche encore', async () => {
  await famille('anne.p3@exemple.fr');
  const marc = await banc.telephone('Marc');
  await g.ouvrir(marc);
  await g.seConnecter(marc, 'marc.p3@exemple.fr');
  await g.moiPage(marc, 'prenom');
  const anne = await banc.telephone('Anne');
  await g.ouvrir(anne, '?code=EMMA2345&pour=Mamie%20Emma&email=anne.p3%40exemple.fr');
  await g.attendreVue(anne, 'view-login');
  await anne.page.click('#btn-email');
  await anne.page.locator('#email-sent').waitFor();
  const lien = g.adresseDuLienMail((await g.codesEmail('anne.p3@exemple.fr')).pop());
  await marc.page.goto(lien);
  const texte = await g.texteFenetre(marc);
  assert.match(texte, /déjà connecté avec marc\.p3@exemple\.fr/);
  assert.match(texte, /Pour entrer avec anne\.p3@exemple\.fr, déconnectez-vous/);
  await marc.page.waitForTimeout(700);
  if (process.env.IMG) await marc.page.screenshot({ path: `${process.env.IMG}/autre-compte.png` });
  await g.repondre(marc, 'OK');
  await g.moiPage(marc, 'prenom');
  await marc.page.waitForTimeout(600);
  await marc.page.click('#moi-compte [data-action=logout]');
  await g.repondre(marc, 'Se déconnecter');
  await g.attendreVue(marc, 'view-login');
  await marc.page.goto(lien);
  await marc.page.click('#link-entrer');
  await g.moiPage(marc, 'prenom');
  assert.strictEqual(await marc.page.evaluate(() => import('./js/firebase.js').then((m) => m.auth.currentUser.email)), 'anne.p3@exemple.fr');
});

test('« Se connecter » et « Rejoindre » touchés réseau coupé : c\'est dit, et le même bouton marche au retour', async () => {
  await famille();
  const ines = await banc.telephone('Inès');
  banc.tolerer(ines, RESEAU);
  await g.ouvrir(ines, '?code=EMMA2345&pour=Mamie%20Emma&email=ines.p3%40exemple.fr');
  await g.attendreVue(ines, 'view-login');
  await ines.page.click('#btn-email');
  await ines.page.locator('#email-sent').waitFor();
  const lien = g.adresseDuLienMail((await g.codesEmail('ines.p3@exemple.fr')).pop());
  // Ouvert dans un autre navigateur que celui de la demande.
  const safari = await banc.telephone('Inès, autre navigateur');
  const p = safari.page;
  await p.goto(lien);
  await p.locator('#link-direct').waitFor();
  await g.reseau(safari, true);
  await p.click('#link-entrer');
  await p.locator('#link-error', { hasText: 'Vérifiez la connexion internet' }).waitFor();
  await p.waitForTimeout(700);
  if (process.env.IMG) await p.screenshot({ path: `${process.env.IMG}/lien-coupe.png` });
  await g.reseau(safari, false);
  await p.click('#link-entrer');
  await g.remplirMoi(safari, { prenom: 'Inès', sansPhoto: true });
  await g.attendreVue(safari, 'view-join');
  // Code déjà lu sur ce téléphone (proche qui a une autre famille ou une demande en attente) : seule l'écriture échoue.
  await p.evaluate(() => import('./js/firebase.js').then((m) => m.familleDuCode('EMMA2345')));
  await g.reseau(safari, true);
  await p.click('#form-join button[type=submit]');
  await p.locator('#join-error', { hasText: 'Vérifiez la connexion internet' }).waitFor({ timeout: 25_000 });
  assert.ok(await p.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), 'le bouton du bas reste à l\'écran sous « Pas de connexion »');
  await p.waitForTimeout(700);
  if (process.env.IMG) await p.screenshot({ path: `${process.env.IMG}/rejoindre-coupe.png` });
  await g.reseau(safari, false);
  await p.click('#form-join button[type=submit]');
  await g.attendreVue(safari, 'view-pending');
  const fiches = (await g.liste(`families/${FAM}/members`)).filter((m) => m.email === 'ines.p3@exemple.fr');
  assert.deepStrictEqual(fiches.map((m) => m.status), ['pending']);
  banc.tolerer(safari, RESEAU);
});
