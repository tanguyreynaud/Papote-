// Accueil « Proches à appeler » (14/12) : 2e accueil choisi par la famille (options.accueil = 'visages').
// Vérifié : sans le réglage rien ne change ; avec, les proches joignables s'affichent deux à la fois dans l'ordre
// d'appel, les flèches font défiler, un toucher appelle tout de suite par la ligne, le doigt déjà parti n'appelle
// personne, « Jeux » et le SOS restent, personne à appeler = accueil habituel, et le réglage s'enlève sans rien laisser.
// Lancement : node --test android/tests/accueil-visages.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot, envoi } = require('./banc');

const P = (uid, name, plus) => ({ uid, name, tel: '06' + String(uid.length * 11111111).slice(0, 8), ...plus });
const CINQ = [P('julie', 'Julie', { responsable: true }), P('thomas', 'Thomas'), P('anne', 'Anne'), P('lucas', 'Lucas'), P('emma', 'Emma')];
const vues = (n) => Array.from({ length: n }, () => envoi({ seen: true }));
const options = (plus) => ({ lecture: true, sos: true, meteo: true, rappelsAccueil: true, ...plus });

async function erreurs(b) {
  return (await b.appels('erreurJS')).concat(await b.appels('logError')).map((a) => a.args.join(' '));
}
async function demarrer(b, opts, people = CINQ) {
  await b.android('onStatus', { state: 'ok' });
  await b.android('onPosts', lot(vues(4), { options: options(opts) }));
  await b.android('onFamily', { faces: {}, birthdays: [], people });
  await b.avancer(2500);
}
const noms = (b) => b.page.evaluate(() => [...document.querySelectorAll('#home-visages .hv-nom')].map((e) => e.textContent));

test('sans le réglage : l\'accueil habituel, aucun visage', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, {});
    assert.ok(await b.visible('#view-home .call-btn'), '« Appeler » est là');
    assert.ok(!(await b.visible('#home-visages')), 'pas de visages');
    assert.ok(!(await b.visible('#home-bande')), 'pas de bandeau');
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('avec le réglage : deux visages dans l\'ordre d\'appel, flèches, heure et date toujours visibles', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, { accueil: 'visages' });
    assert.deepStrictEqual(await noms(b), ['Julie', 'Thomas']);
    assert.ok(!(await b.visible('#view-home .call-btn')), '« Appeler » laisse la place aux visages');
    assert.ok(await b.visible('#clock') && await b.visible('#date'), 'l\'heure et la date sont dans le bandeau');
    assert.ok(await b.visible('#sos-btn'), 'le SOS reste');
    const fleches = await b.page.evaluate(() => [...document.querySelectorAll('.hv-fleche')].map((f) => /cachee/.test(f.className)));
    assert.deepStrictEqual(fleches, [true, false], 'au début, seule la flèche de droite');
    await b.toucher('.hv-fleche:not(.cachee)');
    assert.deepStrictEqual(await noms(b), ['Anne', 'Lucas']);
    await b.toucher('.hv-fleche:last-of-type');
    assert.deepStrictEqual(await noms(b), ['Emma']);
    // Une minute sans toucher : retour aux deux premiers.
    await b.avancer(61000);
    assert.deepStrictEqual(await noms(b), ['Julie', 'Thomas']);
    // Rien ne dépasse de l'écran.
    const dehors = await b.page.evaluate(() => [...document.querySelectorAll('#home-visages *, #clock, #date')].filter((e) => {
      const r = e.getBoundingClientRect(); return r.width && (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight);
    }).length);
    assert.strictEqual(dehors, 0);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('un toucher sur un visage appelle tout de suite par la ligne ; le doigt déjà parti n\'appelle personne', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, { accueil: 'visages' });
    await b.toucher('.hv-carte:nth-of-type(2)');
    const appels = await b.appels('phoneCall');
    assert.strictEqual(appels.length, 1, 'un appel est parti');
    assert.ok(await b.visible('.call-out'), 'l\'écran d\'appel est là');
    // « Raccrocher » : l'accueil revient sous le doigt ; un toucher tout de suite après n'appelle personne.
    await b.avancer(1500);
    await b.toucher('.call-hangup');
    await b.page.evaluate(() => window.Papote.onGsm({ etat: 'fin', cause: 'raccroche' }));
    for (let i = 0; i < 60 && await b.visible('.call-out'); i++) await b.avancer(200);
    assert.ok(await b.visible('#home-visages'), 'les visages sont revenus');
    await b.vider();
    await b.toucher('.hv-carte');
    assert.strictEqual((await b.appels('phoneCall')).length, 0, 'toucher trop tôt : pas d\'appel');
    await b.avancer(1500);
    await b.toucher('.hv-carte');
    assert.strictEqual((await b.appels('phoneCall')).length, 1, 'ensuite, l\'appel part');
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('« Jeux » reste dans le bandeau ; personne à appeler ou réglage enlevé : l\'accueil habituel revient', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, { accueil: 'visages', jeux: { paires: true, mots: true } });
    assert.ok(await b.visible('.jeux-btn'), '« Jeux » est là');
    await b.toucher('.jeux-btn');
    assert.ok(await b.visible('#view-jeux'), 'les jeux s\'ouvrent');
    await b.toucher('.jx-bas .jx-btn'); // Accueil
    // Plus aucun proche avec un numéro : accueil habituel.
    await b.android('onFamily', { faces: {}, birthdays: [], people: [{ uid: 'julie', name: 'Julie' }] });
    assert.ok(!(await b.visible('#home-visages')), 'plus de visages sans numéro');
    assert.ok(!(await b.page.evaluate(() => document.getElementById('view-home').classList.contains('visages'))));
    await b.android('onFamily', { faces: {}, birthdays: [], people: CINQ });
    assert.ok(await b.page.evaluate(() => !!document.getElementById('home-visages')), 'ils reviennent');
    // La famille remet l'accueil habituel.
    await b.android('onPosts', lot(vues(4), { options: options({}) }));
    assert.ok(!(await b.page.evaluate(() => !!document.getElementById('home-visages') || !!document.getElementById('home-bande'))), 'rien ne reste');
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});
