// La famille, Mon profil, Abonnement, 3e passe du 01/01 : un responsable de deux familles, une notification de l'autre
// famille touchée pendant qu'une question est ouverte, un rôle retiré, deux téléphones pour le même compte.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();
const { s } = banc;
const JULIE = 'julie@exemple.fr';
const PAUL = 'paul@exemple.fr';

// Julie et Paul dans la famille de Mamie Emma ; Julie aussi dans celle de Papi Jean.
async function deuxFamilles({ responsable = true, paul = false } = {}) {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: JULIE, prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === JULIE).id;
  let uidPaul = null;
  if (paul) uidPaul = await g.rejoindre(julie, fid, await banc.telephone('Paul'), { email: PAUL, prenom: 'Paul', verifier: false });
  const fiche = await g.lire(`families/${fid}/members/${uid}`);
  await s.db.doc('families/papi').set({ name: 'Papi Jean', createdBy: responsable ? uid : 'marc', admins: [], code: 'ZZZZYYYY', rev: 1,
    abonnement: { statut: 'actif', formule: 'sim', tablette: 'incluse', stripeCustomerId: 'cus_papi', stripeSubscriptionId: 'sub_papi', finPeriode: new Date(Date.now() + 20 * 864e5) } });
  if (!responsable) await s.db.doc('families/papi/members/marc').set({ name: 'Marc', role: 'famille', status: 'active', uid: 'marc', email: 'marc@exemple.fr' });
  await s.db.doc(`families/papi/members/${uid}`).set({ ...fiche, role: 'famille', status: 'active' });
  return { julie, fid, uid, uidPaul, p: julie.page };
}
const inviter = (fid, email, nom) => s.db.doc(`families/${fid}/invitations/${email}`)
  .set({ email, fid, familyName: nom, invitedBy: 'Julie', createdAt: new Date() });
const ouverteSur = (t, nom) => t.page.locator('#family-title, #family-switch').filter({ visible: true, hasText: `Pour ${nom}` }).first().waitFor();
async function changerPour(t, nom) {
  await t.page.click('#family-switch');
  await t.page.waitForTimeout(600);
  await t.page.locator('.dialog-back:not(.closing) .dialog button', { hasText: nom }).first().click();
  await ouverteSur(t, nom);
}
const toucherNotification = (t, url) => t.page.evaluate((u) => {
  navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'appel-ouvert', url: u } }));
}, url);

test('Invité dans une famille, déjà dans l\'autre : changer de famille n\'efface pas son invitation', async () => {
  const { julie, fid, p } = await deuxFamilles({ paul: true });
  await inviter('papi', PAUL, 'Papi Jean');
  await g.ouvrir(julie, `?famille=${fid}`);
  await ouverteSur(julie, 'Mamie Emma');
  await p.waitForTimeout(1000);
  await changerPour(julie, 'Papi Jean');
  await p.waitForTimeout(2500);
  assert.ok(await g.lire(`families/papi/invitations/${PAUL}`), 'l\'invitation de Paul est toujours là');
});

test('Notification de l\'autre famille touchée pendant « Retirer Paul ? » : la question se ferme, Paul reste dans les deux', async () => {
  const { julie, fid, uidPaul, p } = await deuxFamilles({ paul: true });
  await s.db.doc(`families/papi/members/${uidPaul}`).set({ ...(await g.lire(`families/${fid}/members/${uidPaul}`)), status: 'active' });
  await g.ouvrir(julie, `?famille=${fid}`);
  await ouverteSur(julie, 'Mamie Emma');
  await g.ouvrirFamille(julie);
  await p.click(`#members li[data-uid="${uidPaul}"] .member-more`);
  await g.repondre(julie, 'Retirer de la famille', { suite: true });
  const question = p.locator('.dialog-back:not(.closing) .dialog', { hasText: 'Retirer Paul de la famille' });
  await question.waitFor();
  await p.waitForTimeout(600);
  await toucherNotification(julie, '/?famille=papi&voir=photos');
  await p.waitForTimeout(3000);
  if (await question.count()) { await question.locator('button', { hasText: 'Retirer' }).click({ force: true }); await p.waitForTimeout(2000); }
  assert.ok(await g.lire(`families/papi/members/${uidPaul}`), 'Paul est toujours chez Papi Jean');
  assert.ok(await g.lire(`families/${fid}/members/${uidPaul}`), 'et chez Mamie Emma');
  assert.strictEqual(await question.count(), 0, 'question refermée');
  await ouverteSur(julie, 'Papi Jean').catch(() => {});
});

test('Notification de l\'autre famille touchée pendant « Résilier » : aucun abonnement n\'est arrêté', async () => {
  const { julie, fid, p } = await deuxFamilles();
  await s.db.doc(`families/${fid}`).update({ 'abonnement.essaiJusqua': new Date(Date.now() + 5 * 864e5) });
  const arrets = [];
  await p.route(/\/(resilierAbonnement|retracter)\b/, async (r) => { if (r.request().method() === 'POST') arrets.push(r.request().postDataJSON()); await r.continue(); });
  await g.ouvrir(julie, `?famille=${fid}`);
  await ouverteSur(julie, 'Mamie Emma');
  await g.ouvrirProfil(julie);
  await p.click('#btn-abo-page');
  await g.attendreVue(julie, 'view-abonnement');
  await p.locator('#btn-retracter').click();
  const question = p.locator('.dialog-back:not(.closing) .dialog', { hasText: 'Annuler votre commande' });
  await question.waitFor();
  await p.waitForTimeout(600);
  await toucherNotification(julie, '/?famille=papi&voir=photos');
  await p.waitForTimeout(3000);
  if (await question.count()) { await question.locator('button', { hasText: 'Annuler ma commande' }).click({ force: true }); await p.waitForTimeout(1500); }
  assert.deepStrictEqual(arrets, [], 'aucun arrêt demandé');
  assert.strictEqual(await question.count(), 0);
});

test('Simple proche dans une famille, responsable dans l\'autre : jamais les invitations de l\'autre ; rôle retiré : plus d\'invitations', async () => {
  const { julie, fid, p, uid } = await deuxFamilles({ responsable: false });
  await inviter(fid, 'tante@exemple.fr', 'Mamie Emma');
  const ouvrirInviter = async () => { await g.ouvrirFamille(julie); await p.click('#btn-invite-famille'); await g.attendreVue(julie, 'view-invite'); await p.waitForTimeout(700); };
  await g.ouvrir(julie, `?famille=${fid}`);
  await ouverteSur(julie, 'Mamie Emma');
  await ouvrirInviter();
  await p.locator('#invitations-sent li').waitFor();
  await g.retourAccueil(julie).catch(() => {});
  await g.ouvrir(julie, `?famille=${fid}`);
  await changerPour(julie, 'Papi Jean');
  await ouvrirInviter();
  assert.strictEqual(await p.locator('#invitations-carte').isVisible(), false, 'pas les invitations de Mamie Emma');

  // Papi Jean : nommée responsable, puis le rôle retiré.
  await inviter('papi', 'oncle@exemple.fr', 'Papi Jean');
  await s.db.doc('families/papi').update({ admins: [uid] });
  await p.locator('#invitations-sent li', { hasText: 'oncle@exemple.fr' }).waitFor();
  await s.db.doc('families/papi').update({ admins: [] });
  await p.locator('#invite-email-card').waitFor({ state: 'hidden' });
  await p.locator('#view-invite .back').click();
  await p.click('#btn-invite-famille');
  await g.attendreVue(julie, 'view-invite');
  await p.waitForTimeout(700);
  assert.strictEqual(await p.locator('#invitations-carte').isVisible(), false, 'plus responsable : plus d\'invitations');
  await s.db.doc('families/papi').update({ admins: [uid] });
  await p.locator('#invitations-sent li', { hasText: 'oncle@exemple.fr' }).waitFor();
  banc.tolerer(julie, /permission-denied|Missing or insufficient|Invitations illisibles/i);
});

test('Photo retirée sur un téléphone : l\'autre téléphone ne la remet pas', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: JULIE, prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === JULIE).id;
  const fiche = s.db.doc(`families/${fid}/members/${uid}`);
  assert.ok((await fiche.get()).data().face, 'elle a une photo');
  await julie.page.goto(`${banc.origine}/manifest.webmanifest`); // appli fermée sur ce téléphone
  await fiche.update({ face: null }); // retirée depuis l'autre
  await g.ouvrir(julie);
  await g.attendreVue(julie, 'view-home');
  await julie.page.waitForTimeout(2000);
  assert.strictEqual((await fiche.get()).data().face, null);
});

test('Changer de famille, serveur lent : « Annuler ma commande » de l\'une ne reste pas sur l\'autre', async () => {
  const { julie, fid, p } = await deuxFamilles();
  await g.ouvrir(julie, `?famille=${fid}`);
  await ouverteSur(julie, 'Mamie Emma');
  await g.ouvrirProfil(julie);
  await p.click('#btn-abo-page');
  await p.locator('#btn-retracter').waitFor();
  await p.locator('#view-abonnement .back').click();
  await g.retourAccueil(julie);
  const muet = await g.serveurMuet(julie, 'finDeContrat');
  await changerPour(julie, 'Papi Jean');
  await g.ouvrirProfil(julie);
  await p.click('#btn-abo-page');
  await g.attendreVue(julie, 'view-abonnement');
  await p.waitForTimeout(500);
  assert.strictEqual(await p.locator('#btn-retracter').isVisible(), false);
  assert.strictEqual(await p.locator('#retract-info').isVisible(), false);
  await muet.lacher();
  banc.tolerer(julie, /finDeContrat|Fin de contrat|internal|unavailable|not-found/i);
});

test('Une des deux familles sans abonnement : on revient à l\'autre', async () => {
  const { julie, fid, p } = await deuxFamilles();
  await s.db.doc('families/papi').update({ abonnement: { statut: 'aucun' } });
  await g.ouvrir(julie, '?famille=papi');
  await g.attendreVue(julie, 'view-sans-abo');
  await p.click('#sans-abo-changer');
  await g.repondre(julie, 'Mamie Emma', { suite: true });
  await ouverteSur(julie, 'Mamie Emma');
  assert.ok(fid);
});

test('Famille changée pendant l\'envoi d\'une invitation : la personne n\'est invitée que dans la première', async () => {
  const { julie, fid, p } = await deuxFamilles();
  const TANTE = 'tante@exemple.fr';
  await inviter(fid, TANTE, 'Mamie Emma');
  await s.db.doc(`families/${fid}/invitations/${TANTE}`).update({ createdAt: new Date(Date.now() - 2 * 864e5) });
  await g.ouvrir(julie, `?famille=${fid}`);
  await ouverteSur(julie, 'Mamie Emma');
  await g.ouvrirFamille(julie);
  await p.click('#btn-invite-famille');
  await g.attendreVue(julie, 'view-invite');
  const appels = [];
  let lacher;
  const attendre = new Promise((ok) => { lacher = ok; });
  await p.route(/\/inviterParEmail$/, async (r) => {
    if (r.request().method() !== 'POST') return r.continue();
    appels.push(r.request().postDataJSON().data.fid);
    await attendre;
    return r.fulfill({ json: { result: {} }, headers: { 'access-control-allow-origin': '*' } });
  });
  await p.locator('#invitations-sent li button', { hasText: 'Renvoyer' }).click();
  await g.repondre(julie, 'Renvoyer', { suite: true });
  await g.attendreBase(async () => appels.length === 1, 'envoi en route');
  await toucherNotification(julie, '/?famille=papi&voir=photos');
  await p.waitForTimeout(3000);
  lacher();
  await p.waitForTimeout(2500);
  assert.deepStrictEqual(appels, [fid]);
  assert.ok(!(await g.lire(`families/papi/invitations/${TANTE}`)), 'pas invitée chez Papi Jean');
});
