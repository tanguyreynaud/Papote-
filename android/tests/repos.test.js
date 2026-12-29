// Tablette sans famille (Tanguy, 28 et 29/12) : elle cherche une minute, puis « Recommencer » ou « Éteindre ». Écran
// éteint (Repos.java) : la page dit comment la rallumer, puis passe au noir. Lancement : node --test android/tests/
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir } = require('./banc');

const ATTENTE = { state: 'welcome', step: 'pair', code: 'K7PM2Q' };
const JOURNAL = 'Installation : tablette pas reliée à une famille après 1 min';
const titre = (b) => b.texte('.welcome-title');
const bouton = (b, nom) => b.page.evaluate((n) => [...document.querySelectorAll('.welcome-choix button')].find((x) => x.textContent === n).click(), nom);
const audessus = (b) => b.page.evaluate(() => !!document.elementFromPoint(innerWidth / 2, innerHeight / 2).closest('#repos'));
async function image(b, nom) {
  if (!process.env.CAPTURES) return;
  await new Promise((r) => setTimeout(r, 600));
  await b.page.screenshot({ path: `${process.env.CAPTURES}/${nom}.png`, animations: 'disabled' });
}
async function propre(b) {
  const erreurs = (await b.appels('erreurJS')).concat(await b.appels('logError')).map((a) => a.args[0]);
  assert.deepStrictEqual(erreurs.filter((e) => e !== JOURNAL), []);
  assert.ok(erreurs.filter((e) => e === JOURNAL).length <= 1, 'noté une seule fois');
}
// L'écran de démarrage (logo) passe d'abord ; la minute part de l'état reçu.
async function sansFamille() {
  const b = await ouvrir('2026-12-29T10:00:00');
  await b.android('onStatus', ATTENTE);
  await b.avancer(58000);
  assert.strictEqual(await titre(b), 'On prépare votre tablette…');
  assert.strictEqual(await b.page.locator('.welcome button').count(), 0, 'rien à toucher pendant la recherche');
  await b.avancer(4000);
  assert.strictEqual(await titre(b), 'Aucune famille trouvée');
  return b;
}

test('une minute de recherche, puis « Recommencer » et « Éteindre » ; « Recommencer » relance une minute entière', async () => {
  const b = await sansFamille();
  try {
    assert.ok((await b.appels('logError')).some((a) => a.args[0] === JOURNAL), 'noté dans le journal pour Papote');
    assert.deepStrictEqual(await b.page.locator('.welcome-choix button').allTextContents(), ['Recommencer', 'Éteindre']);
    const trop = await b.page.evaluate(() => [...document.querySelectorAll('.welcome *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1); }).map((e) => e.className));
    assert.deepStrictEqual(trop, [], 'tout tient à l’écran');
    await image(b, 'aucune-famille');
    // Un nouveau code (15 min) ne redessine rien.
    await b.android('onStatus', { ...ATTENTE, code: 'K7PM2R' });
    await b.avancer(300);
    assert.strictEqual(await titre(b), 'Aucune famille trouvée');
    await bouton(b, 'Recommencer');
    await b.avancer(300);
    assert.strictEqual((await b.appels('chercherFamille')).length, 1);
    assert.strictEqual(await titre(b), 'On prépare votre tablette…');
    await image(b, 'recherche');
    await b.avancer(58000);
    assert.strictEqual(await titre(b), 'On prépare votre tablette…');
    await b.avancer(3000);
    assert.strictEqual(await titre(b), 'Aucune famille trouvée');
    await propre(b);
  } finally { await b.fermer(); }
});

test('« Éteindre » : comment la rallumer, puis noir ; rallumée, elle cherche de nouveau', async () => {
  const b = await sansFamille();
  try {
    await bouton(b, 'Éteindre');
    assert.strictEqual((await b.appels('eteindreEcran')).length, 1);
    await b.android('repos', { on: true });
    await b.android('repos', { on: true });
    await b.avancer(500);
    assert.strictEqual(await b.page.locator('#repos').count(), 1);
    assert.match(await b.texte('#repos'), /L’écran s’éteint.*bouton marche\/arrêt/s);
    assert.ok(await audessus(b));
    await image(b, 'eteindre');
    await b.avancer(4000);
    assert.strictEqual(await b.page.evaluate(() => getComputedStyle(document.getElementById('repos')).backgroundColor), 'rgb(0, 0, 0)');
    // Le serveur rafraîchit l'état : la page reste noire.
    await b.android('onStatus', { ...ATTENTE, code: 'K7PM2R' });
    await b.avancer(300);
    assert.ok(await audessus(b));
    await b.android('repos', { on: false });
    await b.avancer(300);
    assert.strictEqual(await b.page.locator('#repos').count(), 0);
    assert.strictEqual(await titre(b), 'On prépare votre tablette…');
    await propre(b);
  } finally { await b.fermer(); }
});

test('reliée pendant « Aucune famille trouvée » : elle s’ouvre toute seule', async () => {
  const b = await sansFamille();
  try {
    await b.android('onStatus', { state: 'welcome', step: 'atelier', nom: 'Emma', ref: 'T-004', motif: 'preparation' });
    await b.avancer(500);
    assert.strictEqual(await titre(b), 'Prête pour Emma');
    await propre(b);
  } finally { await b.fermer(); }
});

test('sans internet, la minute ne compte pas', async () => {
  const b = await ouvrir('2026-12-29T10:00:00');
  try {
    await b.android('onStatus', ATTENTE);
    await b.avancer(50000);
    await b.page.evaluate(() => { window.__etat.reseau = { wifi: '', internet: false, mobile: false, sim: true, signal: 2 }; });
    await b.android('onStatus', { ...ATTENTE, code: undefined, sansInternet: true });
    await b.avancer(60000);
    assert.match(await titre(b), /^Je cherche le réseau/);
    await b.page.evaluate(() => { window.__etat.reseau = { wifi: '', internet: true, mobile: true, sim: true, signal: 3 }; });
    await b.android('onStatus', ATTENTE);
    await b.avancer(50000);
    assert.strictEqual(await titre(b), 'On prépare votre tablette…');
    await b.avancer(12000);
    assert.strictEqual(await titre(b), 'Aucune famille trouvée');
    await propre(b);
  } finally { await b.fermer(); }
});
