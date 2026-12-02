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

/** L'appareil perd son réseau `trou` ms, puis se retrouve sur `vers` (comme en passant du Wi-Fi à la 4G). */
async function bascule(t, vers, { trou = 1_200, etat = null } = {}) {
  await reseaux.brancher(t, []);
  await pause(trou);
  await reseaux.brancher(t, [vers]);
  if (etat) await t.etat({ reseau: etat });
}

/** Après une bascule : l'appel continue (tablette à jour), ou finit proprement (tablette d'avant). */
async function apresBascule(julie, mamie, fid, quoi, { cheminJulie = null, cheminMamie = null } = {}) {
  const debut = Date.now();
  if (!TABLETTE_REPREND) { await finiProprement(julie, mamie, fid, quoi); return null; }
  const apres = await toujoursEnAppel(julie, mamie, quoi);
  console.log(`# ${quoi} : image et son revenus des deux côtés en ${Math.round((Date.now() - debut) / 100) / 10} s.`);
  if (cheminJulie) assert.match(apres.chezJulie.chemin, cheminJulie, `chemin de Julie (${JSON.stringify(apres.chezJulie)})`);
  if (cheminMamie) assert.match(apres.chezMamie.chemin, cheminMamie, `chemin de Mamie (${JSON.stringify(apres.chezMamie)})`);
  await ecransCalmes(julie, mamie);
  assert.strictEqual((await appels(fid)).length, 1, 'toujours le même appel');
  await raccrocher(julie, mamie, fid);
  return apres;
}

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
  await apresBascule(julie, mamie, fid, 'Wi-Fi + 4G, le Wi-Fi tombe (proche)');
});

test('Le téléphone du proche n\'a plus de réseau pour de bon : chacun raccroche tout seul au bout de 30 s, sans écran bloqué', { timeout: 300_000 }, async () => {
  const { julie, mamie, fid } = await familleChezMamie();
  await reseaux.equiper(julie, { '4g': {} });
  await reseaux.equiper(mamie, { wifi: {} });
  await appelEtabli(julie, mamie);
  const debut = Date.now();
  await reseaux.brancher(julie, []);
  await julie.page.locator('#call-status', { hasText: 'Reconnexion' }).waitFor({ timeout: 20_000 });
  // Julie, de son côté, sans réseau : « La connexion vidéo a échoué », puis l'écran se ferme (guetté dès maintenant :
  // les deux raccrochent à peu près au même moment).
  let dureeJulie = 0;
  const finJulie = julie.page.locator('#call-status', { hasText: 'La connexion vidéo a échoué' }).waitFor({ timeout: 70_000 })
    .then(() => { dureeJulie = Date.now() - debut; });
  finJulie.catch(() => {});
  // La tablette attend le proche 30 s (plus le temps de s'apercevoir de la coupure), pas plus.
  await mamie.page.locator('#call-status', { hasText: 'La connexion a été perdue' }).waitFor({ timeout: 60_000 })
    .catch(async () => assert.fail(`La tablette ne dit pas que la connexion est perdue.\n${await diagnostic(mamie)}`));
  const dureeMamie = Date.now() - debut;
  await mamie.page.locator('#call-view').waitFor({ state: 'hidden', timeout: 15_000 });
  assert.strictEqual(await mamie.visible('#view-home'), true, 'Mamie retrouve son accueil');
  assert.strictEqual(await mamie.page.evaluate(() => { const v = document.getElementById('call-local'); return !!(v.srcObject && v.srcObject.getTracks().some((t) => t.readyState === 'live')); }), false, 'caméra de Mamie éteinte');
  if (TABLETTE_REPREND) assert.ok(dureeMamie > 25_000 && dureeMamie < 55_000, `la tablette a attendu environ 30 s (${Math.round(dureeMamie / 1000)} s)`);
  await finJulie;
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  assert.ok(dureeJulie > 25_000 && dureeJulie < 55_000, `le téléphone a attendu environ 30 s (${Math.round(dureeJulie / 1000)} s)`);
  console.log(`# Plus de réseau : la tablette a raccroché au bout de ${Math.round(dureeMamie / 1000)} s, le téléphone au bout de ${Math.round(dureeJulie / 1000)} s.`);
  // Le réseau revient : l'appel est bien terminé dans la base, la tablette redevient libre pour Julie.
  await reseaux.brancher(julie, ['4g']);
  await g.attendreBase(async () => (await appels(fid)).every((a) => a.state === 'ended'), 'appel terminé dans la base', 30_000);
  await julie.page.locator('#tile-call:not([disabled])').waitFor({ timeout: 30_000 });
});

test('Réseau lent et qui perd des paquets (4G faible) : l\'appel tient, image et son continuent, personne ne raccroche', { timeout: 240_000 }, async () => {
  const { julie, mamie, fid } = await familleChezMamie();
  await reseaux.equiper(julie, { '4g': {} });
  await reseaux.equiper(mamie, { '4g': {} });
  await mamie.etat({ reseau: SIM });
  await appelEtabli(julie, mamie);
  // 150 ms de plus à chaque passage (300 ms aller-retour par appareil) et 8 % de paquets perdus, des deux côtés.
  for (const t of [julie, mamie]) { t.reseaux.tous['4g'].ralentir(150); t.reseaux.tous['4g'].perdre(0.08); }
  await pause(6_000);
  const apres = await toujoursEnAppel(julie, mamie, '4G faible depuis 6 s', 30_000);
  assert.ok(apres.chezJulie.rtt === null || apres.chezJulie.rtt > 200, `le retard est bien là (${JSON.stringify(apres.chezJulie)})`);
  await pause(6_000);
  await toujoursEnAppel(julie, mamie, '4G faible depuis 15 s', 30_000);
  // Très mauvais un instant (30 % de pertes, 400 ms) : toujours pas de raccroché.
  for (const t of [julie, mamie]) { t.reseaux.tous['4g'].ralentir(400); t.reseaux.tous['4g'].perdre(0.3); }
  await pause(8_000);
  assert.strictEqual(await julie.page.locator('#call').isVisible(), true, 'Julie toujours en appel sur un très mauvais réseau');
  assert.strictEqual(await mamie.visible('#call-view'), true, 'Mamie toujours en appel sur un très mauvais réseau');
  for (const t of [julie, mamie]) { t.reseaux.tous['4g'].ralentir(0); t.reseaux.tous['4g'].perdre(0); }
  await toujoursEnAppel(julie, mamie, 'réseau redevenu bon', 40_000);
  await ecransCalmes(julie, mamie);
  await raccrocher(julie, mamie, fid);
});

test('Appel très long : les accès au relais ne valent plus, la liaison tombe et se refait avec des accès neufs', { timeout: 240_000 }, async () => {
  const { julie, mamie, fid } = await familleChezMamie();
  await reseaux.equiper(julie, { '4g': {} });
  await reseaux.equiper(mamie, { wifi: {} });
  await appelEtabli(julie, mamie);
  // Comme au bout des 4 heures : le relais ne reconnaît plus les anciens identifiants, de part et d'autre.
  julie.reseaux.tous['4g'].revoquer();
  mamie.reseaux.tous.wifi.revoquer();
  await reseaux.brancher(julie, ['4g']);
  await reseaux.brancher(mamie, ['wifi']);
  await apresBascule(julie, mamie, fid, 'accès au relais périmés');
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
  await mamie.page.locator('.call-sub', { hasText: 'Parlez normalement' }).waitFor({ timeout: 10_000 });
  await julie.page.locator('#call-status').waitFor({ state: 'hidden', timeout: 10_000 });
  const duree = await julie.page.locator('#call-timer').innerText();
  assert.match(duree, /^0:(0[8-9]|[1-5]\d)$/, `la durée de l'appel n'est pas repartie de zéro (${duree})`);
  assert.strictEqual((await appels(fid)).length, 1, 'toujours le même appel');
  await julie.page.click('#call-hangup');
  await mamie.page.locator('.call-title', { hasText: 'Appel terminé' }).waitFor({ timeout: 15_000 });
});
