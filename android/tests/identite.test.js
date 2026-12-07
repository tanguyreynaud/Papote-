// Identité de la tablette : appui de 5 s sur l'heure (ou sur le logo de l'écran « Bienvenue »),
// cadre « T-003 · n° de série · famille · version » qui se ferme seul (Tanguy, 11/11).
// Lancement : node --test android/tests/
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot } = require('./banc');

const IDENTITE = { ref: 'T-003', serie: 'Tab60P15EEA026347', version: '2.99.130' };

async function sansErreur(b) {
  const erreurs = (await b.appels('erreurJS')).concat(await b.appels('logError'));
  assert.deepStrictEqual(erreurs, [], 'erreurs JavaScript');
}

// Doigt posé au centre de l'élément pendant ms (horloge de la page avancée), puis levé.
async function appuyer(b, sel, ms) {
  const r = await b.page.locator(sel).first().boundingBox();
  await b.page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await b.page.mouse.down();
  await b.avancer(ms);
  await b.page.mouse.up();
  await b.avancer(50);
}

test('identité : 5 s sur l\'heure ouvre le cadre (T-…, série, famille, version), fermé seul après 10 s', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { identite: IDENTITE });
  try {
    await b.android('onPosts', lot([], { familyName: 'Mamie Emma' }));
    await b.avancer(7000); // le logo de démarrage s'efface
    assert.ok(await b.visible('#clock'), 'accueil affiché');
    await appuyer(b, '#clock', 5200);
    assert.ok(await b.visible('#identite'), 'cadre ouvert');
    const t = await b.texte('#identite');
    assert.match(t, /T-003/);
    assert.match(t, /Tab60P15EEA026347/);
    assert.match(t, /Famille : Mamie Emma/);
    assert.match(t, /Papote 2\.99\.130/);
    // Rien d'autre ne s'est passé (pas de photo, pas d'appel, pas de son).
    assert.strictEqual((await b.appels('phoneCall')).length, 0);
    assert.strictEqual((await b.appels('speak')).length, 0);
    await b.avancer(10100);
    assert.ok(!(await b.visible('#identite')), 'fermé seul');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('identité : appui court, ou doigt qui glisse, n\'ouvre rien ; un toucher ferme le cadre', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { identite: IDENTITE });
  try {
    await b.android('onPosts', lot([]));
    await b.avancer(7000);
    await appuyer(b, '#clock', 1500);
    await b.avancer(6000);
    assert.ok(!(await b.visible('#identite')), 'appui de 1,5 s : rien');
    // Doigt qui glisse au bout de 2 s : annulé.
    const r = await b.page.locator('#clock').boundingBox();
    await b.page.mouse.move(r.x + 20, r.y + 20);
    await b.page.mouse.down();
    await b.avancer(2000);
    await b.page.mouse.move(r.x + 200, r.y + 20);
    await b.avancer(4000);
    await b.page.mouse.up();
    assert.ok(!(await b.visible('#identite')), 'doigt qui glisse : rien');
    // Deux longs appuis de suite : un seul cadre.
    await appuyer(b, '#clock', 5200);
    await appuyer(b, '#clock', 5200);
    assert.strictEqual(await b.page.locator('#identite').count(), 1, 'un seul cadre');
    await b.toucher('#identite');
    await b.avancer(100);
    assert.ok(!(await b.visible('#identite')), 'fermé d\'un toucher');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('identité : tablette en stock (écran « Bienvenue ») : 5 s sur le logo, « Pas encore reliée »', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { identite: IDENTITE });
  try {
    await b.page.evaluate(() => window.PapoteBienvenue.show({ step: 'pair', code: 'ABCDEFGH' }));
    await b.avancer(21000); // le logo de démarrage s'efface (au plus tard 20 s)
    await appuyer(b, '.welcome .welcome-logo', 5200);
    assert.ok(await b.visible('#identite'), 'cadre ouvert sur l\'écran Bienvenue');
    const t = await b.texte('#identite');
    assert.match(t, /T-003/);
    assert.match(t, /Pas encore reliée à une famille/);
    const dessus = await b.page.evaluate(() => {
      const r = document.getElementById('identite').getBoundingClientRect();
      const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!e.closest('#identite');
    });
    assert.ok(dessus, 'cadre au-dessus de l\'écran Bienvenue');
    await b.page.screenshot({ path: process.env.CAPTURE_IDENTITE || '/dev/null' }).catch(() => null);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('identité : tablette installée avant (pas de T-… reçu) : le n° de série reste affiché', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { identite: { serie: 'Tab60P15EEA026347', version: '2.99.130' } });
  try {
    await b.android('onPosts', lot([]));
    await b.avancer(7000);
    await appuyer(b, '#clock', 5200);
    const t = await b.texte('#identite');
    assert.match(t, /Numéro T- pas encore reçu/);
    assert.match(t, /Tab60P15EEA026347/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// « Éteindre pour le colis » (Tanguy, 06/12) : dernière étape de « Préparer l'envoi », tablette en stock seulement.
async function cadreBienvenue(etat) {
  const b = await ouvrir('2026-10-26T10:00:00', etat);
  await b.page.evaluate(() => window.PapoteBienvenue.show({ step: 'pair', code: 'ABCDEFGH' }));
  await b.avancer(21000);
  await appuyer(b, '.welcome .welcome-logo', 5200);
  return b;
}

test('éteindre pour le colis : batterie à 64 %, consignes du bouton marche/arrêt, gardées 10 min, « Annuler »', async () => {
  const b = await cadreBienvenue({ identite: { ...IDENTITE, famille: false }, batterie: 64 });
  try {
    assert.ok(await b.visible('#identite .identite-bouton'), 'bouton « Éteindre pour le colis »');
    assert.match(await b.texte('#identite .identite-bouton'), /Éteindre pour le colis/);
    await b.toucher('#identite .identite-bouton');
    await b.avancer(100);
    assert.strictEqual((await b.appels('eteindrePourColis')).length, 1);
    const t = await b.texte('#identite');
    assert.match(t, /Prête pour le colis/);
    assert.match(t, /bouton marche\/arrêt/);
    assert.match(t, /Batterie à 64\s%/);
    await b.page.screenshot({ path: process.env.CAPTURE_COLIS || '/dev/null' }).catch(() => null);
    // Un toucher sur le texte ne l'efface pas, et il reste au-delà des 10 s habituelles.
    await b.toucher('#identite .identite-titre');
    await b.avancer(30000);
    assert.ok(await b.visible('#identite'), 'consignes encore là');
    await b.toucher('#identite .identite-bouton');
    await b.avancer(100);
    assert.strictEqual((await b.appels('annulerExtinction')).length, 1, 'menu retiré');
    assert.ok(!(await b.visible('#identite')), 'cadre fermé');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('éteindre pour le colis : batterie à 42 %, « Branchez-la d\'abord », puis « Réessayer » à 55 %', async () => {
  const b = await cadreBienvenue({ identite: { ...IDENTITE, famille: false }, batterie: 42 });
  try {
    await b.toucher('#identite .identite-bouton');
    await b.avancer(100);
    let t = await b.texte('#identite');
    assert.match(t, /Branchez-la d’abord/);
    assert.match(t, /Batterie à 42\s%/);
    assert.match(t, /au moins 50\s%/);
    await b.page.screenshot({ path: process.env.CAPTURE_COLIS_BAS || '/dev/null' }).catch(() => null);
    await b.page.evaluate(() => { window.__etat.batterie = 55; });
    await b.avancer(1000);
    await b.toucher('#identite .identite-principal');
    await b.avancer(100);
    t = await b.texte('#identite');
    assert.match(t, /Prête pour le colis/);
    assert.strictEqual((await b.appels('eteindrePourColis')).length, 2);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('éteindre pour le colis : jamais proposé sur une tablette reliée à une famille', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { identite: { ...IDENTITE, famille: true } });
  try {
    await b.android('onPosts', lot([], { familyName: 'Mamie Emma' }));
    await b.avancer(7000);
    await appuyer(b, '#clock', 5200);
    assert.ok(await b.visible('#identite'), 'cadre ouvert');
    assert.strictEqual(await b.page.locator('#identite .identite-bouton').count(), 0, 'pas de bouton');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

// Relecture du 07/12 (Fable).
test('éteindre pour le colis : double toucher, le 2e ne tombe pas sur « Annuler »', async () => {
  const b = await cadreBienvenue({ identite: { ...IDENTITE, famille: false }, batterie: 64 });
  try {
    await b.toucher('#identite .identite-bouton');
    await b.avancer(150);
    await b.toucher('#identite .identite-bouton'); // « Annuler », apparu au même endroit
    await b.avancer(100);
    assert.strictEqual((await b.appels('annulerExtinction')).length, 0, 'pas annulé par le 2e toucher');
    assert.match(await b.texte('#identite'), /Prête pour le colis/);
    await b.avancer(1000);
    await b.toucher('#identite .identite-bouton');
    await b.avancer(100);
    assert.strictEqual((await b.appels('annulerExtinction')).length, 1, '« Annuler » répond ensuite');
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('éteindre pour le colis : tablette encore sur son chargeur, « Débranchez-la » d\'abord', async () => {
  const b = await cadreBienvenue({ identite: { ...IDENTITE, famille: false }, batterie: 66, branchee: true });
  try {
    await b.toucher('#identite .identite-bouton');
    await b.avancer(100);
    assert.match(await b.texte('#identite'), /Débranchez-la, puis appuyez 3 secondes/);
    await sansErreur(b);
  } finally { await b.fermer(); }
});

test('éteindre pour le colis : Android retire le menu (famille rejointe, 10 min), les consignes partent', async () => {
  const b = await cadreBienvenue({ identite: { ...IDENTITE, famille: false }, batterie: 64 });
  try {
    await b.toucher('#identite .identite-bouton');
    await b.avancer(100);
    assert.match(await b.texte('#identite'), /Prête pour le colis/);
    await b.page.evaluate(() => window.Papote.extinctionFinie({}));
    await b.avancer(100);
    assert.ok(!(await b.visible('#identite')), 'consignes retirées');
    // Le cadre d'identité simple, lui, n'est pas touché.
    await appuyer(b, '.welcome .welcome-logo', 5200);
    await b.page.evaluate(() => window.Papote.extinctionFinie({}));
    await b.avancer(100);
    assert.ok(await b.visible('#identite'), 'cadre d\'identité gardé');
    await sansErreur(b);
  } finally { await b.fermer(); }
});
