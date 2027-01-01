// Appel coupé par le réseau et téléphone sans réseau (oui de Tanguy, 31/12) : après une vraie conversation, « Rappeler » est
// proposé au lieu de l'accueil sans un mot ; sans réseau, c'est « Pas de réseau sur ce téléphone », jamais la faute de la
// tablette ; Mamie qui rappelle d'elle-même ferme la question.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');
const tablette = require('../tablette');

const { s } = banc;
banc.brancher();

const FENETRE = '.dialog-back:not(.closing) .dialog';
const appelsDe = async (fid, uid) => (await g.liste(`families/${fid}/calls`)).filter((c) => c.callerUid === uid);
// Plus rien ne répond en face. Le relais du banc d'abord : il lit la page de la tablette.
const couper = async (t) => { await t.arreterRelais(); await t.context.close(); };
const COUPE = 60_000; // l'appli essaie de refaire la liaison pendant 30 s avant de raccrocher
const BRUIT = /ERR_INTERNET_DISCONNECTED|Could not reach Cloud Firestore|WebChannel|net::|Failed to load resource|Failed to fetch|Load failed|internet|hors/i;

test('Appel vidéo coupé : « Rappeler » relance l\'appel ; appel de Mamie coupé : elle rappelle, la question s\'en va', { timeout: 240_000 }, async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie', numeroTablette: false });
  const uid = (await g.lire(`families/${fid}`)).createdBy;
  let mamie = await tablette.ouvrir(fid, tab);
  await julie.page.locator('#tile-call:not([disabled]):not(.tile-off):not(.tile-occupee)').waitFor();
  await julie.page.click('#tile-call');
  await g.repondre(julie, 'Appeler');
  const [appel] = await g.attendreBase(async () => { const l = await appelsDe(fid, uid); return l.length && l; }, 'appel écrit');
  await tablette.decrocher(mamie, appel.id);
  await julie.page.locator('#call-status').waitFor({ state: 'hidden' });
  await couper(mamie);
  const f = julie.page.locator(FENETRE, { hasText: 'L\'appel avec Mamie Emma a été coupé.' });
  await f.waitFor({ timeout: COUPE });
  assert.ok(await julie.page.locator('#call').isHidden(), 'écran d\'appel fermé');
  assert.doesNotMatch(await f.innerText(), /réseau sur ce téléphone/);
  await julie.page.waitForTimeout(550);
  if (process.env.PAPOTE_CAPTURES) await julie.page.screenshot({ path: `${process.env.PAPOTE_CAPTURES}/appel-coupe.png` });
  await g.repondre(julie, 'Rappeler');
  await g.attendreBase(async () => (await appelsDe(fid, uid)).length === 2, 'deuxième appel, sans redemander');
  await julie.page.locator('#call').waitFor({ state: 'visible' });
  await julie.page.click('#call-hangup');
  await julie.page.locator('#call').waitFor({ state: 'hidden' });
  // Raccroché pendant que l'appel s'écrivait : l'appli restait « en appel » jusqu'au rechargement, et Mamie qui appelle
  // ne s'affichait plus (31/12).
  await julie.page.waitForTimeout(3000);

  // Mamie appelle, on se parle, ça coupe ; elle rappelle avant qu'on ait répondu à la question.
  mamie = await tablette.ouvrir(fid, tab);
  const cid = await tablette.appeler(mamie, { vers: uid });
  await julie.page.locator('#incoming').waitFor({ state: 'visible' });
  await julie.page.click('#incoming-answer');
  await tablette.prendreReponse(mamie, cid);
  await julie.page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();
  await couper(mamie);
  await f.waitFor({ timeout: COUPE });
  mamie = await tablette.ouvrir(fid, tab);
  const encore = await tablette.appeler(mamie, { vers: uid });
  await julie.page.locator('#incoming').waitFor({ state: 'visible' });
  await f.waitFor({ state: 'detached' });
  await julie.page.click('#incoming-answer');
  await tablette.prendreReponse(mamie, encore);
  await julie.page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();
  await tablette.raccrocher(mamie, encore);
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  assert.strictEqual(await julie.page.locator(FENETRE).count(), 0, 'raccroché normalement : aucune question');
  banc.tolerer(julie, BRUIT);
});

test('SOS, « Rappeler » sans réseau : « Pas de réseau sur ce téléphone » tout de suite ; « Réessayer » appelle au retour', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie', numeroTablette: false });
  const uid = (await g.lire(`families/${fid}`)).createdBy;
  await julie.page.goto(`${banc.origine}/__vide.html`);
  await julie.page.goto(`${banc.origine}/?famille=${fid}&rappeler=1&sos=1&quand=${Date.now() - 180_000}`);
  await julie.page.locator(`${FENETRE}.dialog-sos`).waitFor();
  await julie.context.setOffline(true);
  await g.repondre(julie, 'Rappeler Mamie Emma');
  const f = julie.page.locator(FENETRE, { hasText: 'Pas de réseau sur ce téléphone.' });
  await f.waitFor({ timeout: 4000 });
  if (process.env.PAPOTE_CAPTURES) await julie.page.screenshot({ path: `${process.env.PAPOTE_CAPTURES}/pas-de-reseau.png` });
  await julie.context.setOffline(false);
  await julie.page.locator('#hors-ligne-bandeau').waitFor({ state: 'hidden', timeout: 20_000 });
  await g.repondre(julie, 'Réessayer');
  await g.attendreBase(async () => (await appelsDe(fid, uid)).length === 1, 'appel parti');
  banc.tolerer(julie, BRUIT);
});
