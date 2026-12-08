// Les réseaux pendant un appel, des deux côtés, entre la vraie app famille et la vraie page d'appels de la tablette :
// 4G seule (relais obligatoire), Wi-Fi seul, 4G + Wi-Fi, bascule en plein appel, coupure puis retour, réseau lent ou
// qui perd des paquets, UDP bloqué (relais en TCP), identifiants du relais périmés (appel très long), appli passée
// derrière sur iPhone. Chaque réseau est un faux relais que l'essai coupe ou abîme (reseaux.js) ; à chaque étape on
// vérifie que de VRAIES images et du VRAI son arrivent (images décodées, énergie du son reçu), pas seulement qu'une
// piste existe (essai iPhone du 02/12 : la piste était là, vide).
//
// Tablette pas encore à jour (branche de la tablette sans la reprise de liaison) : les mêmes scénarios vérifient
// alors l'ancien comportement attendu, l'appel finit proprement des deux côtés, sans écran bloqué.

const { test, assert, g, brancher, familleChezMamie, diagnostic } = require('../commun');
const reseaux = require('../reseaux');
const {
  TABLETTE_REPREND, WIFI, SIM, pause, appels, julieAppelle, appelEtabli, toujoursEnAppel, ecransCalmes, finiProprement,
  raccrocher, bascule, apresBascule,
} = require('../appel-reseau');

brancher();
test.afterEach(() => reseaux.arreterTout());

test('4G des deux côtés : la liaison passe par le relais, image et son dans les deux sens', async () => {
  const { julie, mamie, fid } = await familleChezMamie();
  await reseaux.equiper(julie, { '4g': {} });
  await reseaux.equiper(mamie, { '4g': {} });
  await mamie.etat({ reseau: SIM });
  const { chezJulie, chezMamie: m } = await appelEtabli(julie, mamie);
  assert.match(chezJulie.chemin, /^relay\//, `Julie passe par le relais (${JSON.stringify(chezJulie)})`);
  assert.match(m.chemin, /^relay\//, `Mamie passe par le relais (${JSON.stringify(m)})`);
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
  // Le navigateur ne remesure l'aller-retour qu'à ses vérifications de liaison (toutes les 5 s environ) et, avec 8 % de
  // pertes de chaque côté, l'une d'elles peut se perdre : relevé lu de nouveau (toujours en appel à chaque fois), 20 s
  // au plus, avant de conclure que le retard manque (CI du lot s, 08/12 : rtt encore à 2 ms au premier relevé).
  let apres = await toujoursEnAppel(julie, mamie, '4G faible depuis 6 s', 30_000);
  for (const fin = Date.now() + 20_000; apres.chezJulie.rtt !== null && apres.chezJulie.rtt <= 200 && Date.now() < fin;) {
    await pause(2_000);
    apres = await toujoursEnAppel(julie, mamie, '4G faible, retard relu', 30_000);
  }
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

// Ce qu'un iPhone fait quand on quitte l'appli en plein appel (message lu, écran verrouillé) : la page passe derrière,
// la caméra et le micro sont repris par le téléphone, l'image de Mamie se met en pause, et le réseau peut changer
// pendant ce temps. Au retour, tout doit repartir seul. (Le vrai iPhone reste à essayer en vrai : liste de vendredi.)
test('Le proche quitte l\'appli 6 s en plein appel (comme un iPhone) : au retour, caméra, micro, image et son repartent seuls', { timeout: 240_000 }, async () => {
  const { julie, mamie, fid } = await familleChezMamie();
  await reseaux.equiper(julie, { wifi: {}, '4g': {} }, ['wifi']);
  await reseaux.equiper(mamie, { wifi: {} });
  await julie.page.evaluate(() => {
    window.__captures = [];
    const vrai = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => { const f = await vrai(c); window.__captures.push(f); return f; };
  });
  await appelEtabli(julie, mamie);
  const avant = await julie.page.evaluate(() => window.__captures.length);
  assert.ok(avant >= 1, 'la caméra de Julie a été demandée');
  await julie.page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => window.__derriere ? 'hidden' : 'visible' });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => !!window.__derriere });
    window.__derriere = true;
    document.dispatchEvent(new Event('visibilitychange'));
    window.__captures.forEach((f) => f.getTracks().forEach((t) => t.stop()));
    document.querySelectorAll('video, audio').forEach((l) => { if (l.srcObject) l.pause(); });
  });
  await reseaux.brancher(julie, []);
  await pause(6_000);
  await reseaux.brancher(julie, ['4g']);
  const retour = Date.now();
  await julie.page.evaluate(() => { window.__derriere = false; document.dispatchEvent(new Event('visibilitychange')); });
  if (!TABLETTE_REPREND) { await finiProprement(julie, mamie, fid, 'retour d\'arrière-plan'); return; }
  const apres = await toujoursEnAppel(julie, mamie, 'retour dans l\'appli');
  console.log(`# Retour dans l'appli : image et son revenus des deux côtés en ${Math.round((Date.now() - retour) / 100) / 10} s.`);
  assert.match(apres.chezJulie.chemin, /^relay/);
  const etat = await julie.page.evaluate(() => ({
    captures: window.__captures.length,
    vivantes: window.__captures[window.__captures.length - 1].getTracks().filter((t) => t.readyState === 'live').map((t) => t.kind).sort(),
    enPause: [...document.querySelectorAll('#call video')].filter((l) => l.srcObject && l.offsetParent && l.paused).map((l) => l.id),
  }));
  assert.ok(etat.captures > avant, `la caméra et le micro ont été redemandés au retour (${JSON.stringify(etat)})`);
  assert.deepStrictEqual(etat.vivantes, ['audio', 'video'], 'caméra et micro de nouveau allumés');
  assert.deepStrictEqual(etat.enPause, [], 'aucune image restée en pause chez Julie');
  await ecransCalmes(julie, mamie);
  assert.strictEqual((await appels(fid)).length, 1, 'toujours le même appel');
  await raccrocher(julie, mamie, fid);
});

// Le même départ sans que le réseau bouge (un message lu, 5 s) : l'appli refait la liaison par précaution au retour.
// L'appel doit continuer sans un mot à l'écran, y compris avec une tablette d'avant la reprise, qui ne répond pas à
// cette précaution.
test('Le proche quitte l\'appli 5 s sans changer de réseau : l\'appel continue, avec une tablette à jour ou non', { timeout: 240_000 }, async () => {
  const { julie, mamie, fid } = await familleChezMamie();
  await reseaux.equiper(julie, { '4g': {} });
  await reseaux.equiper(mamie, { wifi: {} });
  await appelEtabli(julie, mamie);
  await julie.page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => window.__derriere ? 'hidden' : 'visible' });
    window.__derriere = true;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await pause(5_000);
  await julie.page.evaluate(() => { window.__derriere = false; document.dispatchEvent(new Event('visibilitychange')); });
  await toujoursEnAppel(julie, mamie, 'juste après le retour', 20_000);
  // Une précaution restée sans réponse ne doit pas finir par raccrocher : on regarde encore 40 s plus tard.
  await pause(40_000);
  await toujoursEnAppel(julie, mamie, '45 s après le retour', 20_000);
  await ecransCalmes(julie, mamie);
  assert.strictEqual((await appels(fid)).length, 1, 'toujours le même appel');
  await raccrocher(julie, mamie, fid);
});
