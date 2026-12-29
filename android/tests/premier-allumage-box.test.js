// Premier allumage d'une tablette sur box, sans carte SIM (Tanguy, 23/12) : « Bonjour Emma » et « Commencer », le Wi-Fi de
// la box, « Nous chargeons votre famille… », l'accueil. Avec une carte SIM, rien ne change : aucun bouton (09/12).
// Lancement : node --test android/tests/premier-allumage-box.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot } = require('./banc');

const BOX = 'Livebox-A1B2';
const SANS = { wifi: '', internet: false, mobile: false, sim: false, simAbsente: true };
const VOYAGE = { state: 'welcome', step: 'voyage', nom: 'Emma', ref: 'T-006', motif: 'preparation', sansInternet: true };
const depart = (plus = {}, quand = '2027-04-02T10:00:00') => ouvrir(quand, {
  identite: { ref: 'T-006', serie: 'S', version: '2.99.151', famille: false, reliee: true }, bonjour: true, reseau: SANS,
  reseaux: [{ ssid: BOX, level: 3, secure: true }, { ssid: 'Freebox-Voisin', level: 1, secure: true }], ...plus,
});
const reseau = (b, r) => b.page.evaluate((x) => { window.__etat.reseau = x; }, { ...SANS, ...r });
// Les fondus suivent la vraie horloge : une seconde avant la photo.
async function image(b, nom) {
  if (!process.env.CAPTURES) return;
  await new Promise((r) => setTimeout(r, 1000));
  await b.page.screenshot({ path: `${process.env.CAPTURES}/${nom}.png` });
}
const titre = (b) => b.texte('.welcome-title');
const suivant = (b) => b.visible('.bonjour-suivant');
async function tient(b) {
  const trop = await b.page.evaluate(() => [...document.querySelectorAll('.welcome *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1); }).map((e) => e.className));
  assert.deepStrictEqual(trop, [], 'tout tient à l’écran');
}
async function propre(b) {
  assert.deepStrictEqual((await b.appels('erreurJS')).concat(await b.appels('logError')), [], 'erreurs');
}

test('du premier allumage à l’accueil : Bonjour, Commencer, Wi-Fi, famille, et un seul Bonjour', async () => {
  const b = await depart();
  try {
    await b.android('onFamily', { people: ['Julie', 'Thomas', 'Léa', 'Marc', 'Inès'].map((name) => ({ uid: name, name, tel: '0600000000' })), faces: {} });
    await b.android('onStatus', VOYAGE);
    await b.avancer(2000);
    assert.strictEqual(await b.texte('.bonjour-titre'), 'Bonjour Emma');
    assert.strictEqual(await b.page.locator('.bonjour-visage').count(), 5);
    assert.match(await b.texte('.bonjour-sub'), /relier la tablette à votre box/);
    assert.ok(await suivant(b));
    await tient(b); await image(b, '1-bonjour');
    // Personne ne touche : il reste, sans rien noter d'anormal ; toucher à côté du bouton ne fait rien.
    await b.avancer(5 * 60000);
    await b.page.mouse.click(40, 400);
    await b.avancer(500);
    assert.strictEqual(await b.texte('.bonjour-titre'), 'Bonjour Emma');
    assert.strictEqual((await b.appels('bonjourDit')).length, 0);
    await b.toucher('.bonjour-suivant'); await b.avancer(500);
    assert.strictEqual((await b.appels('bonjourDit')).length, 1);
    assert.strictEqual(await titre(b), 'Le Wi-Fi de votre box');
    await tient(b); await image(b, '2-wifi');
    await b.toucher('.welcome-btn.primary'); await b.avancer(3000);
    await image(b, '3-reseaux');
    // Android redit son état : la liste ouverte ne se referme pas.
    await b.android('onStatus', { ...VOYAGE, sansInternet: false }); await b.avancer(3500);
    assert.ok(await b.visible('.welcome-list .network'));
    await b.page.evaluate(() => document.querySelector('.welcome-list .network').click()); await b.avancer(500);
    await b.page.fill('.welcome-input', 'k7Xq-29fa'); await image(b, '4-mot-de-passe');
    await b.toucher('.welcome-btn.primary');
    await reseau(b, { wifi: BOX, internet: true });
    await b.avancer(1600); await image(b, '5-connectee');
    await b.avancer(3000);
    // Android n'a encore rien répondu : l'écran suivant est déjà là.
    assert.strictEqual((await b.appels('wifiDone')).length, 1);
    assert.strictEqual(await titre(b), 'Nous chargeons votre famille…');
    await tient(b); await image(b, '6-famille');
    await b.android('onStatus', { ...VOYAGE, sansInternet: false }); await b.avancer(1000);
    assert.strictEqual(await titre(b), 'Nous chargeons votre famille…');
    await b.android('onPosts', { ...lot([]), familyName: 'Emma' });
    await b.android('onStatus', { state: 'ok' }); await b.avancer(7000);
    assert.ok(!(await b.visible('.welcome')), 'l’accueil');
    assert.strictEqual((await b.appels('bonjourDit')).length, 1, 'pas de deuxième Bonjour');
    await image(b, '7-accueil');
    await propre(b);
  } finally { await b.fermer(); }
});

test('« Commencer » touché avant qu’Android se dise hors ligne : droit au Wi-Fi', async () => {
  const b = await depart();
  try {
    await b.android('onStatus', { ...VOYAGE, sansInternet: false }); await b.avancer(2500);
    await b.toucher('.bonjour-suivant'); await b.avancer(300);
    assert.strictEqual(await titre(b), 'Le Wi-Fi de votre box');
    await b.toucher('.welcome-btn.primary'); await b.avancer(3000);
    await b.android('onStatus', VOYAGE); await b.avancer(300);
    assert.ok(await b.visible('.welcome-list .network'), 'la liste ouverte reste');
    await propre(b);
  } finally { await b.fermer(); }
});

test('avec une carte SIM : aucun bouton, même si Android la voit en retard', async () => {
  for (const debut of [{ sim: true, simAbsente: false }, { sim: false, simAbsente: false }, SANS]) {
    const b = await depart({ reseau: { ...SANS, ...debut } });
    try {
      await b.android('onStatus', VOYAGE); await b.avancer(2500);
      assert.strictEqual(await suivant(b), debut === SANS);
      await reseau(b, { sim: true, simAbsente: false, signal: 2 }); await b.avancer(1000);
      assert.ok(!(await suivant(b)));
      assert.match(await b.texte('.bonjour-sub'), /vous souhaite la bienvenue/);
      await b.avancer(6000);
      assert.strictEqual(await titre(b), 'Je cherche le réseau…');
      await reseau(b, { sim: true, simAbsente: false, mobile: true, internet: true }); await b.avancer(4000);
      assert.strictEqual(await titre(b), 'On prépare votre tablette…');
      await propre(b);
    } finally { await b.fermer(); }
  }
});

test('internet arrive tout seul pendant « Bonjour » : la suite sans toucher', async () => {
  const b = await depart();
  try {
    await b.android('onStatus', VOYAGE); await b.avancer(3000);
    assert.ok(await suivant(b));
    await reseau(b, { wifi: BOX, internet: true }); await b.avancer(7000);
    assert.strictEqual(await titre(b), 'Nous chargeons votre famille…');
    await propre(b);
  } finally { await b.fermer(); }
});

test('sans prénom : jamais de « Bonjour », le Wi-Fi tout de suite', async () => {
  const b = await depart();
  try {
    await b.android('onStatus', { ...VOYAGE, nom: 'Votre proche' }); await b.avancer(8000);
    assert.ok(!(await b.visible('.bonjour')));
    assert.strictEqual(await titre(b), 'Le Wi-Fi de votre box');
    await propre(b);
  } finally { await b.fermer(); }
});

test('réparation : le Wi-Fi de la maison est gardé, pas de « Commencer »', async () => {
  const b = await depart();
  try {
    await b.android('onStatus', { ...VOYAGE, motif: 'reparation' }); await b.avancer(2500);
    assert.strictEqual(await b.texte('.bonjour-titre'), 'Bonjour Emma');
    assert.ok(!(await suivant(b)));
    await propre(b);
  } finally { await b.fermer(); }
});

test('allumée à 23 h 30 : « Bonjour » passe quand même avant le Wi-Fi', async () => {
  const b = await depart({}, '2027-04-02T23:30:00');
  try {
    await b.android('onStatus', VOYAGE); await b.avancer(2500);
    assert.ok(await suivant(b));
    await propre(b);
  } finally { await b.fermer(); }
});

// Tanguy, 29/12 : la brancher est une étape avant le Wi-Fi.
const pasBranchee = async (b) => { await b.etat({ secteur: false }); };
test('box, pas branchée : Bonjour, « Branchez la tablette », et le Wi-Fi tout seul au branchement', async () => {
  const b = await depart();
  try {
    await pasBranchee(b);
    await b.android('onStatus', VOYAGE); await b.avancer(2500);
    await b.toucher('.bonjour-suivant'); await b.avancer(300);
    assert.strictEqual(await titre(b), 'Branchez la tablette');
    await tient(b); await image(b, '1b-brancher');
    // Le 2e toucher d'un double toucher ne saute pas l'étape ; Android qui redit son état non plus ; elle tient.
    await b.page.evaluate(() => document.querySelector('.welcome-lien').click()); await b.avancer(500);
    await b.android('onStatus', { ...VOYAGE, sansInternet: false }); await b.avancer(3 * 60000);
    assert.strictEqual(await titre(b), 'Branchez la tablette');
    await b.etat({ secteur: true }); await b.android('onPower', { plugged: true }); await b.avancer(700);
    assert.strictEqual(await titre(b), 'Le Wi-Fi de votre box');
    // Débranchée ensuite : on ne revient pas en arrière.
    await pasBranchee(b); await b.android('onPower', { plugged: false }); await b.avancer(2000);
    assert.strictEqual(await titre(b), 'Le Wi-Fi de votre box');
    assert.strictEqual((await b.appels('bonjourDit')).length, 1);
    await propre(b);
  } finally { await b.fermer(); }
});

test('câble perdu : « Continuer sans brancher », ou la suite toute seule au bout de 10 minutes', async () => {
  for (const toucher of [true, false]) {
    const b = await depart();
    try {
      await pasBranchee(b);
      await b.android('onStatus', VOYAGE); await b.avancer(2500);
      await b.toucher('.bonjour-suivant'); await b.avancer(1500);
      if (toucher) { await b.toucher('.welcome-lien'); await b.avancer(300); } else await b.avancer(10 * 60000);
      assert.strictEqual(await titre(b), 'Le Wi-Fi de votre box');
      await propre(b);
    } finally { await b.fermer(); }
  }
});

test('carte SIM, pas branchée : Bonjour, « Branchez la tablette », puis la suite, au plus tard après 2 minutes', async () => {
  for (const branche of [true, false]) {
    const b = await depart({ reseau: { ...SANS, sim: true, simAbsente: false, mobile: true, internet: true } });
    try {
      await pasBranchee(b);
      await b.android('onStatus', { ...VOYAGE, sansInternet: false }); await b.avancer(9000);
      assert.strictEqual(await titre(b), 'Branchez la tablette');
      if (branche) { await b.etat({ secteur: true }); await b.avancer(700); } else await b.avancer(2 * 60000);
      assert.strictEqual(await titre(b), 'On prépare votre tablette…');
      await propre(b);
    } finally { await b.fermer(); }
  }
});
