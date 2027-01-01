// Arrivée chez le client, passe du 1/01 : tablette rallumée ou box coupée alors que le Wi-Fi est déjà donné, serveur
// injoignable, double toucher sur « Retour », mot de passe tapé avec des espaces.
// Lancement : node --test android/tests/arrivee-rallumee.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir } = require('./banc');

const BOX = 'Livebox-A1B2';
const SANS = { wifi: '', internet: false, mobile: false, sim: false, simAbsente: true };
const RELIEE = { ...SANS, wifi: BOX, internet: true, niveau: 3 };
const VOYAGE = { state: 'welcome', step: 'voyage', nom: 'Emma', ref: 'T-006', motif: 'preparation', sansInternet: true };
const titre = (b) => b.texte('.welcome-title');
const reseau = (b, r) => b.etat({ reseau: r });

function essai(nom, plus, suite) {
  test(nom, async () => {
    const b = await ouvrir('2027-04-02T10:00:00', {
      identite: { ref: 'T-006', serie: 'S', version: '2.99.155', famille: false, reliee: true }, bonjour: true, reseau: SANS,
      reseaux: [{ ssid: BOX, level: 3, secure: true }, { ssid: 'Accueil-Invites', level: 2, secure: false }], ...plus,
    });
    try { await suite(b); assert.deepStrictEqual(await b.appels('erreurJS'), []); } finally { await b.fermer(); }
  });
}
async function choisir(b, rang = 0) {
  await b.android('onStatus', VOYAGE); await b.avancer(2500);
  await b.toucher('.bonjour-suivant'); await b.avancer(300);
  await b.toucher('.welcome-btn.primary'); await b.avancer(3000);
  await b.page.evaluate((i) => document.querySelectorAll('.welcome-list .network')[i].click(), rang); await b.avancer(500);
}
async function donnerLeWifi(b, motDePasse = 'k7Xq-29fa') {
  await choisir(b);
  await b.page.fill('.welcome-input', motDePasse); await b.toucher('.welcome-btn.primary'); await b.avancer(600);
}

essai('Wi-Fi donné puis tablette rallumée : elle se reconnecte, sans redemander le Wi-Fi', {}, async (b) => {
  await donnerLeWifi(b);
  await reseau(b, RELIEE); await b.avancer(6000);
  assert.strictEqual(await titre(b), 'Nous chargeons votre famille…');
  await reseau(b, SANS); await b.page.reload(); await b.avancer(300);
  await b.etat({ bonjour: false, reseau: SANS });
  await b.android('onStatus', { ...VOYAGE, sansInternet: false }); await b.avancer(6000);
  assert.strictEqual(await titre(b), 'Je cherche le réseau…');
  assert.strictEqual(await b.page.locator('.welcome button').count(), 0);
  await reseau(b, RELIEE); await b.avancer(4000);
  assert.strictEqual(await titre(b), 'Nous chargeons votre famille…');
});

essai('box coupée pendant l’attente : on la cherche, puis la box et un autre Wi-Fi sont proposés', {}, async (b) => {
  await donnerLeWifi(b);
  await reseau(b, RELIEE); await b.avancer(10 * 60000);
  await reseau(b, SANS); await b.android('onStatus', { ...VOYAGE, sansInternet: true }); await b.avancer(4000);
  assert.strictEqual(await titre(b), 'Je cherche le réseau…');
  await b.avancer(40000);
  assert.strictEqual(await titre(b), 'Je cherche votre Wi-Fi…');
  assert.match(await b.texte('.welcome-btn'), /Choisir un autre Wi-Fi/);
  await reseau(b, RELIEE); await b.avancer(4000);
  assert.match(await titre(b), /votre famille…$/);
  // Une deuxième coupure repart du début, pas de l'écran d'après.
  await reseau(b, SANS); await b.android('onStatus', { ...VOYAGE, sansInternet: false }); await b.android('onStatus', VOYAGE); await b.avancer(4000);
  assert.strictEqual(await titre(b), 'Je cherche le réseau…');
});

essai('repassée chez Papote : le Wi-Fi d’avant est oublié, la prochaine arrivée le demande', {}, async (b) => {
  await donnerLeWifi(b);
  await reseau(b, RELIEE); await b.avancer(6000);
  await b.android('onStatus', { ...VOYAGE, step: 'atelier' }); await b.avancer(500);
  await reseau(b, SANS); await b.android('onStatus', VOYAGE); await b.avancer(4000);
  assert.strictEqual(await titre(b), 'Le Wi-Fi de votre box');
});

essai('retour de réparation : la tablette cherche son Wi-Fi 30 secondes avant de le demander', { bonjour: false }, async (b) => {
  await b.android('onStatus', { ...VOYAGE, motif: 'reparation' }); await b.avancer(10000);
  assert.strictEqual(await titre(b), 'Je cherche le réseau…');
  await b.avancer(30000);
  assert.strictEqual(await titre(b), 'Le Wi-Fi de votre box');
});

essai('internet là mais serveur de Papote injoignable : dit au bout de 5 minutes, noté une fois', { bonjour: false, reseau: { ...SANS, simAbsente: false, sim: true, signal: 3, mobile: true, internet: true } }, async (b) => {
  await b.android('onStatus', VOYAGE); await b.avancer(4 * 60000);
  assert.strictEqual(await titre(b), 'On prépare votre tablette…');
  await b.avancer(2 * 60000);
  assert.strictEqual(await titre(b), 'On prépare encore votre tablette…');
  assert.match(await b.texte('.welcome-sub'), /appli Papote, rubrique Aide/);
  await b.avancer(10 * 60000);
  const notes = await b.appels('logError');
  assert.strictEqual(notes.length, 1);
  assert.match(JSON.stringify(notes), /serveur de Papote ne répond pas/);
});

essai('double toucher sur « Retour » : la liste des Wi-Fi reste ouverte', {}, async (b) => {
  await choisir(b); await b.avancer(1000);
  const r = await b.page.locator('.retour').boundingBox();
  const x = r.x + r.width / 2, y = r.y + r.height / 2;
  await b.page.mouse.click(x, y); await b.avancer(250); await b.page.mouse.click(x, y); await b.avancer(4000);
  assert.ok(await b.visible('.welcome-list .network'));
  await b.page.mouse.click(x, y); await b.avancer(300); // ensuite, toucher à côté la ferme comme avant
  assert.ok(!(await b.visible('.welcome-list')));
});

essai('clé tapée avec ses espaces : le conseil le dit', {}, async (b) => {
  await donnerLeWifi(b, 'A1B2 C3D4 E5F6');
  await reseau(b, { ...SANS, refus: BOX }); await b.avancer(2000);
  assert.strictEqual(await b.texte('.welcome-error + .welcome-suite'), 'Essayez sans les espaces.');
});

essai('Wi-Fi sans mot de passe qui ne répond pas : on ne parle pas de mot de passe', {}, async (b) => {
  await choisir(b, 1); await b.avancer(35000);
  assert.strictEqual(await b.texte('.welcome-error'), 'La connexion n\'a pas marché.');
  assert.doesNotMatch(await b.texte('.welcome'), /mot de passe/);
});
