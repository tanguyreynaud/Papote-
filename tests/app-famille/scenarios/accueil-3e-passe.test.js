// Troisième passe de l'accueil (1er janvier) : deux familles sur le même téléphone, et l'appel depuis le bandeau.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s, admin } = banc;
const { Timestamp, FieldValue } = admin.firestore;

banc.brancher();

const fenetre = (t, texte) => t.page.locator('.dialog-back:not(.closing) .dialog', { hasText: texte });
const tablettes = async (fid) => (await g.liste(`families/${fid}/members`)).filter((m) => m.role === 'tablette');

/** Julie a deux familles : la sienne (Mamie Emma) et celle de Paul (Papi Jean). */
async function deuxFamilles() {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  const chezPapi = await g.familleInstallee(paul, { email: 'paul@exemple.fr', prenom: 'Paul', nom: 'Papi Jean', genre: 'homme' });
  const { id, ...fiche } = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr');
  await s.db.doc(`families/${chezPapi.fid}/members/${id}`).set({ ...fiche, role: 'famille', status: 'active' });
  await g.ouvrir(julie);
  await g.attendreVue(julie, 'view-home');
  await g.fermerAccueil(julie);
  return { julie, paul, fid, autre: chezPapi.fid };
}

test('SOS de Mamie en cours, on passe à une autre famille : il ne s\'ouvre jamais au nom de Papi', async () => {
  const { julie, fid, autre } = await deuxFamilles();
  const { page } = julie;
  const [tab] = await tablettes(fid);
  await s.db.doc(`families/${fid}/members/${tab.id}`).update({ sos: { debut: Date.now() - 60_000, fin: '', uid: '', nom: '' } });
  await fenetre(julie, 'Mamie Emma a appuyé sur SOS').waitFor();
  await g.repondre(julie, 'Plus tard');
  // Chaque fenêtre ouverte pendant et après le changement est notée.
  await page.evaluate(() => {
    window.__titres = [];
    new MutationObserver(() => document.querySelectorAll('.dialog-title').forEach((h) => window.__titres.push(h.textContent)))
      .observe(document.body, { childList: true, subtree: true });
  });
  await page.click('#family-switch');
  await g.repondre(julie, 'Papi Jean');
  await page.locator('#family-switch', { hasText: 'Pour Papi Jean' }).waitFor();
  await g.attendreVue(julie, 'view-home');
  await page.waitForTimeout(1_000);
  assert.deepStrictEqual((await page.evaluate(() => window.__titres)).filter((x) => /SOS/.test(x)), []);
  // Un SOS de Mamie encore à l'écran quand une notification ouvre l'autre famille : sa fenêtre se ferme.
  await page.evaluate((u) => window.papoteOuvrir(u), `/?voir=photos&famille=${fid}`);
  await page.locator('#family-switch', { hasText: 'Pour Mamie Emma' }).waitFor({ state: 'attached' });
  await s.db.doc(`families/${fid}/members/${tab.id}`).update({ sos: { debut: Date.now(), fin: '', uid: '', nom: '' } });
  await fenetre(julie, 'Mamie Emma a appuyé sur SOS').waitFor();
  await page.evaluate((u) => window.papoteOuvrir(u), `/?voir=photos&famille=${autre}`);
  await page.locator('#family-switch', { hasText: 'Pour Papi Jean' }).waitFor({ state: 'attached' });
  await page.waitForTimeout(1_000);
  assert.strictEqual(await fenetre(julie, 'SOS').count(), 0, 'pas de SOS chez Papi Jean');
  // Le vrai SOS de Papi, lui, s'ouvre bien.
  const [tabPapi] = await tablettes(autre);
  await s.db.doc(`families/${autre}/members/${tabPapi.id}`).update({ sos: { debut: Date.now(), fin: '', uid: '', nom: '' } });
  await fenetre(julie, 'Papi Jean a appuyé sur SOS').waitFor();
});

test('bandeau « débranchée », proche sans numéro confirmé : « Appeler par téléphone » demande d\'abord le numéro', async () => {
  const julie = await banc.telephone('Julie');
  const { page } = julie;
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const navigations = await g.espionnerNavigation(julie);
  const moi = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr');
  for (const t of await tablettes(fid)) {
    await s.db.doc(`families/${fid}/members/${t.id}`).update({
      lastOnline: Timestamp.now(), battery: { level: 40, charging: false, unpluggedAt: Timestamp.fromMillis(Date.now() - 3600_000) },
    });
  }
  // Numéro confirmé : l'appel part, comme avant.
  await page.click('#activity');
  await g.repondre(julie, 'par téléphone');
  await g.attendreBase(async () => navigations.some((u) => u.startsWith('tel:07')), 'appel composé');
  navigations.length = 0;
  await s.db.doc(`families/${fid}/members/${moi.id}`).update({ telephone: FieldValue.delete(), telephoneVerifieLe: FieldValue.delete() });
  await page.locator('#tile-phone[data-sans-numero="1"]').waitFor();
  await page.click('#activity');
  await g.repondre(julie, 'par téléphone', { suite: true });
  await page.locator('.dialog-back:not(.closing) .dialog input').waitFor();
  assert.deepStrictEqual(navigations.filter((u) => u.startsWith('tel:')), [], 'aucun appel que la tablette refuserait');
});

test('nom à donner, réseau muet : le bouton revient avec un mot, l\'enregistrement ne tourne pas sans fin', async () => {
  const julie = await banc.telephone('Julie');
  const { page } = julie;
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await s.db.doc(`families/${fid}`).update({ nomAChoisir: true });
  await page.addInitScript(() => { window.__papoteChargementMs = 2_000; });
  await g.ouvrir(julie);
  await g.attendreVue(julie, 'view-home');
  await page.route(/nommerFamillePreparee/, () => {}); // jamais de réponse
  await page.fill('#nom-prepare-input', 'Mamie Rose');
  await page.click('#nom-prepare-btn');
  await page.locator('#nom-prepare-error', { hasText: 'Vérifiez la connexion' }).waitFor({ timeout: 8_000 });
  assert.strictEqual(await page.locator('#nom-prepare-btn').innerText(), 'Enregistrer');
  assert.strictEqual(await page.inputValue('#nom-prepare-input'), 'Mamie Rose');
  banc.tolerer(julie, /Pas de réponse/);
});
