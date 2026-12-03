// Ce que partagent les scénarios de réseau pendant un appel (scenarios/reseaux-appel et reseaux-bascules) :
// appeler, vérifier que de vraies images et du vrai son passent, basculer d'un réseau à l'autre, raccrocher.

const fs = require('node:fs');
const path = require('node:path');
const { assert, g, chezMamie, diagnostic, tablette } = require('./commun');
const reseaux = require('./reseaux');


// La tablette essayée sait-elle refaire la liaison ? (appels.js de sa branche)
const TABLETTE_REPREND = fs.readFileSync(path.join(tablette.PRET.assets, 'appels.js'), 'utf8').includes('suivreLiaison');
if (!TABLETTE_REPREND) console.log('# Tablette sans reprise de liaison (pas encore à jour) : on vérifie que l\'appel finit proprement.');

const WIFI = { wifi: '', internet: true, mobile: false, sim: false, via: 'wifi' };
WIFI.wifi = 'Box';
const SIM = { wifi: '', internet: true, mobile: true, sim: true, via: 'mobile' };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const appels = (fid) => g.liste(`families/${fid}/calls`);

async function julieAppelle(julie) {
  await julie.page.locator('#tile-call:not([disabled])').waitFor({ timeout: 30_000 });
  await julie.page.click('#tile-call');
  assert.match(await g.texteFenetre(julie), /Appeler Mamie Emma en vidéo/);
  await g.repondre(julie, 'Appeler');
  await julie.page.locator('#call').waitFor({ state: 'visible' });
}

/** Julie appelle, Mamie décroche, et l'image et le son passent dans les deux sens. Renvoie les mesures des deux. */
async function appelEtabli(julie, mamie) {
  await julieAppelle(julie);
  await chezMamie(mamie, '#call-ring:not([hidden])', 30_000);
  // « Décrocher » bat comme un cœur et l'écran de sonnerie arrive en fondu : un toucher tombé à côté est refait.
  for (let essai = 1; ; essai++) {
    try { await mamie.toucher('#ring-answer'); break; } catch (e) { if (essai === 4) throw e; await pause(400); }
  }
  await chezMamie(mamie, '#call-view:not([hidden])', 15_000);
  try {
    const chezJulie = await reseaux.passe(julie, { quoi: 'début de l\'appel', delai: 30_000 });
    const chezMamie_ = await reseaux.passe(mamie, { quoi: 'début de l\'appel', delai: 30_000 });
    await julie.page.locator('#call-status').waitFor({ state: 'hidden', timeout: 15_000 });
    return { chezJulie, chezMamie: chezMamie_ };
  } catch (e) {
    throw new Error(`${e.message}\nJulie : ${await julie.page.locator('#call-status').innerText().catch(() => '?')}\n${await diagnostic(mamie)}`);
  }
}

/** L'appel est toujours là des deux côtés, et il passe de nouvelles images et du son dans les deux sens. */
async function toujoursEnAppel(julie, mamie, quoi, delai = 45_000) {
  const debut = Date.now();
  try {
    const a = await reseaux.passe(julie, { quoi, delai });
    const b = await reseaux.passe(mamie, { quoi, delai: Math.max(5_000, delai - (Date.now() - debut)) });
    assert.strictEqual(await julie.page.locator('#call').isVisible(), true, `${quoi} : Julie est toujours en appel`);
    assert.strictEqual(await mamie.visible('#call-view'), true, `${quoi} : Mamie est toujours en appel`);
    return { chezJulie: a, chezMamie: b, ms: Date.now() - debut };
  } catch (e) {
    throw new Error(`${e.message}\nJulie : ${await julie.page.locator('#call-status').innerText().catch(() => '?')} / appel visible ${await julie.page.locator('#call').isVisible().catch(() => '?')}\n${await diagnostic(mamie)}`);
  }
}

/** Les messages s'effacent : plus de « Reconnexion… » ni chez Julie ni chez Mamie. */
async function ecransCalmes(julie, mamie) {
  await julie.page.locator('#call-status').waitFor({ state: 'hidden', timeout: 10_000 });
  await mamie.page.waitForFunction(() => document.getElementById('call-wait').hidden, null, { timeout: 10_000 });
}

/** Tablette pas à jour : l'appel n'a pas pu reprendre, il doit finir proprement des deux côtés. */
async function finiProprement(julie, mamie, fid, quoi) {
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 90_000 })
    .catch(() => assert.fail(`${quoi} : l'écran d'appel de Julie reste ouvert`));
  await mamie.page.locator('#call-view').waitFor({ state: 'hidden', timeout: 90_000 })
    .catch(async () => assert.fail(`${quoi} : la tablette reste en appel\n${await diagnostic(mamie)}`));
  await g.attendreBase(async () => (await appels(fid)).every((a) => a.state === 'ended'), `${quoi} : appel terminé dans la base`, 30_000);
  assert.strictEqual(await mamie.page.evaluate(() => { const v = document.getElementById('call-local'); return !!(v.srcObject && v.srcObject.getTracks().some((t) => t.readyState === 'live')); }), false, `${quoi} : caméra de Mamie éteinte`);
}

async function raccrocher(julie, mamie, fid) {
  await julie.page.click('#call-hangup');
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 15_000 });
  await mamie.page.locator('#call-view').waitFor({ state: 'hidden', timeout: 20_000 });
  await g.attendreBase(async () => (await appels(fid)).every((a) => a.state === 'ended'), 'appel terminé dans la base', 20_000);
}

/** L'appareil perd son réseau `trou` ms, puis se retrouve sur `vers` (comme en passant du Wi-Fi à la 4G). */
async function bascule(t, vers, { trou = 1_200, etat = null } = {}) {
  await reseaux.brancher(t, []);
  await pause(trou);
  await reseaux.brancher(t, [vers]);
  if (etat) await t.etat({ reseau: etat });
}

/** Après une bascule : l'appel continue (tablette à jour), ou finit proprement (tablette d'avant). */
async function apresBascule(julie, mamie, fid, quoi, { cheminJulie = null, cheminMamie = null, memeSansReprise = false } = {}) {
  const debut = Date.now();
  if (!TABLETTE_REPREND && !memeSansReprise) { await finiProprement(julie, mamie, fid, quoi); return null; }
  const apres = await toujoursEnAppel(julie, mamie, quoi);
  console.log(`# ${quoi} : image et son revenus des deux côtés en ${Math.round((Date.now() - debut) / 100) / 10} s.`);
  if (cheminJulie) assert.match(apres.chezJulie.chemin, cheminJulie, `chemin de Julie (${JSON.stringify(apres.chezJulie)})`);
  if (cheminMamie) assert.match(apres.chezMamie.chemin, cheminMamie, `chemin de Mamie (${JSON.stringify(apres.chezMamie)})`);
  await ecransCalmes(julie, mamie);
  assert.strictEqual((await appels(fid)).length, 1, 'toujours le même appel');
  await raccrocher(julie, mamie, fid);
  return apres;
}

module.exports = {
  TABLETTE_REPREND, WIFI, SIM, pause, appels, julieAppelle, appelEtabli, toujoursEnAppel, ecransCalmes, finiProprement,
  raccrocher, bascule, apresBascule,
};
