// Dominos contre l'ordinateur (dominos.js, 25/12) : les règles, 1 000 parties jouées par la machine, puis l'écran.
// Lancement : node --test android/tests/dominos.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot, envoi } = require('./banc');
const D = require('../app/src/main/assets/dominos.js');

const graine = (s) => { const h = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; for (let i = 0; i < 9; i++) h(); return h; };

test('la donne : 28 dominos, 7 chacun, le plus fort double commence et ouvre le jeu', () => {
  assert.strictEqual(D.jeuComplet().length, 28);
  for (let g = 1; g < 200; g++) {
    const s = D.nouvellePartie(graine(g * 31)), tous = s.mains[0].concat(s.mains[1]);
    assert.deepStrictEqual([s.mains[0].length, s.mains[1].length, s.pioche.length], [7, 7, 14]);
    const doubles = tous.filter((d) => d.a === d.b).map((d) => d.a);
    const ouvre = D.coups(s, s.tour);
    assert.strictEqual(ouvre.length, 1);
    const d = s.mains[s.tour].find((x) => x.id === ouvre[0].id);
    if (doubles.length) assert.deepStrictEqual([d.a, d.b], [Math.max(...doubles), Math.max(...doubles)]);
  }
});

test('poser et piocher : les nombres se touchent, on ne pioche que si rien ne va, pioche vide on passe, jeu bloqué aux points', () => {
  const s = D.nouvellePartie(graine(5)), L = D.jeuComplet(), d = (a, b) => L.find((x) => x.a === a && x.b === b);
  Object.assign(s, { mains: [[d(1, 6), d(2, 3)], [d(4, 4), d(5, 5)]], pioche: [d(0, 1), d(0, 0)], chaine: [{ id: d(6, 6).id, g: 6, d: 6 }], premier: d(6, 6).id, tour: 0 });
  assert.strictEqual(D.piocher(s, 0), null, 'elle peut jouer : pas de pioche');
  assert.ok(!D.poser(s, 0, d(2, 3).id, 'g'));
  assert.ok(D.poser(s, 0, d(1, 6).id, 'g'));
  assert.deepStrictEqual(D.bouts(s), { g: 1, d: 6 });
  assert.deepStrictEqual(D.piocher(s, 1), [d(0, 0).id, d(0, 1).id], 'jusqu\'à pouvoir jouer');
  assert.ok(D.poser(s, 1, d(0, 1).id, 'g'));
  assert.deepStrictEqual(D.piocher(s, 0), [], 'pioche vide : elle passe');
  assert.strictEqual(s.tour, 1);
  assert.ok(D.poser(s, 1, d(0, 0).id, 'g'));
  D.piocher(s, 0); D.piocher(s, 1);
  assert.ok(s.bloque);
  assert.strictEqual(s.gagnant, 0, '5 points contre 18');
});

test('1 000 parties : toujours une fin, 28 dominos, chaîne juste ; la chaîne tient sur la table sans se chevaucher', () => {
  const boite = (p) => (p.debout ? [p.x - 0.5, p.y - 1, p.x + 0.5, p.y + 1] : [p.x - 1, p.y - 0.5, p.x + 1, p.y + 0.5]);
  const gagne = {};
  for (const [a, b, combien] of [['classique', 'classique', 500], ['classique', 'releve', 350], ['classique', 'expert', 150]]) {
    const r = [0, 0, 0];
    for (let g = 0; g < combien; g++) {
      const h = graine(g * 7919 + 3), s = D.nouvellePartie(h);
      let n = 0;
      while (s.gagnant < 0) {
        assert.ok(++n < 100, 'partie sans fin');
        const j = s.tour;
        if (!D.coups(s, j).length) D.piocher(s, j);
        if (s.tour !== j || s.gagnant >= 0) continue;
        const c = D.choisir(s, j, j ? b : a, h);
        assert.ok(D.poser(s, j, c.id, c.bout));
        assert.strictEqual(new Set([...s.mains[0], ...s.mains[1], ...s.pioche, ...s.chaine].map((x) => x.id)).size, 28);
        for (let k = 1; k < s.chaine.length; k++) assert.strictEqual(s.chaine[k - 1].d, s.chaine[k].g);
        let u = 7, q;
        do { u -= 0.2; q = D.disposer(s.chaine, s.premier, 114 / u); } while (u > 3.4 && (q.maxY - q.minY) * u > 42);
        assert.ok(u > 4.4, 'dominos assez grands : ' + u);
        const B = q.l.concat([q.g]).map(boite);
        for (let x = 0; x < B.length; x++) for (let y = x + 1; y < B.length; y++) assert.ok(!(B[x][0] < B[y][2] - 0.01 && B[y][0] < B[x][2] - 0.01 && B[x][1] < B[y][3] - 0.01 && B[y][1] < B[x][3] - 0.01), 'un domino sur un autre');
      }
      r[s.gagnant]++;
    }
    gagne[b] = r[1] / combien;
  }
  assert.ok(gagne.classique > 0.4 && gagne.classique < 0.6, 'Classique : une chance sur deux, ' + gagne.classique);
  assert.ok(gagne.releve > gagne.classique + 0.05 && gagne.expert > 0.58, JSON.stringify(gagne));
});

// ---------- L'écran ----------

const etat = (b) => b.page.evaluate(() => JSON.parse(localStorage.getItem('papote.jeux')).parties.dominos);
const erreurs = async (b) => (await b.appels('erreurJS')).concat(await b.appels('logError')).map((a) => a.args.join(' '));
async function ouvrirDominos(niveau) {
  const b = await ouvrir('2026-12-26T10:00:00', { telephone: true });
  await b.android('onStatus', { state: 'ok' });
  await b.android('onPosts', lot(Array.from({ length: 4 }, () => envoi({ seen: true })), { options: { lecture: true, sos: true, meteo: true, rappelsAccueil: true, jeux: { paires: true, mots: true } } }));
  await b.avancer(9000);
  await b.toucher('.jeux-btn'); await b.toucher('[data-loisir=jeux]'); await b.toucher('[data-jeu=dominos]'); await b.toucher(`[data-niveau=${niveau}]`);
  return b;
}

for (const niveau of ['classique', 'releve', 'expert']) {
  test(`écran : trois parties entières (${niveau}) ; rien ne dépasse, un domino qui ne va pas le dit`, async () => {
    const b = await ouvrirDominos(niveau);
    try {
      let refus = 0;
      for (let partie = 0; partie < 3; partie++) {
        let n = 0;
        while (!(await etat(b)).fini) {
          assert.ok(++n < 80, 'partie bloquée : ' + (await b.texte('.jx-aide')));
          if ((await etat(b)).s.tour === 0) {
            if (!refus && (await etat(b)).s.chaine.length && await b.visible('.jx-carte-main.interdite')) {
              refus++;
              await b.toucher('.jx-carte-main.interdite');
              assert.match(await b.texte('.jx-aide'), /^Il faut un \d( ou un \d)?$/);
            }
            await b.page.evaluate((aide) => {
              const pioche = document.querySelector('.jx-piocher:not([hidden])'), leve = document.querySelector('.jx-do-table .jx-do-pose') ? null : document.querySelector('.jx-carte-main.choisie');
              if (pioche) pioche.click();
              else if (leve) leve.click();
              else if (aide) { document.querySelector('.jx-aide-moi').click(); document.querySelector('.jx-do-but.conseil').click(); }
              else { document.querySelector('.jx-carte-main:not(.interdite)').click(); const x = document.querySelector('.jx-do-but'); if (x) x.click(); }
            }, partie === 1);
            await b.page.evaluate(() => document.getAnimations().forEach((a) => { try { a.finish(); } catch (e) { /* sans fin */ } }));
            const dehors = await b.page.evaluate(() => {
              const t = document.querySelector('.jx-do-table').getBoundingClientRect(), m = document.querySelector('.jx-do-main').getBoundingClientRect();
              return [...document.querySelectorAll('.jx-do-pose')].filter((x) => { const r = x.getBoundingClientRect(); return r.left < t.left || r.right > t.right || r.top < t.top || r.bottom > t.bottom; }).length
                + [...document.querySelectorAll('.jx-do-main .jx-carte-main')].filter((x) => { const r = x.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.bottom > document.querySelector('.jx-bas').getBoundingClientRect().top; }).length
                + (document.querySelector('.jx-do-pioche').getBoundingClientRect().bottom > m.top + 2 ? 1 : 0);
            });
            assert.strictEqual(dehors, 0);
          }
          await b.avancer(2000);
        }
        await new Promise((r) => setTimeout(r, 400));
        assert.ok(!(await b.visible('.jx-aide-moi')) && !(await b.visible('.jx-piocher')));
        await b.toucher('.jx-autre');
        assert.ok(!(await etat(b)).fini);
        await b.toucher('.jx-accueil'); await b.toucher('.jeux-btn'); // la tablette ne revient pas seule à l'accueil
      }
      assert.deepStrictEqual(await erreurs(b), []);
    } finally { await b.fermer(); }
  });
}

// Tanguy, 29/12 : « domino ça devrait aller en 50 ou en 100 non ? »
test('écran : la partie se joue en 50 ou en 100, l\'ardoise suit d\'une manche à l\'autre et après un redémarrage', async () => {
  const b = await ouvrirDominos('classique');
  try {
    assert.strictEqual((await etat(b)).but, 50);
    await b.toucher('.jx-bas .jx-btn');
    await b.toucher('[data-but="100"]');
    await b.toucher('[data-niveau=releve]');
    assert.strictEqual((await etat(b)).but, 100);
    // Fin de manche fabriquée : à Mamie de poser son dernier domino, il reste 11 points à Philomène.
    const manche = async (ardoise) => {
      await b.page.evaluate((a) => {
        const g = JSON.parse(localStorage.getItem('papote.jeux')), p = g.parties.dominos;
        Object.assign(p, { ardoise: a, compte: false, fini: false, commence: true });
        Object.assign(p.s, { chaine: [{ id: 27, g: 6, d: 6 }, { id: 24, g: 6, d: 3 }], tour: 0, gagnant: -1, bloque: false, mains: [[{ id: 12, a: 1, b: 6 }], [{ id: 20, a: 3, b: 5 }, { id: 8, a: 1, b: 2 }]] });
        window.onbeforeunload = null; localStorage.setItem('papote.jeux', JSON.stringify(g));
      }, ardoise);
      await b.page.reload();
      await b.android('onStatus', { state: 'ok' });
      await b.android('onPosts', lot([envoi({ seen: true })], { options: { lecture: true, sos: true, meteo: true, rappelsAccueil: true, jeux: { paires: true, mots: true } } }));
      await b.avancer(9000);
      await b.toucher('.jeux-btn');
      await b.toucher('[data-domino="12"]');
      if (await b.visible('.jx-do-but')) await b.toucher('.jx-do-but');
      await b.avancer(500);
    };
    await manche([23, 17]);
    assert.deepStrictEqual((await etat(b)).ardoise, [34, 17]);
    assert.strictEqual(await b.texte('.jx-aide'), 'Domino ! Vous marquez 11 points');
    assert.strictEqual(await b.texte('.jx-autre'), 'Manche suivante');
    assert.ok(!(await b.visible('.an-fete')));
    await b.toucher('.jx-autre');
    assert.deepStrictEqual([(await etat(b)).ardoise, (await etat(b)).but, (await etat(b)).fini], [[34, 17], 100, false]);
    await manche([90, 95]);
    assert.deepStrictEqual((await etat(b)).ardoise, [101, 95]);
    assert.strictEqual(await b.texte('.jx-aide'), 'Vous gagnez la partie, bravo !');
    assert.strictEqual(await b.texte('.jx-autre'), 'Autre partie');
    await b.toucher('.jx-autre');
    assert.deepStrictEqual([(await etat(b)).ardoise, (await etat(b)).but], [[0, 0], 100]);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});
