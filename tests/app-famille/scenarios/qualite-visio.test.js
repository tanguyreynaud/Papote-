// Lot 4 (Tanguy 19/12) : Réglages > Écran, « Image des appels vidéo de la tablette » (responsables, toute la famille :
// families/{fid}.forfaitSim.visio), et la ligne des minutes restantes sous « Appeler … en vidéo ? » (seulement quand il
// reste moins d'1 h de forfait SIM, ou que l'image est coupée).

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;

banc.brancher();

const CARTE = 'qualite-visio-card';
const ficheTablette = async (fid) => (await g.liste(`families/${fid}/members`)).find((m) => m.role === 'tablette');
const aujourdhui = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });

test('Qualité de l\'image en appel : Nette par défaut, Économe puis Très nette écrits, Nette efface ; fin de forfait gardée', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await s.db.doc(`families/${fid}`).update({ forfaitSim: { finForfait: 'reduit' } });
  await g.ouvrirTuile(julie, 'settings');
  const valeur = julie.page.locator('#qualite-visio-value');
  await valeur.filter({ hasText: 'Nette : environ 3 h par mois' }).waitFor();
  const choisir = async (v, texte) => {
    await julie.page.click(`#${CARTE} .setting-modify`);
    await julie.page.locator(`[data-reglage="${CARTE}"]`).waitFor({ state: 'visible' });
    await julie.page.click(`[data-reglage="${CARTE}"] label:has(input[value="${v}"])`);
    await julie.page.click(`[data-reglage="${CARTE}"] button[type=submit]`);
    await valeur.filter({ hasText: texte }).waitFor();
  };
  await choisir('econome', 'Économe : environ 3 h 30');
  await g.attendreBase(async () => JSON.stringify((await g.lire(`families/${fid}`)).forfaitSim) === JSON.stringify({ finForfait: 'reduit', visio: { reception: 275, envoi: 120 } }), 'Économe écrit');
  await choisir('tresNette', 'Très nette : environ 2 h 30');
  await g.attendreBase(async () => (await g.lire(`families/${fid}`)).forfaitSim.visio?.reception === 400, 'Très nette écrit');
  await choisir('nette', 'Nette : environ 3 h');
  await g.attendreBase(async () => { const f = (await g.lire(`families/${fid}`)).forfaitSim; return !('visio' in f) && f.finForfait === 'reduit'; }, 'Nette = champ effacé');
});

test('Un proche simple ne voit pas « Qualité de l\'image en appel »', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  await g.ouvrirTuile(paul, 'settings');
  await paul.page.waitForTimeout(800);
  assert.strictEqual(await paul.page.locator(`#${CARTE}`).isVisible(), false);
});

test('« Appeler … en vidéo ? » : rien avec beaucoup de forfait, puis minutes restantes, moins de 10 min, et sans image', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const tab = await ficheTablette(fid);
  const ref = s.db.doc(`families/${fid}/members/${tab.id}`);
  const sim = (conso, niveau = 0) => ref.update({
    lastOnline: s.Timestamp.now(), lastActive: s.Timestamp.now(),
    sim: { operateur: 'Lyca', dataMoisMo: conso, dataCycleMo: conso, plafondMo: 1000, niveau, cycleDebut: aujourdhui(), vuLe: s.Timestamp.now() },
  });
  const question = async () => {
    await julie.page.locator('#tile-call:not([disabled]):not(.tile-off):not(.tile-occupee)').waitFor();
    await julie.page.click('#tile-call');
    const texte = await g.texteFenetre(julie);
    await g.repondre(julie, 'Annuler');
    await julie.page.locator('.dialog-back').waitFor({ state: 'detached' });
    return texte;
  };
  await sim(100);
  await julie.page.waitForTimeout(800);
  assert.doesNotMatch(await question(), /Il reste/);
  await sim(700); // 65-70 % passé : (800 - 700) / 2,4 ≈ 41 min, arrondi à 40
  await julie.page.waitForTimeout(800);
  assert.match(await question(), /Il reste environ 40\smin d'appel vidéo ce mois-ci\./);
  await sim(785, 2);
  await julie.page.waitForTimeout(800);
  assert.match(await question(), /Il reste moins de 10 min d'appel vidéo ce mois-ci\./);
  await sim(830, 3);
  await julie.page.waitForTimeout(800);
  assert.match(await question(), /Forfait presque épuisé : l'appel se fera sans image jusqu'au /);
});
