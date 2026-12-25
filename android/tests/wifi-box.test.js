// Premier allumage sur une box (relecture Fable du 25/12, C1 et C2) : mot de passe faux, box sans internet.
// Lancement : node --test android/tests/
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir } = require('./banc');

const BOX = 'Livebox-A1B2';
const reseau = (b, r) => b.page.evaluate((x) => { window.__etat.reseau = x; }, { wifi: '', internet: false, mobile: false, sim: false, ...r });

async function essayer(motDePasse) {
  const b = await ouvrir('2026-12-30T10:00:00', { identite: { ref: 'T-006', serie: 'S', version: '2.99.148', famille: false, reliee: true }, bonjour: false });
  await reseau(b, {});
  await b.page.evaluate((ssid) => { window.__etat.reseaux = [{ ssid, level: 3, secure: true }]; }, BOX);
  await b.android('onStatus', { state: 'welcome', step: 'voyage', nom: 'Mamie Emma', ref: 'T-006', motif: 'preparation', sansInternet: true });
  await b.avancer(1500);
  await b.toucher('.welcome-btn.primary'); await b.avancer(3000);
  await b.page.evaluate(() => document.querySelector('.welcome-list .network').click()); await b.avancer(500);
  await b.page.fill('.welcome-input', motDePasse);
  await b.toucher('.welcome-btn.primary');
  return b;
}
const boutons = (b) => b.page.evaluate(() => [...document.querySelectorAll('.welcome-btn')].map((x) => x.textContent));

test('mot de passe refusé par la box : dit en quelques secondes, et gardé pour être corrigé', async () => {
  const b = await essayer('k7Xq-29fa-TTmz-0b41-zx');
  try {
    await b.avancer(2000);
    assert.ok(!(await b.visible('.welcome-error')), 'pas d’erreur avant la réponse de la box');
    await reseau(b, { refus: BOX });
    await b.avancer(2000);
    assert.strictEqual(await b.texte('.welcome-error'), 'Ce n\'est pas le bon mot de passe.');
    assert.ok(!/Connexion…|se connecte/.test(await b.texte('.welcome')), 'le refus ne reste pas sous « Connexion… »');
    await b.toucher('.welcome-btn.primary'); await b.avancer(500);
    assert.strictEqual(await b.page.inputValue('.welcome-input'), 'k7Xq-29fa-TTmz-0b41-zx');
    // Corrigé : ça marche, l'ancien refus est oublié.
    await b.page.fill('.welcome-input', 'k7Xq-29fa-TTmz-0b41-zz');
    await reseau(b, { wifi: BOX, internet: true });
    await b.toucher('.welcome-btn.primary'); await b.avancer(2000);
    assert.match(await b.texte('.welcome-ok'), /a internet/);
    await b.avancer(2000);
    assert.strictEqual((await b.appels('wifiDone')).length, 1);
  } finally { await b.fermer(); }
});

test('box sans internet : on n’accuse pas le mot de passe, et la suite vient seule quand internet revient', async () => {
  const b = await essayer('bon-mot-de-passe');
  try {
    await reseau(b, { wifi: BOX, internet: false });
    await b.avancer(36000);
    assert.strictEqual(await b.texte('.welcome-error'), 'La box n\'a pas internet.');
    assert.match(await b.texte('.welcome-suite'), /Le mot de passe est bon/);
    assert.deepStrictEqual(await boutons(b), ['Choisir un autre réseau']);
    const deborde = await b.page.evaluate(() => [...document.querySelectorAll('.welcome *')].some((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.bottom > innerHeight + 1); }));
    assert.ok(!deborde, 'tout tient à l’écran');
    await reseau(b, { wifi: BOX, internet: true });
    await b.avancer(4000);
    assert.strictEqual((await b.appels('wifiDone')).length, 1);
  } finally { await b.fermer(); }
});

test('réseau perdu de vue, sans réponse : message d’avant, au bout de 30 s', async () => {
  const b = await essayer('peut-etre');
  try {
    await b.avancer(36000);
    assert.strictEqual(await b.texte('.welcome-error'), 'La connexion n\'a pas marché.');
    assert.deepStrictEqual(await boutons(b), ['Réessayer', 'Choisir un autre réseau']);
  } finally { await b.fermer(); }
});
