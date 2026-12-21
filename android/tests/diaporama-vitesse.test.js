// Vitesse des photos réglée par la famille (ap74, Tanguy 17/12) : options.diaporama = 'lent' | 'rapide' (Sync.java),
// absent = normal. Vaut pour la photo de l'accueil (12 s en normal) et pour le diaporama (10 s en normal).
// Lancement : node --test android/tests/diaporama-vitesse.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot, envoi } = require('./banc');

const photos = () => [1, 2, 3].map(() => envoi({ seen: true }));
// La photo du dessus de l'accueil (deux calques en fondu enchaîné : #frame-img et #frame-img-b).
const cadre = (b) => b.page.evaluate(() => {
  const c = [document.querySelector('#frame-img'), document.querySelector('#frame-img-b')].filter(Boolean)
    .sort((x, y) => Number(y.style.zIndex || 0) - Number(x.style.zIndex || 0))[0];
  return c.getAttribute('data-url') || c.getAttribute('src');
});
// La photo du dessus du diaporama (deux calques en fondu : #slide-a et #slide-b).
const diapo = (b) => b.page.evaluate(() => {
  const c = [document.querySelector('#slide-a'), document.querySelector('#slide-b')]
    .sort((x, y) => Number(y.style.zIndex || 0) - Number(x.style.zIndex || 0))[0].querySelector('img');
  return c.getAttribute('data-url') || c.getAttribute('src');
});

// Change-t-elle entre « avant » et « apres » ms (comptés depuis maintenant) ? Rend [changé avant, changé à apres].
async function bascule(b, lire, avant, apres) {
  const depart = await lire(b);
  await b.avancer(avant);
  const tot = (await lire(b)) !== depart;
  await b.avancer(apres - avant);
  return [tot, (await lire(b)) !== depart];
}

for (const [vitesse, cadreMs, diapoMs] of [[undefined, 12000, 10000], ['lent', 24000, 20000], ['rapide', 7200, 6000]]) {
  test(`vitesse ${vitesse || 'normale'} : accueil toutes les ${cadreMs / 1000} s, diaporama toutes les ${diapoMs / 1000} s`, async () => {
    const b = await ouvrir();
    try {
      const options = { lecture: true, sos: true, meteo: true, rappelsAccueil: true };
      if (vitesse) options.diaporama = vitesse;
      await b.android('onPosts', lot(photos(), { options }));
      await b.avancer(cadreMs + 2000); // l'accueil s'est posé, une première bascule a pu avoir lieu
      // On repart juste après une bascule : on attend la suivante.
      const depart = await cadre(b);
      for (let t = 0; t < cadreMs + 1000 && (await cadre(b)) === depart; t += 250) await b.avancer(250);
      const [tot, ensuite] = await bascule(b, cadre, cadreMs - 1500, cadreMs + 1500);
      assert.strictEqual(tot, false, `accueil : pas avant ${cadreMs / 1000} s`);
      assert.strictEqual(ensuite, true, `accueil : changée vers ${cadreMs / 1000} s`);

      await b.toucher('#home-frame');
      await b.avancer(1500);
      const [dTot, dEnsuite] = await bascule(b, diapo, diapoMs - 2000, diapoMs + 1000);
      assert.strictEqual(dTot, false, `diaporama : pas avant ${diapoMs / 1000} s`);
      assert.strictEqual(dEnsuite, true, `diaporama : changée vers ${diapoMs / 1000} s`);
    } finally { await b.fermer(); }
  });
}

test('vitesse changée par la famille pendant que l\'accueil tourne : le nouveau rythme vaut tout de suite', async () => {
  const b = await ouvrir();
  try {
    const p = photos();
    await b.android('onPosts', lot(p));
    await b.avancer(14000);
    await b.android('onPosts', lot(p, { options: { lecture: true, sos: true, meteo: true, rappelsAccueil: true, diaporama: 'lent' } }));
    const [tot, ensuite] = await bascule(b, cadre, 22000, 25000);
    assert.strictEqual(tot, false, 'lent : plus de bascule toutes les 12 s');
    assert.strictEqual(ensuite, true, 'lent : bascule à 24 s');
  } finally { await b.fermer(); }
});
