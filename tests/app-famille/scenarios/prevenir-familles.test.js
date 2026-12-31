// Prévenir toutes les familles d'un coup (Tanguy, 30/12) : l'admin annonce une panne, chaque proche la voit en une ligne
// sur son accueil et les responsables reçoivent un e-mail (boîte d'essai) ; « C'est réparé » la remplace, « Retirer » l'enlève.
// Il faut les fonctions qui ont gestionAnnonce (PAPOTE_FONCTIONS=<dossier functions> tant que main ne l'a pas).

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s, acteurs: a } = banc;
const GSTATIC = 'https://www.gstatic.com/firebasejs/12.19.0/';
banc.brancher();

async function ouvrirAdmin(nom, droits) {
  await banc.admin.auth().createUser({ uid: a.TANGUY.uid, email: a.TANGUY.email, emailVerified: true, displayName: 'Tanguy' }).catch(() => {});
  const jeton = await banc.admin.auth().createCustomToken(a.TANGUY.uid, droits);
  const t = await banc.telephone(nom, { largeur: 1280, hauteur: 900 });
  await t.context.route('**/version.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await t.page.goto(`${banc.origine}/admin.html#clients/prevenir`);
  await t.page.evaluate(async ({ jeton: j, G }) => {
    const { getApp } = await import(`${G}firebase-app.js`);
    const { getAuth, signInWithCustomToken } = await import(`${G}firebase-auth.js`);
    await signInWithCustomToken(getAuth(getApp('admin')), j);
  }, { jeton, G: GSTATIC });
  await t.page.locator('#dashboard').waitFor({ state: 'visible' });
  return t;
}
const fenetre = (t) => t.page.locator('.dialog-back:not(.closing) .dialog');

test('Une panne annoncée dans l\'admin arrive chez la famille, puis « C\'est réparé », puis plus rien', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await s.db.doc(`families/${fid}`).update({ abonnement: { statut: 'actif' } });
  const ligne = julie.page.locator('#annonce');
  assert.strictEqual(await ligne.count(), 0);
  s.boite.length = 0;

  const admin = await ouvrirAdmin('Admin', { admin: true });
  const p = admin.page;
  await p.locator('#prevenir .primary', { hasText: 'Envoyer à 1 famille' }).waitFor();
  // Changer de modèle, ou retoucher le même, n'efface pas ce qu'on a écrit.
  await p.locator('.pv-modele', { hasText: 'Autre' }).click();
  await p.locator('#pv-titre').fill('Mon texte');
  await p.locator('.pv-modele', { hasText: 'Autre' }).click();
  await p.locator('.pv-modele', { hasText: 'Tout Papote' }).click();
  await p.locator('.pv-modele', { hasText: 'Autre' }).click();
  assert.strictEqual(await p.locator('#pv-titre').inputValue(), 'Mon texte');
  await p.locator('.pv-modele', { hasText: 'Tout Papote' }).click();
  await p.locator('#prevenir .primary').click();
  await fenetre(admin).locator('button', { hasText: 'Envoyer' }).click();
  await p.keyboard.press('Escape'); // fenêtre fermée pendant l'envoi : les e-mails partent quand même
  await p.locator('#prevenir .pv-vu h2', { hasText: 'Papote est en panne' }).waitFor();
  await p.locator('#prevenir .pv-vu', { hasText: '1 e-mail parti.' }).waitFor({ timeout: 15_000 });
  assert.deepStrictEqual(s.boite.map((m) => [m.a, m.sujet || m.subject]), [['julie@exemple.fr', 'Papote est en panne']]);

  // Chez Julie, sans rien recharger : la ligne, le message, et « J'ai compris » l'enlève pour de bon.
  await ligne.filter({ hasText: 'Papote est en panne' }).click();
  await fenetre(julie).filter({ hasText: 'SOS ne sont pas touchés' }).locator('button', { hasText: 'J\'ai compris' }).click();
  await ligne.waitFor({ state: 'hidden' });
  await julie.page.reload();
  await julie.page.locator(':text("Envoyer une photo"):visible').first().waitFor();
  await julie.page.waitForTimeout(800);
  assert.ok(!(await ligne.isVisible()), 'compris : pas remontré à la prochaine ouverture');

  // Réparé : un nouveau message, visible même si le premier était compris ; retiré partout ensuite.
  await p.locator('#prevenir .pv-vu button', { hasText: 'C\'est réparé' }).click();
  assert.strictEqual(await p.locator('#pv-titre').inputValue(), 'Papote remarche');
  await p.locator('#prevenir .pv-form .primary').click();
  await fenetre(admin).locator('button', { hasText: 'Envoyer' }).click();
  await ligne.filter({ hasText: 'Papote remarche' }).waitFor();
  // Réservé aux responsables : un simple proche ne le voit pas.
  const famille = s.db.doc(`families/${fid}`);
  const { createdBy } = (await famille.get()).data();
  await s.db.doc('config/annonce').update({ pour: 'responsables' });
  await famille.update({ createdBy: 'quelqu-un-d-autre', admins: [] });
  await ligne.waitFor({ state: 'hidden' });
  await famille.update({ createdBy });
  await ligne.waitFor({ state: 'visible' });
  // Famille en deuil : rien.
  await s.db.doc(`families/${fid}`).update({ fin: { etat: 'deces' } });
  await ligne.waitFor({ state: 'hidden' });
  await s.db.doc(`families/${fid}`).update({ fin: banc.admin.firestore.FieldValue.delete() });
  await ligne.waitFor({ state: 'visible' });
  await fenetre(admin).waitFor({ state: 'detached' });
  await p.locator('#prevenir .pv-vu button', { hasText: 'Retirer' }).click();
  await fenetre(admin).locator('button', { hasText: 'Retirer' }).click();
  await ligne.waitFor({ state: 'hidden' });
  await p.locator('#prevenir .pv-form').waitFor({ state: 'visible' });
});

test('Une personne de l\'admin qui n\'est pas responsable ne voit pas « Prévenir », et le serveur lui refuse', async () => {
  const t = await ouvrirAdmin('Clients seulement', { admin: true, espaces: ['exploitation'] });
  await t.page.locator('a[href="#clients/familles"]:visible').first().waitFor();
  assert.strictEqual(await t.page.locator('a[href="#clients/prevenir"]:visible').count(), 0);
  // Par l'adresse directe : le refus du serveur, pas de quoi écrire.
  await t.page.locator('#prevenir .error', { hasText: 'badge administrateur' }).waitFor();
  assert.strictEqual(await t.page.locator('#pv-titre').count(), 0);
  banc.tolerer(t, /403|Failed to load resource/);
});
