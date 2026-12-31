// Les accidents de l'arrivée chez le client (passe du 31/12) : carte SIM lente ou bloquée, appel ou nuit en plein
// « Bonjour », réponse d'Android pendant la connexion, serveur qui ne la dit pas arrivée, Wi-Fi à page, noms longs.
// Lancement : node --test android/tests/arrivee-accidents.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot } = require('./banc');

const BOX = 'Livebox-A1B2';
const SANS = { wifi: '', internet: false, mobile: false, sim: false, simAbsente: true };
const SIM = { ...SANS, simAbsente: false };
const VOYAGE = { state: 'welcome', step: 'voyage', nom: 'Emma', ref: 'T-006', motif: 'preparation', sansInternet: true };
const titre = (b) => b.texte('.welcome-title');
const reseau = (b, r) => b.etat({ reseau: r });
const dort = (b) => b.page.evaluate(() => [...document.body.children].some((e) => e.style.zIndex === '1000' && e.style.display === 'block'));

function essai(nom, plus, suite, quand = '2027-04-02T10:00:00') {
  test(nom, async () => {
    const b = await ouvrir(quand, {
      identite: { ref: 'T-006', serie: 'S', version: '2.99.155', famille: false, reliee: true }, bonjour: true, reseau: SANS,
      reseaux: [{ ssid: BOX, level: 3, secure: true }], ...plus,
    });
    try { await suite(b); assert.deepStrictEqual(await b.appels('erreurJS'), []); } finally { await b.fermer(); }
  });
}
async function jusquAuMotDePasse(b) {
  await b.android('onStatus', VOYAGE); await b.avancer(2500);
  await b.toucher('.bonjour-suivant'); await b.avancer(300);
  await b.toucher('.welcome-btn.primary'); await b.avancer(3000);
  await b.page.evaluate(() => document.querySelector('.welcome-list .network').click()); await b.avancer(500);
}

essai('carte SIM qui démarre après Papote : on cherche le réseau, sans parler de box', { reseau: SIM }, async (b) => {
  await b.android('onStatus', VOYAGE); await b.avancer(9000);
  assert.strictEqual(await titre(b), 'Je cherche le réseau…');
  assert.strictEqual(await b.page.locator('.welcome button').count(), 0);
  await reseau(b, { ...SIM, sim: true, signal: 3, mobile: true, internet: true }); await b.avancer(4000);
  assert.strictEqual(await titre(b), 'On prépare votre tablette…');
});

essai('carte SIM bloquée par un code : dit clairement, noté pour Papote, et la suite vient si elle se débloque', { reseau: { ...SIM, simBloquee: 'pin' } }, async (b) => {
  await b.android('onStatus', VOYAGE); await b.avancer(45000);
  assert.strictEqual(await titre(b), 'Carte SIM à vérifier');
  assert.match(await b.texte('.welcome-sub'), /appli Papote, rubrique Aide/);
  assert.ok(await b.visible('.welcome-lien'), 'le Wi-Fi reste possible');
  await b.avancer(60000);
  assert.strictEqual((await b.appels('logError')).length, 1);
  await reseau(b, { ...SIM, sim: true, signal: 3, mobile: true, internet: true }); await b.avancer(4000);
  assert.strictEqual(await titre(b), 'On prépare votre tablette…');
});

essai('un proche appelle en plein « Bonjour » : après l’appel, l’arrivée reprend et « Bonjour » est redit', { telephone: true, reseau: { ...SIM, sim: true, signal: 3 } }, async (b) => {
  const appel = { sortant: false, numero: '0600000000', uid: 'julie', name: 'Julie' };
  await b.android('onStatus', VOYAGE); await b.avancer(2500);
  await b.android('onGsm', { etat: 'sonne', ...appel }); await b.avancer(6000);
  assert.ok(!(await b.visible('.bonjour')));
  await b.android('onGsm', { etat: 'fin', cause: 'manque', ...appel }); await b.avancer(500);
  assert.ok(await b.visible('.welcome'), 'jamais un accueil vide');
  assert.doesNotMatch(await b.texte('.welcome'), /Wi-Fi/);
  let revu = false;
  for (let i = 0; i < 12 && !revu; i++) { await b.avancer(1000); revu = await b.visible('.bonjour'); }
  assert.ok(revu, '« Bonjour » revient');
  await b.avancer(9000);
  assert.strictEqual((await b.appels('bonjourDit')).length, 1);
});

essai('Android lent à répondre : l’écran du Wi-Fi ne passe pas devant « Bonjour »', {}, async (b) => {
  await b.avancer(8000);
  assert.ok(!(await b.visible('.welcome')));
  await b.android('onStatus', VOYAGE); await b.avancer(2500);
  assert.strictEqual(await b.texte('.bonjour-titre'), 'Bonjour Emma');
});

essai('Android voit internet avant l’écran : « C’est connecté ! » se lit quand même', {}, async (b) => {
  await jusquAuMotDePasse(b);
  await b.page.fill('.welcome-input', 'k7Xq-29fa'); await b.toucher('.welcome-btn.primary'); await b.avancer(600);
  await reseau(b, { ...SANS, wifi: BOX, internet: true, niveau: 3 });
  await b.android('onStatus', { ...VOYAGE, sansInternet: false }); await b.avancer(1500);
  assert.strictEqual(await titre(b), 'C’est connecté !');
  await b.avancer(3500);
  assert.strictEqual(await titre(b), 'Nous chargeons votre famille…');
  await b.android('onPosts', { ...lot([]), familyName: 'Emma' });
  await b.android('onStatus', { state: 'ok' }); await b.avancer(8000);
  assert.ok(!(await b.visible('.welcome')), 'l’accueil');
});

essai('déjà arrivée pendant « C’est connecté ! » : l’accueil, et rien ne revient dessus', {}, async (b) => {
  await jusquAuMotDePasse(b);
  await b.page.fill('.welcome-input', 'k7Xq-29fa'); await b.toucher('.welcome-btn.primary');
  await reseau(b, { ...SANS, wifi: BOX, internet: true, niveau: 3 }); await b.avancer(1600);
  await b.android('onPosts', { ...lot([]), familyName: 'Emma' });
  await b.android('onStatus', { state: 'ok' }); await b.avancer(15000);
  assert.ok(!(await b.visible('.welcome')));
});

essai('internet arrive par la carte SIM pendant un essai de Wi-Fi raté : on continue avec elle', { reseau: { ...SIM, sim: true, signal: 1 } }, async (b) => {
  await b.android('onStatus', VOYAGE); await b.avancer(100000);
  await b.toucher('.welcome-lien'); await b.avancer(3000);
  await b.page.evaluate(() => document.querySelector('.welcome-list .network').click()); await b.avancer(500);
  await b.page.fill('.welcome-input', 'mauvais-code'); await b.toucher('.welcome-btn.primary');
  await reseau(b, { ...SIM, sim: true, signal: 2, mobile: true, internet: true, refus: BOX });
  await b.android('onStatus', { ...VOYAGE, sansInternet: false }); await b.avancer(2000);
  assert.strictEqual(await titre(b), 'On prépare votre tablette…');
});

essai('le serveur ne la dit pas arrivée : au bout de 5 minutes, l’écran le dit et Papote le lit', { reseau: { ...SIM, sim: true, signal: 3, mobile: true, internet: true } }, async (b) => {
  await b.android('onStatus', { ...VOYAGE, sansInternet: false }); await b.avancer(4 * 60000);
  assert.strictEqual(await titre(b), 'On prépare votre tablette…');
  await b.avancer(2 * 60000);
  assert.strictEqual(await titre(b), 'On prépare encore votre tablette…');
  await b.avancer(10 * 60000);
  assert.strictEqual((await b.appels('logError')).length, 1);
  await b.android('onPosts', { ...lot([]), familyName: 'Emma' });
  await b.android('onStatus', { state: 'ok' }); await b.avancer(8000);
  assert.ok(!(await b.visible('.welcome')));
});

essai('Wi-Fi sans mot de passe et sans internet : on ne parle ni de mot de passe ni de box', { reseaux: [{ ssid: 'Accueil-Invites', level: 2, secure: false }] }, async (b) => {
  await jusquAuMotDePasse(b);
  await reseau(b, { ...SANS, wifi: 'Accueil-Invites' }); await b.avancer(35000);
  assert.strictEqual(await b.texte('.welcome-error'), 'Ce Wi-Fi ne donne pas internet.');
  assert.doesNotMatch(await b.texte('.welcome'), /mot de passe|la box/);
});

essai('Android refuse le réseau : dit tout de suite, pas après 30 secondes', {}, async (b) => {
  await b.page.evaluate(() => { window.PapoteAndroid.wifiConnect = () => false; });
  await jusquAuMotDePasse(b);
  await b.page.fill('.welcome-input', 'k7Xq-29fa'); await b.toucher('.welcome-btn.primary'); await b.avancer(2000);
  assert.strictEqual(await b.texte('.welcome-error'), 'La connexion n\'a pas marché.');
});

essai('allumée à 23 h 30 : l’écran reste pendant « Bonjour » et la saisie, puis s’éteint sans personne', {}, async (b) => {
  await b.android('onStatus', VOYAGE); await b.avancer(30000);
  assert.ok(!(await dort(b)), '« Bonjour » reste');
  await b.toucher('.bonjour-suivant'); await b.avancer(300);
  await b.toucher('.welcome-btn.primary'); await b.avancer(3000);
  await b.page.evaluate(() => document.querySelector('.welcome-list .network').click()); await b.avancer(6 * 60000);
  await b.page.fill('.welcome-input', 'k7Xq'); await b.avancer(6 * 60000);
  assert.ok(!(await dort(b)), 'une lettre tapée compte comme un toucher');
  await b.avancer(5 * 60000);
  assert.ok(await dort(b), 'plus personne : l’écran s’éteint');
  assert.strictEqual(await b.page.inputValue('.welcome-input'), 'k7Xq');
}, '2027-04-02T23:30:00');

essai('arrivée finie en pleine nuit : l’accueil se voit deux minutes, puis la veille', { bonjour: false }, async (b) => {
  await b.android('onStatus', VOYAGE); await b.avancer(5 * 60000);
  await b.android('onPosts', { ...lot([]), familyName: 'Emma' });
  await b.android('onStatus', { state: 'ok' }); await b.avancer(60000);
  assert.ok(!(await dort(b)));
  await b.avancer(2 * 60000);
  assert.ok(await dort(b));
}, '2027-04-02T23:30:00');

for (const box of [true, false]) {
  essai(`noms longs ${box ? 'sur box' : 'avec carte SIM'} : « Bonjour » sous le logo, tout tient à l’écran`, { reseau: box ? SANS : { ...SIM, sim: true, signal: 3 } }, async (b) => {
    await b.android('onFamily', { people: ['Marie-Christine', 'Jean-Baptiste', 'Marie-Antoinette', 'Pierre-Emmanuel', 'Anne-Charlotte'].map((name) => ({ uid: name, name })), faces: {} });
    for (const nom of ['Marie-Christine', 'Grand-mère Marie-Antoinette', 'Maximilienne-Alexandrine', 'Papi Jean-Bernard et Mamie Jacqueline']) {
      await b.page.evaluate(([n, a]) => window.PapoteBienvenue.bonjour({ nom: n, proches: ['Marie-Christine', 'Jean-Baptiste', 'Marie-Antoinette', 'Pierre-Emmanuel', 'Anne-Charlotte'].map((name) => ({ name })), attend: () => a }, () => {}), [nom, box]);
      const r = await b.page.evaluate(() => ({
        logo: document.querySelector('.bonjour-marque').offsetTop + document.querySelector('.bonjour-marque').offsetHeight,
        haut: document.querySelector('.bonjour-titre').offsetTop,
        bas: Math.max(...[...document.querySelectorAll('.bonjour > *')].map((e) => e.offsetTop + e.offsetHeight)), ecran: innerHeight,
      }));
      assert.ok(r.haut >= r.logo && r.bas <= r.ecran, `${nom} ${JSON.stringify(r)}`);
    }
  });
}
