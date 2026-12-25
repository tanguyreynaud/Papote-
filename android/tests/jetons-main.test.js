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

async function ouvrirJeu(jeu, s, attente = 3000) {
  const b = await ouvrir('2026-12-28T15:00:00', { telephone: true });
  const demarrer = async () => {
    await b.android('onStatus', { state: 'ok' });
    await b.android('onPosts', lot([envoi({ seen: true })], OPT));
    await b.avancer(8000);
  };
  await demarrer();
  await b.page.evaluate(([jeu, s]) => localStorage.setItem('papote.jeux', JSON.stringify({ ecran: jeu, parties: { [jeu]: { niveau: 'classique', commence: true, fini: false, s } }, attente: {}, scores: {} })), [jeu, s]);
  await b.page.reload();
  await demarrer();
  await b.toucher('.jeux-btn');
  await b.avancer(attente);
  await new Promise((r) => setTimeout(r, 1500)); // l'arrivée animée des jetons
  return b;
}

for (const n of [14, 17, 18, 27, 34]) {
  test('main de ' + n + ' jetons : tous les nombres en entier, rien hors de l’écran', async () => {
    const b = await ouvrirJeu('jetons', partie(n));
    try {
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

test('batterie presque vide pendant une partie : l’étiquette ne couvre pas la consigne, même longue', async () => {
  const s = partie(27);
  const b = await ouvrirJeu('jetons', s);
  try {
    await b.etat({ secteur: false, niveau: 15 });
    await b.avancer(40000);
    await b.page.evaluate(() => [...document.querySelectorAll('#view-jeux button')].find((e) => /Aide-moi/.test(e.textContent)).click());
    await b.avancer(500);
    const r = await b.page.evaluate(() => {
      const plage = document.createRange(), aide = document.querySelector('.jx-aide'), e = document.querySelector('.power-banner');
      plage.selectNodeContents(aide);
      const t = plage.getBoundingClientRect(), b = e.getBoundingClientRect(), jeu = document.querySelector('.jx-jetons .jx-table').getBoundingClientRect();
      return { texte: aide.textContent, etiquette: e.textContent.trim(), ecart: Math.round(t.left - b.right), sousLeHaut: t.top >= 0 && t.bottom <= jeu.top && b.bottom <= jeu.top };
    });
    assert.match(r.texte, /Ces jetons se posent/);
    assert.match(r.etiquette, /Branchez vite la tablette/);
    assert.ok(r.ecart >= 8 && r.sousLeHaut, JSON.stringify(r));
    await b.etat({ secteur: true });
    await b.avancer(16000);
    assert.ok(await b.page.evaluate(() => getComputedStyle(document.querySelector('.jx-titre')).visibility === 'visible'), 'le titre revient');
  } finally { await b.fermer(); }
});

test('pioche vide : rien à poser, le tour passe tout seul ; les points et l\'égalité sont dits', async () => {
  const s = partie(14);
  s.pioche = [];
  s.table = [];
  s.mains = [[{ id: 901, v: 4, c: 'B' }, { id: 902, v: 9, c: 'R' }], [{ id: 903, v: 5, c: 'N' }, { id: 904, v: 8, c: 'V' }]];
  s.aPose = [false, false];
  const b = await ouvrirJeu('jetons', s, 500);
  try {
    assert.match(await b.texte('.jx-mes-points'), /Vos points : 13.*Le moins de points gagne/);
    assert.strictEqual(await b.texte('.jx-aide'), 'Rien à poser : vous passez');
    assert.ok(!(await b.visible('.jx-finir')) && !(await b.visible('.jx-aide-moi')), 'rien à toucher');
    await b.avancer(15000);
    assert.strictEqual(await b.texte('.jx-fin-mot b'), 'Égalité !');
    assert.strictEqual(await b.texte('.jx-fin-mot span'), 'La pioche est vide : 13 points chacun');
    assert.ok(!(await b.visible('.jx-fin-reste .jx-j')), 'aucun jeton montré à côté d\'Anatole');
    assert.ok(!(await b.visible('.an-fete')));
  } finally { await b.fermer(); }
});

test('pioche vide mais un jeton va encore : « Passer » reste, et la phrase dit pourquoi', async () => {
  const s = partie(14);
  s.pioche = [];
  s.table = [{ jetons: [{ id: 910, v: 5, c: 'B' }, { id: 911, v: 6, c: 'B' }, { id: 912, v: 7, c: 'B' }], joueur: 0 }];
  s.mains[0] = [{ id: 901, v: 4, c: 'B' }, { id: 902, v: 9, c: 'R' }];
  s.aPose = [true, false];
  const b = await ouvrirJeu('jetons', s);
  try {
    assert.strictEqual(await b.texte('.jx-aide'), 'Pioche vide : posez, ou passez');
    assert.strictEqual(await b.texte('.jx-finir'), 'Passer');
    await b.avancer(6000);
    assert.strictEqual(await b.texte('.jx-finir'), 'Passer', 'on attend Mamie');
  } finally { await b.fermer(); }
});
