// Quatrième passe de l'accueil (1er janvier) : on passe à l'autre famille, ou un responsable change un rôle, pendant qu'un
// toucher attend encore sa réponse.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s, admin } = banc;
const { FieldValue } = admin.firestore;

banc.brancher();

const fenetre = (t, texte) => t.page.locator('.dialog-back:not(.closing) .dialog', { hasText: texte });

/** Julie a sa famille (Mamie Emma), et fait aussi partie de celle de Paul (Papi Jean). */
async function deuxFamilles() {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  const papi = await g.familleInstallee(paul, { email: 'paul@exemple.fr', prenom: 'Paul', nom: 'Papi Jean', genre: 'homme' });
  const { id, ...fiche } = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr');
  await s.db.doc(`families/${papi.fid}/members/${id}`).set({ ...fiche, role: 'famille', status: 'active' });
  await g.ouvrir(julie);
  await g.attendreVue(julie, 'view-home');
  await g.fermerAccueil(julie);
  return { julie, fid, tab, autre: papi.fid, id };
}
const capture = (t, nom) => (process.env.OUT ? t.page.screenshot({ path: `${process.env.OUT}/${nom}.png` }) : null);

test('« Appeler » demande un code, réseau lent : le toucher se voit, et le code ne suit pas dans l\'autre famille', async () => {
  const { julie, fid, tab, id } = await deuxFamilles();
  const { page } = julie;
  await s.db.doc(`families/${fid}/members/${tab.tabletUid}`).update({ telephone: '06 98 76 54 32' });
  await s.db.doc(`families/${fid}/members/${id}`).update({
    telephone: '', telephoneVerifieLe: FieldValue.delete(), telephoneAVerifier: '06 11 22 33 44', telephoneCodeLe: FieldValue.delete(),
  });
  await page.locator('#tile-phone[data-sans-numero="1"]').waitFor();
  const serveur = await g.serveurMuet(julie, 'demanderCodeTelephone');
  await page.click('#tile-phone');
  await page.locator('#tile-phone.tile-attente[aria-busy="true"]').waitFor({ timeout: 2_000 });
  await page.waitForTimeout(300);
  await capture(julie, 'tuile');
  await page.click('#family-switch');
  await g.repondre(julie, 'Papi Jean');
  await page.locator('#family-switch', { hasText: 'Pour Papi Jean' }).waitFor();
  await g.attendreVue(julie, 'view-home');
  const recu = page.waitForResponse(/demanderCodeTelephone/);
  await serveur.lacher();
  await recu;
  await page.waitForTimeout(1_000);
  await capture(julie, 'autre');
  assert.strictEqual(await fenetre(julie, 'Tapez le code').count(), 0, 'pas de code à taper chez Papi Jean');
  assert.ok(await page.locator('#tel-encart').isHidden(), 'rien à confirmer chez Papi Jean');
  assert.strictEqual(await page.locator('#tile-phone.tile-attente').count(), 0, 'la tuile revient');
  // De retour chez Mamie, le code attend toujours.
  await page.click('#family-switch');
  await g.repondre(julie, 'Mamie Emma');
  await page.locator('#family-switch', { hasText: 'Pour Mamie Emma' }).waitFor();
  await page.locator('#tel-titre', { hasText: 'Tapez le code reçu par SMS' }).waitFor({ state: 'attached' });
});

test('« Changer de famille » vers une famille dont on vient d\'être retiré : Papote le dit', async () => {
  const { julie, autre, id } = await deuxFamilles();
  const { page } = julie;
  await page.click('#family-switch');
  await fenetre(julie, 'Papi Jean').waitFor();
  await s.db.doc(`families/${autre}/members/${id}`).delete();
  await g.repondre(julie, 'Papi Jean', { suite: true });
  await fenetre(julie, 'Vous ne faites plus partie de la famille de Papi Jean.').waitFor();
  await capture(julie, 'retire');
  await g.attendreVue(julie, 'view-home');
  await page.locator('#family-title', { hasText: 'Pour Mamie Emma' }).waitFor();
});

for (const bouton of ['Accepter', 'Refuser']) {
  test(`« ${bouton} » une demande, rôle de responsable retiré entre-temps : la vraie raison, pas la connexion`, async () => {
    const { julie, autre, id } = await deuxFamilles();
    const { page } = julie;
    await s.db.doc(`families/${autre}`).update({ admins: [id] });
    const { id: _, ...fiche } = (await g.liste(`families/${autre}/members`)).find((m) => m.email === 'paul@exemple.fr');
    await s.db.doc(`families/${autre}/members/hugo`).set({ ...fiche, uid: 'hugo', email: 'hugo@exemple.fr', name: 'Hugo', telephone: '', status: 'pending' });
    await page.click('#family-switch');
    await g.repondre(julie, 'Papi Jean');
    await page.locator('#family-switch', { hasText: 'Pour Papi Jean' }).waitFor();
    await g.attendreVue(julie, 'view-home');
    await g.ouvrirCarte(julie, '#demande-hugo');
    await s.db.doc(`families/${autre}`).update({ admins: [] });
    await page.locator('#demande-hugo').waitFor({ state: 'detached' });
    await g.repondre(julie, bouton);
    await g.rate(julie, 'Vous n\'êtes plus responsable');
    await capture(julie, `role-${bouton}`);
    assert.strictEqual(await page.locator('.dialog-back:not(.closing) button', { hasText: 'Réessayer' }).count(), 0);
    assert.strictEqual((await g.lire(`families/${autre}/members/hugo`)).status, 'pending');
  });
}
