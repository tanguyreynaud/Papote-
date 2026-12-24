// Rami à jetons, la main qui grossit (relecture Fable du 24/12, J3) : à 27 jetons sur une ligne, « 10 », « 12 » et « 13 »
// se lisaient « 1 ». Chaque nombre se voit en entier, tout tient à l'écran, chaque jeton se touche.
// Lancement : node --test android/tests/
const test = require('node:test');
const assert = require('node:assert');
const J = require('../app/src/main/assets/jetons.js');
const { ouvrir, lot, envoi } = require('./banc');

const OPT = { options: { lecture: true, sos: true, meteo: true, rappelsAccueil: true, jeux: { paires: true, mots: true } } };
const hasardDe = (g) => () => (g = (g * 1103515245 + 12345) % 2147483648) / 2147483648;

// Une partie où Mamie a exactement n jetons, dont beaucoup à deux chiffres.
function partie(n) {
  const s = J.nouvellePartie(hasardDe(5));
  s.tour = 0;
  while (s.mains[0].length < n) {
    const i = s.pioche.findIndex((t) => t.v >= 10);
    s.mains[0].push(s.pioche.splice(i < 0 ? 0 : i, 1)[0]);
  }
  return s;
}

for (const n of [14, 17, 18, 27, 34]) {
  test('main de ' + n + ' jetons : tous les nombres en entier, rien hors de l’écran', async () => {
    const b = await ouvrir('2026-12-28T15:00:00', { telephone: true });
    const demarrer = async () => {
      await b.android('onStatus', { state: 'ok' });
      await b.android('onPosts', lot([envoi({ seen: true })], OPT));
      await b.avancer(8000);
    };
    try {
      await demarrer();
      await b.page.evaluate((s) => localStorage.setItem('papote.jeux', JSON.stringify({ ecran: 'jetons', parties: { jetons: { niveau: 'classique', commence: true, fini: false, s } }, attente: {}, scores: {} })), partie(n));
      await b.page.reload();
      await demarrer();
      await b.toucher('.jeux-btn');
      await b.avancer(3000);
      await new Promise((r) => setTimeout(r, 1500)); // l'arrivée animée des jetons
      const r = await b.page.evaluate(() => {
        const main = document.querySelector('.jx-jetons .jx-main'), l = [...main.querySelectorAll('.jx-carte-main')];
        const caches = l.filter((e) => {
          const plage = document.createRange();
          plage.selectNodeContents(e.querySelector('b') || e);
          const c = plage.getBoundingClientRect(), y = c.top + c.height / 2;
          return [c.left + 1, c.left + c.width / 2, c.right - 1].some((x) => { const d = document.elementFromPoint(x, y); return !d || !e.contains(d); });
        }).map((e) => e.textContent);
        const hors = l.filter((e) => { const c = e.getBoundingClientRect(); return c.left < 0 || c.right > innerWidth || c.bottom > innerHeight; }).length;
        const table = document.querySelector('.jx-jetons .jx-table').getBoundingClientRect(), bas = Math.max(...l.map((e) => e.getBoundingClientRect().bottom));
        const boutons = Math.min(...[...document.querySelectorAll('#view-jeux button')].filter((e) => /Retour|Aide-moi/.test(e.textContent) && e.getClientRects().length).map((e) => e.getBoundingClientRect().top));
        return { nb: l.length, caches, hors, chevauche: table.bottom > Math.min(...l.map((e) => e.getBoundingClientRect().top)) + 1 || bas > boutons, lignes: new Set(l.map((e) => Math.round(e.getBoundingClientRect().top / 20))).size };
      });
      assert.deepStrictEqual(r, { nb: n, caches: [], hors: 0, chevauche: false, lignes: n > 17 ? 2 : 1 });
      assert.strictEqual((await b.appels('erreurJS')).length, 0);
    } finally { await b.fermer(); }
  });
}
