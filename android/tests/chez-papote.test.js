// Statut « chez Papote » (Tanguy, 23/12) : reliée à sa famille pendant la préparation du colis ou une réparation, la
// tablette reste muette ; rallumée, elle dit « Bonjour Mamie Jeanne » avant tout, même sans internet.
// Lancement : node --test android/tests/chez-papote.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot } = require('./banc');

const ATELIER = { state: 'welcome', step: 'atelier', nom: 'Mamie Jeanne', ref: 'T-004', motif: 'preparation' };
const VOYAGE = { ...ATELIER, step: 'voyage' };
const IDENTITE = { ref: 'T-004', serie: 'SERIE-ESSAI', version: '2.99.150', famille: false, reliee: true };

async function sansErreur(b) {
  assert.deepStrictEqual((await b.appels('erreurJS')).concat(await b.appels('logError')), [], 'erreurs JavaScript');
}

test('atelier : « Prête pour Mamie Jeanne », sans « Bonjour » ; « Éteindre pour le colis » d\'un toucher', async () => {
  const b = await ouvrir('2026-12-28T10:00:00', { identite: IDENTITE, batterie: 64, bonjour: true });
  try {
    await b.android('onStatus', ATELIER);
    await b.android('onPosts', { ...lot([]), familyName: 'Mamie Jeanne' });
    await b.avancer(8000);
    assert.strictEqual(await b.texte('.welcome-title'), 'Prête pour Mamie Jeanne');
    assert.match(await b.texte('.welcome-sub'), /T-004, chez Papote/);
    assert.ok(!(await b.visible('.bonjour')), 'pas de Bonjour à l\'atelier');
    if (process.env.CAPTURES) await b.page.screenshot({ path: process.env.CAPTURES + '/atelier.png' });
    await b.toucher('.welcome-btn');
    await b.avancer(200);
    assert.strictEqual((await b.appels('eteindrePourColis')).length, 1);
    assert.match(await b.texte('#identite'), /Prête pour le colis/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('atelier sans prénom, et réparation : titres justes', async () => {
  const b = await ouvrir('2026-12-28T10:00:00', { identite: IDENTITE });
  try {
    await b.android('onStatus', { ...ATELIER, nom: 'Votre proche' });
    await b.avancer(7000);
    assert.strictEqual(await b.texte('.welcome-title'), 'Prête à partir');
    await b.android('onStatus', { ...ATELIER, nom: 'Emma', motif: 'reparation' });
    await b.avancer(200);
    assert.strictEqual(await b.texte('.welcome-title'), 'En réparation');
    assert.match(await b.texte('.welcome-sub'), /^Tablette d’Emma\. T-004, chez Papote/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

for (const sansInternet of [false, true]) {
  test(`rallumée ${sansInternet ? 'sans' : 'avec'} internet : « Bonjour Mamie Jeanne », puis la préparation, puis l'accueil une fois arrivée`, async () => {
    const b = await ouvrir('2026-12-30T10:00:00', { identite: IDENTITE, bonjour: true });
    try {
      await b.android('onStatus', { ...VOYAGE, sansInternet });
      await b.avancer(2000);
      assert.match(await b.texte('.bonjour-titre'), /^Bonjour Mamie Jeanne$/);
      await b.avancer(8000);
      assert.strictEqual((await b.appels('bonjourDit')).length, 1);
      assert.ok(await b.visible('.welcome-title'), 'l\'accueil attend l\'arrivée');
      assert.ok(!(await b.visible('.bonjour')));
      assert.doesNotMatch(await b.texte('.welcome'), /Éteindre|chez Papote/, 'rien de l\'atelier chez le client');
      if (process.env.CAPTURES) await b.page.screenshot({ path: `${process.env.CAPTURES}/voyage-${sansInternet ? 'sans' : 'avec'}.png` });
      await b.android('onPosts', { ...lot([]), familyName: 'Mamie Jeanne' });
      await b.android('onStatus', { state: 'ok' });
      await b.avancer(500);
      assert.ok(!(await b.visible('.welcome')), 'l\'accueil');
      assert.strictEqual((await b.appels('bonjourDit')).length, 1, 'Bonjour une seule fois');
      await sansErreur(b);
    } finally { await b.fermer(); }
  });
}

test('arrivée dite pendant « Bonjour » : il finit, puis l\'accueil', async () => {
  const b = await ouvrir('2026-12-30T10:00:00', { identite: IDENTITE, bonjour: true });
  try {
    await b.android('onStatus', VOYAGE);
    await b.avancer(2500);
    await b.android('onPosts', { ...lot([]), familyName: 'Mamie Jeanne' });
    await b.android('onStatus', { state: 'ok' });
    await b.avancer(300);
    assert.ok(await b.visible('.bonjour'), 'pas coupé');
    await b.avancer(8000);
    assert.ok(!(await b.visible('.welcome')), 'l\'accueil');
    assert.strictEqual((await b.appels('bonjourDit')).length, 1);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('chez Papote : la page le sait (appels ignorés, ni rappel ni anniversaire), et l\'oublie à l\'arrivée', async () => {
  const b = await ouvrir('2026-12-28T10:00:00', { identite: IDENTITE });
  try {
    await b.android('onStatus', ATELIER);
    assert.strictEqual(await b.page.evaluate(() => window.Papote.chezPapote()), true);
    await b.android('onStatus', { state: 'ok' });
    assert.strictEqual(await b.page.evaluate(() => window.Papote.chezPapote()), false);
    await sansErreur(b);
  } finally { await b.fermer(); }
});
