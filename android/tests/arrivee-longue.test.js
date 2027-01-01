// Arrivée chez le client, 3e passe (1/01) : tablette partie batterie vide (l'heure saute quand internet arrive), box
// lente qui finit par marcher pendant qu'on retape le mot de passe.
// Lancement : node --test android/tests/arrivee-longue.test.js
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
      identite: { ref: 'T-006', serie: 'S', version: '2.99.155', famille: false, reliee: true }, bonjour: false, reseau: SANS,
      reseaux: [{ ssid: BOX, level: 3, secure: true }], ...plus,
    });
    try { await suite(b); assert.deepStrictEqual(await b.appels('erreurJS'), []); } finally { await b.fermer(); }
  });
}
async function donnerLeWifi(b) {
  await b.toucher('.welcome-btn.primary'); await b.avancer(3000);
  await b.page.evaluate(() => document.querySelector('.welcome-list .network').click()); await b.avancer(500);
  await b.page.fill('.welcome-input', 'k7Xq-29fa'); await b.toucher('.welcome-btn.primary'); await b.avancer(600);
}

essai('l’heure saute juste après internet : pas de « plus long que prévu » ni d’erreur pour Papote', {}, async (b) => {
  await b.android('onStatus', VOYAGE); await b.avancer(3500);
  await donnerLeWifi(b);
  await reseau(b, RELIEE); await b.avancer(6000);
  assert.strictEqual(await titre(b), 'Nous chargeons votre famille…');
  await b.page.clock.setSystemTime(new Date('2027-05-20T15:00:00'));
  await b.android('onStatus', { ...VOYAGE, sansInternet: false }); await b.avancer(2000);
  assert.strictEqual(await titre(b), 'Nous chargeons votre famille…');
  assert.deepStrictEqual(await b.appels('logError'), []);
  await b.avancer(5 * 60000);
  assert.strictEqual(await titre(b), 'Nous chargeons encore votre famille…');
});

essai('box lente, connectée pendant qu’on retape le mot de passe : au rallumage, le Wi-Fi n’est pas redemandé', {}, async (b) => {
  await b.android('onStatus', VOYAGE); await b.avancer(3500);
  await donnerLeWifi(b);
  await b.avancer(35000);
  assert.strictEqual(await b.texte('.welcome-error'), 'La connexion n\'a pas marché.');
  await b.toucher('.welcome-btn.primary'); await b.avancer(500);
  await reseau(b, RELIEE); await b.android('onStatus', { ...VOYAGE, sansInternet: false }); await b.avancer(2000);
  assert.strictEqual(await titre(b), 'Nous chargeons votre famille…');
  await reseau(b, SANS); await b.page.reload(); await b.avancer(300);
  await b.etat({ bonjour: false, reseau: SANS });
  await b.android('onStatus', VOYAGE); await b.avancer(6000);
  assert.strictEqual(await titre(b), 'Je cherche le réseau…');
});

essai('Wi-Fi donné à l’atelier puis « Éteindre pour le colis » : chez le client, l’écran demande le sien', {}, async (b) => {
  await b.android('onStatus', VOYAGE); await b.avancer(3500);
  await donnerLeWifi(b);
  await reseau(b, RELIEE); await b.avancer(6000);
  await b.page.evaluate(() => window.Papote.eteindreColis()); await b.avancer(6 * 60000); // l'écran d'attente se redessine
  assert.match(await b.texte('#identite'), /Prête pour le colis/);
  await reseau(b, SANS); await b.page.reload(); await b.avancer(300);
  await b.etat({ bonjour: false, reseau: SANS });
  await b.android('onStatus', VOYAGE); await b.avancer(4000);
  assert.strictEqual(await titre(b), 'Le Wi-Fi de votre box');
});
