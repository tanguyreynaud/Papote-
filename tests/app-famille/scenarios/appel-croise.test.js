// Mamie appelle pendant qu'une question ou un écran de fin est affiché (2e passe des écrans d'appel, 31/12) : son appel
// passe toujours devant, avec « Répondre » touchable et « Raccrocher » une fois en ligne. Avant, un SOS lancé pendant
// « Appeler Mamie en vidéo ? » ne s'affichait pas et ne sonnait pas.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');
const tablette = require('../tablette');

banc.brancher();

const FENETRE = '.dialog-back:not(.closing) .dialog';
const TUILE = '#tile-call:not([disabled]):not(.tile-off):not(.tile-occupee)';
const appelsDe = async (fid, uid) => (await g.liste(`families/${fid}/calls`)).filter((c) => c.callerUid === uid);

test('Mamie appelle pendant « Appeler ? », puis juste après un appel refusé : son appel passe devant', { timeout: 120_000 }, async () => {
  const julie = await banc.telephone('Julie');
  const { page } = julie;
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie', numeroTablette: false });
  const uid = (await g.lire(`families/${fid}`)).createdBy;
  const mamie = await tablette.ouvrir(fid, tab);

  // La question est à l'écran, rien n'est parti : l'appel la remplace.
  await page.locator(TUILE).waitFor();
  await page.click('#tile-call');
  await page.locator(FENETRE, { hasText: 'Appeler Mamie Emma en vidéo ?' }).waitFor();
  const un = await tablette.appeler(mamie, { vers: uid });
  await page.locator('#incoming').waitFor({ state: 'visible', timeout: 8_000 });
  await page.locator(FENETRE).waitFor({ state: 'detached' });
  await page.click('#incoming-answer', { timeout: 5_000 });
  await tablette.prendreReponse(mamie, un);
  await page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();
  assert.ok(await page.locator('#call-video').isVisible(), '« Vidéo » une fois en ligne');
  await tablette.raccrocher(mamie, un);
  await page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  assert.strictEqual((await appelsDe(fid, uid)).length, 0, 'mon appel n\'est jamais parti');

  // « Ne peut pas répondre pour le moment » encore à l'écran, et Mamie rappelle : pas de « message vidéo ? » par-dessus.
  await page.locator(TUILE).waitFor();
  await page.click('#tile-call');
  await g.repondre(julie, 'Appeler');
  const [mien] = await g.attendreBase(async () => { const l = await appelsDe(fid, uid); return l.length && l; }, 'appel écrit');
  await banc.s.db.doc(`families/${fid}/calls/${mien.id}`).update({ state: 'declined', endedAt: new Date() });
  await page.locator('#call-status', { hasText: 'Ne peut pas répondre' }).waitFor();
  const deux = await tablette.appeler(mamie, { vers: uid });
  await page.locator('#incoming').waitFor({ state: 'visible', timeout: 8_000 });
  await page.waitForTimeout(2500);
  assert.strictEqual(await page.locator(FENETRE).count(), 0, 'rien par-dessus « Mamie vous appelle »');
  await page.click('#incoming-answer', { timeout: 5_000 });
  await tablette.prendreReponse(mamie, deux);
  await page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();
  await page.locator('#call-hangup:not([disabled])').waitFor({ state: 'visible', timeout: 6_000 });
  await page.click('#call-hangup');
  await page.locator('#call').waitFor({ state: 'hidden' });
  await mamie.arreterRelais();
});
