// Premier allumage sur une box (relecture Fable du 25/12, C1 et C2) : mot de passe faux, box sans internet.
// Lancement : node --test android/tests/
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot } = require('./banc');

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
    assert.strictEqual(await b.texte('.welcome-title'), 'C’est connecté !');
    assert.match(await b.texte('.welcome-sub'), /Livebox-A1B2.*signal très bon/);
    await b.avancer(3000);
    assert.strictEqual((await b.appels('wifiDone')).length, 1);
  } finally { await b.fermer(); }
});

test('au clavier : tout tient au-dessus de lui, « Entrée » connecte, un mot de passe trop court est dit tout de suite', async () => {
  const b = await essayer('court');
  try {
    await b.avancer(300);
    assert.strictEqual(await b.texte('.welcome-error'), 'Le mot de passe a au moins 8 caractères.');
    assert.strictEqual((await b.appels('wifiConnect')).length, 0);
    // Papote est en plein écran : le clavier couvre la moitié basse, la page ne rétrécit pas.
    const bas = await b.page.evaluate(() => Math.max(...[...document.querySelectorAll('.welcome-mdp-ligne, .welcome-error')].map((e) => e.getBoundingClientRect().bottom)) / innerHeight);
    assert.ok(bas <= 0.53, `au-dessus du clavier (${bas})`);
    // Clavier fermé : le mot de passe revient au milieu de l'écran, sous le logo.
    const milieu = (libre) => b.page.evaluate((l) => {
      const t = document.querySelector('.welcome-title').getBoundingClientRect().top, e = document.querySelector('.welcome-error').getBoundingClientRect().bottom;
      return ((t + e) / 2 - (document.querySelector('.welcome-head').getBoundingClientRect().bottom + innerHeight * l) / 2) / innerHeight;
    }, libre);
    assert.ok(Math.abs(await milieu(0.5)) < 0.05, `centré au-dessus du clavier (${await milieu(0.5)})`);
    await b.page.evaluate(() => window.PapoteBienvenue.clavier(0)); await b.page.waitForTimeout(300);
    assert.ok(Math.abs(await milieu(1)) < 0.05, `centré, clavier fermé (${await milieu(1)})`);
    await b.page.fill('.welcome-input', 'k7Xq-29fa');
    await b.page.press('.welcome-input', 'Enter'); await b.avancer(300);
    assert.deepStrictEqual((await b.appels('wifiConnect')).map((a) => a.args), [[BOX, 'k7Xq-29fa']]);
    assert.strictEqual(await b.texte('.welcome-title'), 'Connexion…');
  } finally { await b.fermer(); }
});

test('box sans internet : on n’accuse pas le mot de passe, et la suite vient seule quand internet revient', async () => {
  const b = await essayer('bon-mot-de-passe');
  try {
    await reseau(b, { wifi: BOX, internet: false });
    await b.avancer(36000);
    assert.strictEqual(await b.texte('.welcome-error'), 'La box n\'a pas internet.');
    assert.match(await b.texte('.welcome-suite'), /Le mot de passe est bon/);
    assert.deepStrictEqual(await boutons(b), ['Retour']);
    const deborde = await b.page.evaluate(() => [...document.querySelectorAll('.welcome *')].some((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.bottom > innerHeight + 1); }));
    assert.ok(!deborde, 'tout tient à l’écran');
    await reseau(b, { wifi: BOX, internet: true });
    await b.avancer(5000);
    assert.strictEqual((await b.appels('wifiDone')).length, 1);
  } finally { await b.fermer(); }
});

test('réseau perdu de vue, sans réponse : message d’avant, au bout de 30 s', async () => {
  const b = await essayer('peut-etre-pas');
  try {
    await b.avancer(36000);
    assert.strictEqual(await b.texte('.welcome-error'), 'La connexion n\'a pas marché.');
    assert.deepStrictEqual(await boutons(b), ['Réessayer', 'Retour']);
  } finally { await b.fermer(); }
});

test('ouvert depuis l’accueil : le champ du mot de passe garde toute sa largeur', async () => {
  const b = await ouvrir('2027-04-02T10:00:00', { reseau: { wifi: '', internet: false, mobile: false, sim: true }, reseaux: [{ ssid: 'Bbox-Un-Nom-De-Reseau-Vraiment-Long', level: 3, secure: true }] });
  try {
    await b.android('onPosts', { ...lot([]), familyName: 'Emma' });
    await b.android('onStatus', { state: 'ok' }); await b.avancer(1000);
    await b.page.evaluate(() => window.PapoteBienvenue.openWifi()); await b.avancer(500);
    await b.toucher('.welcome-btn.primary'); await b.avancer(3000);
    await b.toucher('.network'); await b.avancer(1700);
    const l = await b.page.evaluate(() => document.querySelector('.welcome-input').getBoundingClientRect().width / innerWidth);
    assert.ok(l > 0.4, `largeur ${l}`);
    assert.deepStrictEqual(await b.appels('erreurJS'), []);
  } finally { await b.fermer(); }
});

// Tanguy, 29/12 : « ça ne met pas la qualité du réseau ».
test('qualité du Wi-Fi : un mot par réseau dans la liste, puis une fois connectée ; un conseil si le signal est faible', async () => {
  const b = await ouvrir('2027-04-02T10:00:00', { reseau: { wifi: '', internet: false, mobile: false, sim: true }, reseaux: [3, 2, 1, 0].map((level) => ({ ssid: 'Box-' + level, level, secure: true })) });
  try {
    await b.android('onPosts', { ...lot([]), familyName: 'Emma' });
    await b.android('onStatus', { state: 'ok' }); await b.avancer(1000);
    await b.page.evaluate(() => window.PapoteBienvenue.openWifi()); await b.avancer(500);
    await b.toucher('.welcome-btn.primary'); await b.avancer(3000);
    assert.deepStrictEqual(await b.page.evaluate(() => [...document.querySelectorAll('.network .wifi-qualite')].map((e) => e.textContent)), ['Très bon', 'Bon', 'Moyen', 'Faible']);
    assert.ok(!(await b.visible('.welcome-rail')), 'quatre réseaux : pas de flèches');
    await b.toucher('.network:last-child'); await b.avancer(500);
    await b.page.fill('.welcome-input', 'motdepasse'); await b.toucher('.welcome-mdp-ligne .primary');
    await reseau(b, { wifi: 'Box-0', internet: true, niveau: 0 }); await b.avancer(2000);
    assert.strictEqual((await b.texte('.welcome-sub')).replace(/\s/g, ' '), '« Box-0 », signal faible.');
    assert.match(await b.texte('.welcome'), /Rapprochez la tablette de la box/);
    await b.avancer(6500);
    assert.ok(!(await b.visible('.welcome')), 'retour à l\'accueil tout seul');
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.welcome-depart').length), 0);
    assert.deepStrictEqual(await b.appels('erreurJS'), []);
  } finally { await b.fermer(); }
});
