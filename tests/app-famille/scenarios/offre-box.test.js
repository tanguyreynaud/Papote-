// Offre sur la box (formule « wifi », sans carte SIM) : l'appli annonce le code Wi-Fi à l'arrivée, un SOS sans SMS ni
// appel téléphonique, et le prix de cette offre. Les mêmes écrans gardent leurs phrases pour l'offre avec carte SIM.

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

const { acteurs, s } = banc;

banc.brancher();

const capture = async (t, nom, sel) => {
  if (!process.env.PAPOTE_CAPTURE) return;
  if (sel) await t.page.locator(sel).evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await t.page.waitForTimeout(500);
  await t.page.screenshot({ path: path.join(process.env.PAPOTE_CAPTURE, `${nom}.png`) });
};
const formule = (fid, f) => s.db.doc(`families/${fid}`).update({ 'abonnement.formule': f });

test('Offre sur la box : le code Wi-Fi est annoncé à l\'arrivée, le guide ne promet pas de SMS', async () => {
  const julie = await banc.telephone('Julie');
  await g.inscrire(julie, 'julie@exemple.fr', 'Julie');
  const tab = await g.tabletteAllumee({ commande: { email: 'julie@exemple.fr' } });
  const fid = await g.entrerFamillePreparee(julie, tab, { accueil: false });
  await g.fermerAccueil(julie);
  // L'attente de la tablette (Tanguy, 29/12) : le geste à faire se lit quand elle est arrivée.
  const carte = julie.page.locator('#attente-tablette');
  const dit = (hasText) => carte.filter({ hasText }).waitFor();
  await s.db.doc(`families/${fid}`).update({ colis: { etape: 'arrivee' } });
  await dit(/La tablette est arrivée\s*Branchez-la, puis appuyez 3\u00a0secondes sur le bouton d'allumage : elle retrouve la famille toute seule\./);
  await formule(fid, 'wifi');
  await dit('Branchez-la, puis appuyez 3\u00a0secondes sur le bouton d\'allumage et entrez le code Wi-Fi de la box : elle retrouve la famille toute seule.');
  await capture(julie, 'box-arrivee');
  // Tablette arrivée : « Réglons la tablette » à l'ouverture suivante.
  await acteurs.entrerDansLaFamille(tab);
  await carte.waitFor({ state: 'hidden' });
  await g.rechargerAccueil(julie, 30_000);
  await julie.page.locator('.intro-back').waitFor({ timeout: 20_000 });
  await g.introSuivant(julie, 5);
  await capture(julie, 'box-guide-sos');
  assert.match(await julie.page.locator('.intro-back .pas-phrase').textContent(), /^Il fait sonner l'appli Papote de toute la famille\. Ce n'est pas un service d'urgence : 15 ou 112\.$/);
});

test('Offre sur la box : réglages, Aide et abonnement disent un SOS par l\'appli et 19,90 €, puis tout revient avec la carte SIM', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await formule(fid, 'wifi');
  const texte = (sel) => julie.page.locator(sel).textContent();
  const attendre = (sel, hasText) => julie.page.waitForFunction(([q, x]) => document.querySelector(q).textContent.includes(x), [sel, hasText]);
  await attendre('#sos-ordre-aide', 'sans SMS');
  assert.doesNotMatch(await texte('#aide-sos'), /envoie un SMS|un par un/);
  assert.match(await texte('#aide-sos'), /Si la box est en panne ou débranchée, le SOS ne peut pas partir/);
  await g.ouvrirTuile(julie, 'settings');
  await julie.page.locator('#sos-ordre-card').waitFor({ state: 'visible' });
  assert.strictEqual(await julie.page.locator('#qualite-visio-card').isVisible(), false, 'pas de carte SIM à ménager');
  await julie.page.click('#sos-ordre-card .setting-modify');
  await julie.page.locator('#sos-ordre-aide').waitFor({ state: 'visible' });
  await capture(julie, 'box-sos', '#sos-ordre-aide');
  await julie.page.click('[data-reglage="sos-ordre-card"] .setting-cancel');
  await attendre('#abo-details', '19,90 € par mois, sur la box');
  assert.doesNotMatch(await texte('#abo-details'), /29,90|20 €/);
  await capture(julie, 'box-abonnement', '#abo-details');
  await formule(fid, 'sim');
  await attendre('#abo-details', '29,90 € par mois, tout compris');
  await attendre('#sos-ordre-aide', 'un SMS part aux 5 premiers');
  await attendre('#aide-sos', 'La tablette envoie un SMS aux 5 premiers');
  await julie.page.locator('#qualite-visio-card').waitFor({ state: 'visible' });
});
