// Les changements de réseau en plein appel, des deux côtés (suite de reseaux-appel.test.js, à part pour que chaque
// fichier reste court) : Wi-Fi → 4G et retour chez le proche, box → carte SIM et retour sur la tablette, Wi-Fi et 4G
// ensemble, et l'appel lancé par Mamie.

const { test, assert, brancher, chezMamie, familleChezMamie } = require('../commun');
const reseaux = require('../reseaux');
const {
  TABLETTE_REPREND, WIFI, SIM, pause, appels, julieAppelle, appelEtabli, toujoursEnAppel, ecransCalmes, finiProprement,
  raccrocher, bascule, apresBascule,
} = require('../appel-reseau');

brancher();
test.afterEach(() => reseaux.arreterTout());

test('Le proche sort de chez lui en plein appel (Wi-Fi → 4G) : l\'appel continue sur la 4G', { timeout: 240_000 }, async () => {
  const { julie, mamie, fid } = await familleChezMamie();
  await reseaux.equiper(julie, { wifi: {}, '4g': {} }, ['wifi']);
  await reseaux.equiper(mamie, { wifi: {} });
  await appelEtabli(julie, mamie);
  const avant = julie.reseaux.tous['4g'].stats.octets;
  await bascule(julie, '4g');
  await apresBascule(julie, mamie, fid, 'Wi-Fi → 4G (proche)');
  if (TABLETTE_REPREND) assert.ok(julie.reseaux.tous['4g'].stats.octets > avant + 20_000, 'l\'appel passe maintenant par la 4G de Julie');
});

test('Le proche rentre chez lui en plein appel (4G → Wi-Fi) : l\'appel continue sur le Wi-Fi', { timeout: 240_000 }, async () => {
  const { julie, mamie, fid } = await familleChezMamie();
  await reseaux.equiper(julie, { wifi: {}, '4g': {} }, ['4g']);
  await reseaux.equiper(mamie, { wifi: {} });
  await appelEtabli(julie, mamie);
  const avant = julie.reseaux.tous.wifi.stats.octets;
  await bascule(julie, 'wifi');
  await apresBascule(julie, mamie, fid, '4G → Wi-Fi (proche)');
  if (TABLETTE_REPREND) assert.ok(julie.reseaux.tous.wifi.stats.octets > avant + 20_000, 'l\'appel passe maintenant par le Wi-Fi de Julie');
});

test('La box de Mamie tombe en plein appel : la carte SIM de la tablette prend le relais, l\'appel continue', { timeout: 240_000 }, async () => {
  const { julie, mamie, fid } = await familleChezMamie();
  await reseaux.equiper(julie, { '4g': {} });
  await reseaux.equiper(mamie, { wifi: {}, '4g': {} }, ['wifi']);
  await appelEtabli(julie, mamie);
  const avant = mamie.reseaux.tous['4g'].stats.octets;
  await bascule(mamie, '4g', { trou: 2_500, etat: SIM });
  await apresBascule(julie, mamie, fid, 'box → carte SIM (tablette)');
  if (TABLETTE_REPREND) assert.ok(mamie.reseaux.tous['4g'].stats.octets > avant + 20_000, 'l\'appel passe maintenant par la carte SIM de la tablette');
});

test('La box de Mamie revient en plein appel (carte SIM → Wi-Fi) : l\'appel continue', { timeout: 240_000 }, async () => {
  const { julie, mamie, fid } = await familleChezMamie();
  await reseaux.equiper(julie, { wifi: {} });
  await reseaux.equiper(mamie, { wifi: {}, '4g': {} }, ['4g']);
  await mamie.etat({ reseau: SIM });
  await appelEtabli(julie, mamie);
  await bascule(mamie, 'wifi', { etat: WIFI });
  await apresBascule(julie, mamie, fid, 'carte SIM → Wi-Fi (tablette)');
});

test('Le proche a le Wi-Fi et la 4G en même temps : le Wi-Fi tombe, l\'appel passe sur la 4G', { timeout: 240_000 }, async () => {
  const { julie, mamie, fid } = await familleChezMamie();
  await reseaux.equiper(julie, { wifi: {}, '4g': {} }, ['wifi', '4g']);
  await reseaux.equiper(mamie, { wifi: {}, '4g': {} }, ['wifi', '4g']);
  await appelEtabli(julie, mamie);
  // Le Wi-Fi de Julie tombe sans que son téléphone perde internet (la 4G est là).
  await reseaux.brancher(julie, ['4g']);
  // Les deux chemins étaient déjà ouverts : même une tablette d'avant la reprise garde l'appel.
  await apresBascule(julie, mamie, fid, 'Wi-Fi + 4G, le Wi-Fi tombe (proche)', { memeSansReprise: true });
});

test('Mamie appelle Julie (son seul) et Julie change de réseau : c\'est la tablette qui refait la liaison, ils s\'entendent de nouveau', { timeout: 240_000 }, async () => {
  const { julie, mamie, fid } = await familleChezMamie();
  await reseaux.equiper(julie, { wifi: {}, '4g': {} }, ['wifi']);
  await reseaux.equiper(mamie, { wifi: {} });
  await chezMamie(mamie, '#view-home .call-btn', 30_000);
  await mamie.toucher('#view-home .call-btn');
  await chezMamie(mamie, '.call-person', 15_000);
  await mamie.toucher('.call-person');
  await julie.page.locator('#incoming').waitFor({ state: 'visible', timeout: 30_000 });
  await julie.page.click('#incoming-answer');
  await julie.page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor({ timeout: 20_000 });
  await mamie.page.locator('.call-title', { hasText: 'En ligne avec Julie' }).waitFor({ timeout: 20_000 });
  await reseaux.passe(julie, { images: 0, quoi: 'son de Mamie au début' });
  await reseaux.passe(mamie, { images: 0, energie: false, quoi: 'son de Julie au début' });
  await pause(4_000);

  await bascule(julie, '4g', { trou: 4_000 });
  if (!TABLETTE_REPREND) {
    await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 90_000 });
    await mamie.page.waitForFunction(() => { const c = document.querySelector('.call-out'); return !c || c.hasAttribute('hidden'); }, null, { timeout: 90_000 });
    return;
  }
  const debut = Date.now();
  await reseaux.passe(julie, { images: 0, quoi: 'son de Mamie après la bascule', delai: 45_000 });
  await reseaux.passe(mamie, { images: 0, energie: false, quoi: 'son de Julie après la bascule', delai: 30_000 });
  console.log(`# Appel de Mamie, Wi-Fi → 4G chez Julie : ils s'entendent de nouveau en ${Math.round((Date.now() - debut) / 100) / 10} s.`);
  // Rien n'a bougé à l'écran : Mamie est toujours « En ligne avec Julie », la durée de l'appel de Julie continue.
  await mamie.page.locator('.call-title', { hasText: 'En ligne avec Julie' }).waitFor({ timeout: 5_000 });
  // Plus de « Parlez normalement » depuis le 24/12 (Tanguy) : la petite ligne ne dit simplement plus « Reconnexion… ».
  await mamie.page.waitForFunction(() => { const l = document.querySelector('.call-sub'); return !!l && !/Reconnexion/.test(l.textContent); }, null, { timeout: 10_000 });
  await julie.page.locator('#call-status').waitFor({ state: 'hidden', timeout: 10_000 });
  const duree = await julie.page.locator('#call-timer').innerText();
  assert.match(duree, /^0:(0[8-9]|[1-5]\d)$/, `la durée de l'appel n'est pas repartie de zéro (${duree})`);
  assert.strictEqual((await appels(fid)).length, 1, 'toujours le même appel');
  await julie.page.click('#call-hangup');
  await mamie.page.locator('.call-title', { hasText: 'Appel terminé' }).waitFor({ timeout: 15_000 });
});
