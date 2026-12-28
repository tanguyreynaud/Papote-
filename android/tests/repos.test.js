// Tablette sans famille, sur batterie (Tanguy, 28/12) : au bout d'une demi-heure (Repos.java) l'écran dit qu'il s'éteint
// et comment la rallumer ; un toucher ou une famille trouvée le retire. Lancement : node --test android/tests/
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir } = require('./banc');

test('« Aucune famille trouvée » : une seule fois à l\'écran, retiré quand Android le dit', async () => {
  const b = await ouvrir('2026-12-28T10:00:00');
  try {
    await b.android('onStatus', { state: 'welcome', step: 'pair', code: 'K7PM2Q' });
    await b.avancer(7000);
    await b.android('repos', { on: true });
    await b.android('repos', { on: true });
    await b.avancer(500);
    assert.strictEqual(await b.page.locator('#repos').count(), 1);
    assert.ok(await b.visible('#repos'));
    assert.match(await b.texte('#repos'), /Aucune famille trouvée[\s\S]*bouton marche\/arrêt/);
    // Au centre de l'écran, c'est bien lui qu'on voit, pas « On prépare votre tablette… ».
    assert.ok(await b.page.evaluate(() => !!document.elementFromPoint(innerWidth / 2, innerHeight / 2).closest('#repos')));
    if (process.env.PHOTO) await b.page.screenshot({ path: process.env.PHOTO, animations: 'disabled' });
    // Le serveur rafraîchit l'état pendant l'annonce : elle reste.
    await b.android('onStatus', { state: 'welcome', step: 'pair', code: 'K7PM2R' });
    await b.avancer(300);
    assert.ok(await b.page.evaluate(() => !!document.elementFromPoint(innerWidth / 2, innerHeight / 2).closest('#repos')));
    await b.android('repos', { on: false });
    await b.avancer(300);
    assert.strictEqual(await b.page.locator('#repos').count(), 0);
    assert.deepStrictEqual((await b.appels('erreurJS')).concat(await b.appels('logError')), []);
  } finally { await b.fermer(); }
});
