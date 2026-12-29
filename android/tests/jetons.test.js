// Règles du rami à jetons contre l'ordinateur (jetons.js, menu « Loisirs », 23/12). Sans navigateur.
// Lancement : node --test android/tests/jetons.test.js
const test = require('node:test');
const assert = require('node:assert');
const J = require('../app/src/main/assets/jetons.js');

let n = 2000;
const T = (v, c) => ({ id: n++, v, c });
const JK = () => ({ id: n++, v: 0, c: 'J' });
function graine(s) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
function partie(m0, m1) {
  const s = J.nouvellePartie(graine(3));
  s.mains[0] = m0; if (m1) s.mains[1] = m1;
  return s;
}

test('le sac : 106 jetons, 14 chacun', () => {
  assert.strictEqual(J.sac().length, 106);
  const s = J.nouvellePartie(graine(1));
  assert.strictEqual(s.mains[0].length, 14);
  assert.strictEqual(s.mains[1].length, 14);
  assert.strictEqual(s.pioche.length, 24, 'une partie courte (25/12, 29/12)');
});

test('combinaisons : groupes de couleurs différentes, suites d\'une couleur, 1 jamais après 13, jokers', () => {
  assert.ok(J.combinaison([T(7, 'B'), T(7, 'R'), T(7, 'N')]).ok);
  assert.match(J.combinaison([T(7, 'B'), T(7, 'B'), T(7, 'N')]).raison, /même couleur/);
  assert.ok(J.combinaison([T(11, 'V'), T(12, 'V'), T(13, 'V')]).ok);
  assert.ok(!J.combinaison([T(12, 'V'), T(13, 'V'), T(1, 'V')]).ok, '12-13-1 refusé');
  assert.strictEqual(J.combinaison([T(4, 'R'), JK(), T(6, 'R')]).places[1], 5);
  assert.strictEqual(J.combinaison([T(12, 'R'), T(13, 'R'), JK()]).places[2], 11, 'le joker se met en bas après 13');
  assert.ok(J.combinaison([T(5, 'R'), JK(), JK()]).ok, 'deux jokers permis');
  assert.strictEqual(J.combinaison([T(10, 'B'), T(10, 'R'), JK()]).points, 30);
});

test('première pose : 30 points ; sinon on pioche en finissant son tour', () => {
  const petits = [T(1, 'B'), T(2, 'B'), T(3, 'B')];
  const s = partie([...petits, T(9, 'R')]);
  assert.match(J.poser(s, 0, [petits.map((j) => j.id)]).raison, /30 points \(vous en avez 6\)/);
  const f = J.finirTour(s, 0);
  assert.ok(f.pioche, 'rien posé : un jeton pioché');
  assert.strictEqual(s.mains[0].length, 5);
  assert.strictEqual(s.tour, 1);
  const g = [T(10, 'B'), T(10, 'R'), T(10, 'V')];
  const s2 = partie([...g, T(2, 'N')]);
  assert.ok(J.poser(s2, 0, [g.map((j) => j.id)]).ok);
  assert.strictEqual(J.finirTour(s2, 0).pioche, null, 'posé : pas de pioche');
});

test('après avoir pioché, on peut encore poser ; on ne pioche qu\'une fois, et jamais après avoir posé', () => {
  const s = partie([T(10, 'B'), T(10, 'R'), T(2, 'N')]);
  assert.strictEqual(J.peutPoser(s, 0), false);
  s.pioche.push(T(10, 'V'));
  assert.strictEqual(J.piocher(s, 0).pioche.v, 10);
  assert.strictEqual(s.tour, 0, 'c\'est encore à Mamie');
  assert.strictEqual(J.peutPoser(s, 0), true);
  assert.match(J.piocher(s, 0).raison, /déjà pioché/);
  assert.ok(J.poser(s, 0, [s.mains[0].filter((j) => j.v === 10).map((j) => j.id)]).ok);
  const pioche = s.pioche.length;
  J.finirTour(s, 0);
  assert.strictEqual(s.pioche.length, pioche, 'pas de deuxième jeton');
  assert.strictEqual(s.tour, 1);
  const s2 = partie([T(10, 'B'), T(10, 'R'), T(10, 'V'), T(2, 'N')]);
  J.poser(s2, 0, [s2.mains[0].slice(0, 3).map((j) => j.id)]);
  assert.match(J.piocher(s2, 0).raison, /déjà posé/);
});

test('compléter la table après sa première pose ; dernier jeton posé = fini', () => {
  const g = [T(10, 'B'), T(10, 'R'), T(10, 'V')], dix = T(10, 'N'), onze = T(11, 'B');
  const s = partie([...g, dix, onze]);
  assert.match(J.completer(s, 0, dix.id, 0).raison, /Posez d’abord|n’existe pas/);
  J.poser(s, 0, [g.map((j) => j.id)]);
  assert.match(J.completer(s, 0, onze.id, 0).raison, /ne va pas/);
  assert.ok(J.completer(s, 0, dix.id, 0).ok);
  s.table.push({ jetons: [T(8, 'B'), T(9, 'B'), T(10, 'B')], joueur: 1 });
  const r = J.completer(s, 0, onze.id, 1);
  assert.ok(r.ok);
  assert.strictEqual(s.gagnant, 0);
});

test('pioche vide, deux passes : le moins de points gagne, et autant de points = égalité', () => {
  for (const [moi, lui, gagnant] of [[4, 9, 0], [9, 4, 1], [7, 7, 2]]) {
    const s = partie([T(moi, 'B')], [T(lui, 'R')]);
    s.pioche = [];
    J.finirTour(s, 0); J.finirTour(s, 1);
    assert.strictEqual(s.gagnant, gagnant);
  }
});

test('« Aide-moi » : poser, compléter ou piocher', () => {
  const g = [T(10, 'B'), T(10, 'R'), T(10, 'V')];
  assert.strictEqual(J.conseil(partie([...g, T(2, 'N')]), 0).quoi, 'poser');
  assert.strictEqual(J.conseil(partie([T(1, 'B'), T(2, 'B'), T(3, 'B'), T(9, 'R')]), 0).quoi, 'piocher', 'moins de 30 points');
  const s = partie([T(11, 'B'), T(3, 'R')]);
  s.aPose[0] = true; s.table = [{ jetons: [T(8, 'B'), T(9, 'B'), T(10, 'B')], joueur: 1 }];
  assert.deepStrictEqual(J.conseil(s, 0), { quoi: 'completer', id: s.mains[0][0].id, combinaison: 0 });
});

test('parties entières ordinateur contre ordinateur : elles finissent, aucun jeton perdu, la table reste juste', () => {
  for (let g = 1; g <= 60; g++) {
    const h = graine(g * 13);
    const s = J.nouvellePartie(h);
    let tours = 0;
    while (s.gagnant < 0 && tours < 60) {
      if (s.tour === 0) {
        s.mains.reverse(); s.aPose.reverse(); s.tour = 1;
        J.ordiJoue(s, h, g % 2 ? 'facile' : 'normal');
        s.mains.reverse(); s.aPose.reverse();
        if (s.gagnant >= 0) s.gagnant = s.gagnant === 2 ? 2 : 1 - s.gagnant; else s.tour = 1;
      } else J.ordiJoue(s, h);
      tours++;
      const total = s.mains[0].length + s.mains[1].length + s.pioche.length + s.table.reduce((t, c) => t + c.jetons.length, 0);
      assert.strictEqual(total, 52, 'partie ' + g);
      for (const c of s.table) assert.ok(J.combinaison(c.jetons).ok);
    }
    assert.ok(s.gagnant >= 0, 'partie ' + g + ' finie');
  }
});

// ---------- Défaire et refaire la table (Tanguy, 29/12) ----------
const table = (s, ...combis) => { s.aPose = [true, true]; s.table = combis.map((jetons) => ({ jetons, places: J.combinaison(jetons).places, joueur: 1 })); return s; };
const lue = (s) => s.table.map((t) => t.jetons.map((j) => j.v + j.c).join(' '));

test('un nombre que la suite a déjà la coupe en deux ; une combinaison trop courte refuse', () => {
  const cinq = T(5, 'V'), quatre = T(4, 'V');
  const s = table(partie([cinq, quatre, T(1, 'N')]), [3, 4, 5, 6, 7].map((v) => T(v, 'V')));
  assert.deepStrictEqual(J.places(s, 0, [quatre.id]), []);
  assert.deepStrictEqual(J.places(s, 0, [cinq.id]), [0]);
  assert.ok(J.deplacer(s, [cinq.id], 0).ok);
  assert.deepStrictEqual(lue(s), ['3V 4V 5V', '5V 6V 7V']);
  assert.ok(J.finirTour(s, 0).ok);
  assert.strictEqual(s.debut, null);
});

test('prendre au milieu : la suite se coupe, ce qui est bancal empêche de finir ; « Tout remettre » rend tout', () => {
  const a = T(5, 'B'), b = T(5, 'R'), milieu = T(5, 'V');
  const s = table(partie([a, b, T(8, 'V')]), [T(3, 'V'), T(4, 'V'), milieu, T(6, 'V'), T(7, 'V')]);
  const avant = JSON.stringify([s.mains[0], s.table]);
  assert.ok(J.deplacer(s, [a.id, b.id, milieu.id], -1).ok);
  assert.deepStrictEqual(lue(s), ['3V 4V', '6V 7V', '5B 5R 5V']);
  assert.deepStrictEqual(J.bancales(s), [0, 1]);
  assert.match(J.finirTour(s, 0).raison, /orange/);
  assert.strictEqual(s.tour, 0);
  assert.ok(J.deplacer(s, [s.mains[0][0].id], 1).ok, 'le 8 va sur 6-7');
  assert.strictEqual(s.gagnant, -1, 'main vide mais table bancale : pas gagné');
  assert.ok(J.toutRemettre(s).ok);
  assert.strictEqual(JSON.stringify([s.mains[0], s.table]), avant);
  assert.strictEqual(s.posesDuTour, 0);
});

test('table remuée sans rien poser : piocher la remet comme avant ; avant ses 30 points, on ne touche pas à la table', () => {
  const x = T(8, 'N');
  const s = table(partie([T(1, 'N')]), [T(8, 'B'), T(8, 'R'), T(8, 'V'), x], [T(5, 'N'), T(6, 'N'), T(7, 'N')]);
  const avant = JSON.stringify(s.table);
  assert.ok(J.deplacer(s, [x.id], 1).ok);
  assert.deepStrictEqual(lue(s), ['8B 8R 8V', '5N 6N 7N 8N']);
  assert.strictEqual(s.posesDuTour, 0);
  assert.ok(J.finirTour(s, 0).pioche);
  assert.strictEqual(JSON.stringify(s.table), avant);
  s.tour = 0; s.aPose[0] = false;
  assert.match(J.deplacer(s, [x.id], 1).raison, /30 points/);
});

test('« Aide-moi » propose un jeton de la table qui se prend sans rien casser', () => {
  const x = T(8, 'V');
  const s = table(partie([T(8, 'B'), T(8, 'R'), T(1, 'N')]), [T(5, 'V'), T(6, 'V'), T(7, 'V'), x]);
  const c = J.conseil(s, 0);
  assert.strictEqual(c.quoi, 'emprunter');
  assert.ok(J.deplacer(s, c.ids, -1).ok);
  assert.deepStrictEqual(J.bancales(s), []);
});

test('mille coups au hasard sur la table : jamais un jeton perdu ni en double, « Tout remettre » exact', () => {
  let x = 31; const h = () => { x = (x * 16807) % 2147483647; return x / 2147483647; };
  for (let g = 0; g < 40; g++) {
    const s = J.nouvellePartie(h); s.aPose = [true, true];
    for (let n = 0; n < 12 && s.gagnant < 0; n++) { s.tour = 1; J.ordiJoue(s, h, 'normal'); }
    if (s.gagnant >= 0) continue;
    s.tour = 0;
    const avant = JSON.stringify([s.mains[0], s.table]);
    const tous = () => s.mains[0].concat(...s.table.map((t) => t.jetons)).map((j) => j.id).sort((a, b) => a - b).join();
    const debut = tous();
    let faits = 0;
    for (let k = 0; k < 200 && s.gagnant < 0; k++) {
      const l = tous().split(',').map(Number), ids = [...new Set([0, 1, 2].slice(0, 1 + Math.floor(h() * 3)).map(() => l[Math.floor(h() * l.length)]))];
      if (J.deplacer(s, ids, Math.floor(h() * (s.table.length + 1)) - 1).ok) faits++;
      assert.strictEqual(tous(), debut);
      assert.ok(s.table.every((t) => t.jetons.length && t.places.length === t.jetons.length));
    }
    if (faits && s.gagnant < 0) { assert.ok(J.toutRemettre(s).ok); assert.strictEqual(JSON.stringify([s.mains[0], s.table]), avant); }
  }
});
