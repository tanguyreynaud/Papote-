// Relecture du 30/12 : ce que l'accueil fait ou dit tout seul quand la famille ne peut rien envoyer, ou quand la tablette
// n'est plus là.
const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();
const { s } = banc;

test('un proche arrive dans une famille en pause, puis arrêtée après un décès : aucune fenêtre ne s\'ouvre toute seule ; tout reprend : la première photo est proposée', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul', verifier: false });
  const famille = s.db.doc(`families/${fid}`);
  const { statut } = (await famille.get()).get('abonnement');
  const fenetres = paul.page.locator('.dialog-back:not(.closing), #sheet-post:not([hidden])');
  const ouvrir = async (etat) => {
    await famille.update(etat);
    await s.calme();
    await paul.page.evaluate(() => { localStorage.removeItem('papote.guideVu'); localStorage.removeItem('papote.premierEnvoi'); });
    await paul.page.reload();
    await g.attendreVue(paul, 'view-home', 30_000);
    await paul.page.waitForTimeout(2500);
  };
  await ouvrir({ 'abonnement.statut': 'suspendu' });
  assert.strictEqual(await fenetres.count(), 0, 'en pause : rien ne s\'ouvre');
  await ouvrir({ 'abonnement.statut': 'resilie', fin: { etat: 'deces' } });
  assert.strictEqual(await fenetres.count(), 0, 'après un décès : rien ne s\'ouvre');
  await ouvrir({ 'abonnement.statut': statut, fin: s.FieldValue ? s.FieldValue.delete() : null });
  await paul.page.locator('#sheet-post.premier').waitFor({ timeout: 10_000 });
});

test('tablette déjà réglée puis sortie de la famille : l\'accueil ne redit pas « La tablette est en route »', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.attendreBase(async () => (await g.lire(`families/${fid}`)).reglee === true, 'réglages vus');
  for (const m of (await s.db.collection(`families/${fid}/members`).get()).docs) if (m.get('role') === 'tablette') await m.ref.delete();
  await s.calme();
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  await julie.page.waitForTimeout(3000);
  assert.strictEqual(await julie.page.locator('#attente-tablette').isVisible(), false);
  assert.strictEqual(await julie.page.evaluate(() => document.body.classList.contains('attente-tab')), false);
});
