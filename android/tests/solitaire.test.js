// Règles du solitaire (solitaire.js, 24/12). Sans navigateur : seulement les règles.
// Lancement : node --test android/tests/solitaire.test.js
const test = require('node:test');
const assert = require('node:assert');
const S = require('../app/src/main/assets/solitaire.js');

const C = (v, c) => ({ id: 'PCKT'.indexOf(c) * 13 + v, v, c });
// Position préparée : colonnes [[dos], [face]], pioche, rangements.
function position(cols, talon = [], vu = 0, base = {}) {
  const col = Array.from({ length: 7 }, (_, i) => ({ dos: (cols[i] || [[], []])[0].slice(), face: (cols[i] || [[], []])[1].slice() }));
  return { donne: 1, coups: [], talon, vu, col, base: { P: 0, C: 0, K: 0, T: 0, ...base } };
}
const toutes = (s) => s.talon.length + s.col.reduce((n, c) => n + c.dos.length + c.face.length, 0) + s.base.P + s.base.C + s.base.K + s.base.T;

test('la donne : 52 cartes différentes, 1 à 7 par colonne dont une seule visible, 24 à la pioche', () => {
  const s = S.nouvelle(S.DONNES[0]);
  assert.deepStrictEqual(s.col.map((c) => c.dos.length), [0, 1, 2, 3, 4, 5, 6]);
  assert.ok(s.col.every((c) => c.face.length === 1));
  assert.strictEqual(s.talon.length, 24);
  assert.strictEqual(new Set(s.talon.concat(...s.col.map((c) => c.dos.concat(c.face))).map((c) => c.id)).size, 52);
  assert.deepStrictEqual(S.nouvelle(S.DONNES[0]), s, 'même numéro, même donne');
  assert.strictEqual(new Set(S.DONNES).size, 400);
});

test('les coups permis : couleurs alternées en descendant, un roi dans une colonne vide, l\'as en haut', () => {
  const s = position([[[C(4, 'T')], [C(8, 'C'), C(7, 'P')]], [[], [C(9, 'P')]], [[], [C(9, 'C')]], [[], [C(13, 'K')]], [[], [C(1, 'K')]]]);
  assert.ok(S.permis(s, ['c', 0, 0, 1]), 'le 8 rouge et sa suite sur le 9 noir');
  assert.ok(!S.permis(s, ['c', 0, 0, 2]), 'pas sur un 9 rouge');
  assert.ok(!S.permis(s, ['c', 0, 0, 5]), 'pas dans une colonne vide');
  assert.ok(S.permis(s, ['c', 3, 0, 5]), 'un roi, oui');
  assert.ok(S.permis(s, ['c', 4, 0, 'b']) && !S.permis(s, ['c', 0, 1, 'b']));
  assert.strictEqual(S.meilleurBut(s, ['c', 3, 0]), null, 'un roi au fond de sa colonne ne bouge pas pour rien');
  assert.strictEqual(S.meilleurBut(s, ['c', 4, 0]), 'b');
  assert.strictEqual(S.meilleurBut(s, ['c', 0, 0]), 1);
  assert.ok(S.jouer(s, ['c', 0, 0, 1]));
  assert.deepStrictEqual(s.col[1].face.map((c) => c.v), [9, 8, 7]);
  assert.deepStrictEqual(s.col[0], { dos: [], face: [C(4, 'T')] }, 'la carte cachée se découvre');
  assert.ok(!S.jouer(s, ['c', 0, 0, 1]), 'coup interdit : rien ne change');
  assert.strictEqual(s.coups.length, 1);
});

test('la pioche : une carte à la fois, reprise autant de fois qu\'on veut dans le même ordre', () => {
  const s = S.nouvelle(S.DONNES[3]), ordre = s.talon.map((c) => c.id);
  for (let tour = 0; tour < 3; tour++) {
    for (let i = 0; i < 24; i++) { S.jouer(s, ['p']); assert.strictEqual(s.talon[s.vu - 1].id, ordre[i]); }
    S.jouer(s, ['p']);
    assert.strictEqual(s.vu, 0);
  }
});

test('annuler : au hasard, chaque position se retrouve exactement, et aucune carte ne se perd', () => {
  let g = 5; const alea = (n) => { g = (g * 16807) % 2147483647; return g % n; };
  for (let partie = 0; partie < 30; partie++) {
    let s = S.nouvelle(S.DONNES[partie * 13]);
    const vues = [JSON.stringify(s)];
    for (let i = 0; i < 60; i++) {
      const l = [['p']];
      for (const but of ['b', 0, 1, 2, 3, 4, 5, 6]) {
        l.push(['t', but]);
        s.col.forEach((c, n) => c.face.forEach((_, r) => l.push(['c', n, r, but])));
      }
      const bons = l.filter((c) => S.permis(s, c));
      S.jouer(s, bons[alea(bons.length)]);
      assert.strictEqual(toutes(s), 52);
      vues.push(JSON.stringify(s));
    }
    for (let n = 1; n <= 60; n++) { s = S.revenir(s, 1); assert.strictEqual(JSON.stringify(s), vues[60 - n]); }
  }
});

test('toutes les donnes se gagnent en suivant « Aide-moi », sans jamais tourner en rond ni reculer', () => {
  // Un chemin pour les 400 ; une donne sur dix jouée coup par coup (les 400 l'ont été le 24/12 : 40 s).
  for (const d of S.DONNES) assert.ok(S.chemin(S.nouvelle(d), 1500), `donne ${d} : un chemin`);
  for (const d of S.DONNES.filter((_, i) => i % 10 === 0)) {
    const s = S.nouvelle(d);
    let n = 0;
    while (!S.finToute(s) && !S.gagnee(s)) {
      const c = S.conseil(s);
      assert.notStrictEqual(c.quoi, 'reculer', `donne ${d}`);
      assert.ok(S.jouer(s, c.quoi === 'piocher' ? ['p'] : c.coup), `donne ${d} : le conseil est jouable`);
      assert.ok(++n < 400, `donne ${d} : ça avance`);
    }
    while (S.rangerUne(s));
    assert.ok(S.gagnee(s), `donne ${d} gagnée`);
    assert.strictEqual(toutes(s), 52);
  }
});

test('après des coups au hasard, « Aide-moi » finit toujours la partie, en reprenant plus tôt s\'il le faut', () => {
  let g = 11; const alea = (n) => { g = (g * 16807) % 2147483647; return g % n; };
  let recules = 0;
  for (let partie = 0; partie < 40; partie++) {
    let s = S.nouvelle(S.DONNES[399 - partie * 9]);
    for (let i = 0; i < 80 && !S.finToute(s); i++) {
      const l = [];
      s.col.forEach((c, n) => c.face.forEach((_, r) => { for (const but of ['b', 0, 1, 2, 3, 4, 5, 6]) l.push(['c', n, r, but]); }));
      for (const but of ['b', 0, 1, 2, 3, 4, 5, 6]) l.push(['t', but]);
      const bons = l.filter((c) => S.permis(s, c));
      S.jouer(s, bons.length && alea(3) ? bons[alea(bons.length)] : ['p']);
    }
    for (let n = 0; n < 500 && !S.finToute(s) && !S.gagnee(s); n++) {
      const c = S.conseil(s);
      if (c.quoi === 'reculer') { recules++; s = S.revenir(s, c.n); } else S.jouer(s, c.quoi === 'piocher' ? ['p'] : c.coup);
    }
    while (S.rangerUne(s));
    assert.ok(S.gagnee(s), `partie ${partie}`);
  }
  assert.ok(recules > 0, 'le cas « plus de chemin » a bien été essayé');
});
