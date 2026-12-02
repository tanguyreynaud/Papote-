// Les réseaux pendant un appel, des deux côtés, entre la vraie app famille et la vraie page d'appels de la tablette :
// 4G seule (relais obligatoire), Wi-Fi seul, 4G + Wi-Fi, bascule en plein appel, coupure puis retour, réseau lent ou
// qui perd des paquets, UDP bloqué (relais en TCP), identifiants du relais périmés (appel très long), appli passée
// derrière sur iPhone. Chaque réseau est un faux relais que l'essai coupe ou abîme (reseaux.js) ; à chaque étape on
// vérifie que de VRAIES images et du VRAI son arrivent (images décodées, énergie du son reçu), pas seulement qu'une
// piste existe (essai iPhone du 02/12 : la piste était là, vide).
//
// Tablette pas encore à jour (branche de la tablette sans la reprise de liaison) : les mêmes scénarios vérifient
// alors l'ancien comportement attendu, l'appel finit proprement des deux côtés, sans écran bloqué.

const fs = require('node:fs');
const path = require('node:path');
const { test, assert, g, brancher, chezMamie, familleChezMamie, diagnostic, tablette } = require('../commun');
const reseaux = require('../reseaux');

brancher();
test.afterEach(() => reseaux.arreterTout());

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
  await mamie.toucher('#ring-answer');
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

test('4G des deux côtés : la liaison passe par le relais, image et son dans les deux sens', async () => {
  const { julie, mamie, fid } = await familleChezMamie();
  await reseaux.equiper(julie, { '4g': {} });
  await reseaux.equiper(mamie, { '4g': {} });
  await mamie.etat({ reseau: SIM });
  const { chezJulie, chezMamie: m } = await appelEtabli(julie, mamie);
  assert.match(chezJulie.chemin, /^relay\/udp/, `Julie passe par le relais (${JSON.stringify(chezJulie)})`);
  assert.match(m.chemin, /^relay\/udp/, `Mamie passe par le relais (${JSON.stringify(m)})`);
  assert.match(m.codec, /vp8/i, 'la tablette reçoit du VP8');
  assert.ok(julie.reseaux.tous['4g'].stats.octets > 20_000 && mamie.reseaux.tous['4g'].stats.octets > 20_000, 'les deux relais ont porté l\'appel');
  const appel = (await appels(fid))[0];
  assert.strictEqual(appel.answer.reseau, 'sim', 'la tablette dit qu\'elle est sur sa carte SIM');
  await raccrocher(julie, mamie, fid);
});

test('UDP bloqué chez le proche (pare-feu, certaines 4G) : l\'appel passe par le relais en TCP', async () => {
  const { julie, mamie, fid } = await familleChezMamie();
  await reseaux.equiper(julie, { bureau: { udp: false } });
  await reseaux.equiper(mamie, { wifi: {} });
  const { chezJulie } = await appelEtabli(julie, mamie);
  assert.match(chezJulie.chemin, /^relay\/tcp/, `Julie passe par le relais en TCP (${JSON.stringify(chezJulie)})`);
  assert.ok(julie.reseaux.tous.bureau.stats.tcp > 100 && julie.reseaux.tous.bureau.stats.udp === 0, 'tout est passé en TCP');
  await toujoursEnAppel(julie, mamie, 'relais TCP, 5 s plus tard', 20_000);
  await raccrocher(julie, mamie, fid);
});

test('Tunnel : le téléphone perd tout 8 s puis retrouve son réseau, l\'appel reprend sans raccrocher', { timeout: 240_000 }, async () => {
  const { julie, mamie, fid } = await familleChezMamie();
  await reseaux.equiper(julie, { '4g': {} });
  await reseaux.equiper(mamie, { wifi: {} });
  await appelEtabli(julie, mamie);
  await reseaux.brancher(julie, []);
  // Les deux le disent calmement, sans raccrocher.
  await julie.page.locator('#call-status', { hasText: 'Reconnexion' }).waitFor({ timeout: 20_000 });
  if (TABLETTE_REPREND) await mamie.page.locator('#call-status', { hasText: 'Reconnexion' }).waitFor({ timeout: 20_000 });
  await pause(3_000);
  const coupe = Date.now();
  await reseaux.brancher(julie, ['4g']);
  if (!TABLETTE_REPREND) { await finiProprement(julie, mamie, fid, 'tunnel'); return; }
  const apres = await toujoursEnAppel(julie, mamie, 'après le tunnel');
  console.log(`# Tunnel : image et son revenus des deux côtés ${Math.round((Date.now() - coupe) / 100) / 10} s après le retour du réseau.`);
  assert.match(apres.chezJulie.chemin, /^relay/);
  await ecransCalmes(julie, mamie);
  assert.strictEqual((await appels(fid)).length, 1, 'toujours le même appel');
  await raccrocher(julie, mamie, fid);
});
