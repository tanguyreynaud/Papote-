// Le tour de l'accueil (Tanguy, 29/12) : environ 30 minutes, chaque photo déjà vue une fois, une photo pas vue 3 fois
// jusqu'à être vue, même très ancienne.
// Lancement : node --test android/tests/accueil-tour.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot, envoi } = require('./banc');

const cadre = (b) => b.page.evaluate(() => {
  const c = [document.querySelector('#frame-img'), document.querySelector('#frame-img-b')].filter(Boolean)
    .sort((x, y) => Number(y.style.zIndex || 0) - Number(x.style.zIndex || 0))[0];
  return c.getAttribute('data-url') || c.getAttribute('src');
});
// Du plus récent au plus ancien, comme Sync.publishPosts. pasVues : rangs jamais vus (rangés dans le diaporama).
const liste = (n, pasVues = []) => Array.from({ length: n }, () => envoi({ seen: true })).reverse()
  .map((p, i) => (pasVues.includes(i) ? { ...p, seen: false, diaporama: true } : p));

// Les photos montrées pendant « fois » changements, une par une.
async function defile(b, ms, fois) {
  const vues = [];
  for (let i = 0; i < fois; i++) { await b.avancer(ms); vues.push(await cadre(b)); }
  return vues;
}
const compte = (vues, p) => vues.filter((u) => u === p.image).length;

for (const [vitesse, ms, attendu] of [[undefined, 12000, 150], ['lent', 24000, 75], ['rapide', 7200, 250]]) {
  test(`tout est vu, vitesse ${vitesse || 'normale'} : ${attendu} photos différentes en 30 minutes, sans répétition`, async () => {
    const b = await ouvrir();
    try {
      const p = liste(300);
      const options = { lecture: true, sos: true, meteo: true, rappelsAccueil: true };
      if (vitesse) options.diaporama = vitesse;
      await b.android('onPosts', lot(p, { options }));
      await b.avancer(2000);
      const vues = [await cadre(b), ...await defile(b, ms, attendu - 1)];
      assert.strictEqual(new Set(vues).size, attendu, 'aucune répétition dans le tour');
      assert.ok(p.slice(0, attendu).every((x) => vues.includes(x.image)), 'les plus récentes');
      const suite = await defile(b, ms, 5);
      assert.ok(suite.every((u) => vues.includes(u)), 'puis un nouveau tour');
    } finally { await b.fermer(); }
  });
}

test('une très ancienne photo pas vue passe 3 fois par tour, et plus en double une fois vue', async () => {
  const b = await ouvrir();
  try {
    const p = liste(300, [290]);
    await b.android('onPosts', lot(p));
    await b.avancer(2000);
    const vues = [await cadre(b), ...await defile(b, 12000, 148)];
    assert.strictEqual(compte(vues, p[290]), 3);
    assert.strictEqual(new Set(vues).size, 147, 'les autres une seule fois');

    await b.avancer(24000); // le tour suivant est commencé
    const vue = p.map((x) => (x === p[290] ? { ...x, seen: true } : x));
    await b.android('onPosts', lot(vue));
    const apres = await defile(b, 12000, 140);
    assert.ok(compte(apres, p[290]) <= 1, 'vue : plus de répétition');
  } finally { await b.fermer(); }
});

test('beaucoup de pas vues : jamais plus de la moitié du tour, et elles passent toutes à tour de rôle', async () => {
  const b = await ouvrir();
  try {
    const pasVues = Array.from({ length: 100 }, (_, i) => 200 + i);
    const p = liste(300, pasVues);
    await b.android('onPosts', lot(p));
    await b.avancer(2000);
    const urls = new Set(pasVues.map((i) => p[i].image));
    const tour = [await cadre(b), ...await defile(b, 12000, 148)];
    assert.ok(tour.filter((u) => urls.has(u)).length <= 76, 'la moitié au plus');
    const trois = new Set([...tour, ...await defile(b, 12000, 300)]);
    assert.ok(pasVues.every((i) => trois.has(p[i].image)), 'toutes passées en 3 tours');
  } finally { await b.fermer(); }
});

test('une nouvelle photo passe tout de suite, une photo effacée ne passe plus', async () => {
  const b = await ouvrir();
  try {
    const p = liste(100);
    await b.android('onPosts', lot(p));
    await b.avancer(2000);
    await defile(b, 12000, 10);
    const neuve = envoi({ seen: true });
    const sans = [neuve, ...p.filter((_, i) => i !== 50)];
    await b.android('onPosts', lot(sans));
    const vues = await defile(b, 12000, 99);
    assert.ok(vues.slice(0, 2).includes(neuve.image), 'la nouvelle d\'abord');
    assert.ok(!vues.includes(p[50].image), 'l\'effacée jamais');
  } finally { await b.fermer(); }
});
