// Règles du rami contre l'ordinateur (rami.js, menu « Loisirs », 23/12). Sans navigateur : seulement les règles.
// Lancement : node --test android/tests/rami.test.js
const test = require('node:test');
const assert = require('node:assert');
const R = require('../app/src/main/assets/rami.js');

let n = 1000;
const C = (v, c) => ({ id: n++, v, c });
const J = () => ({ id: n++, v: 0, c: 'J' });
// Hasard qui se rejoue à l'identique (essais stables).
function graine(s) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

test('le paquet : deux jeux de 52 et 4 jokers, 13 cartes chacun', () => {
  assert.strictEqual(R.paquet().length, 108);
  const s = R.nouvellePartie(graine(1));
  assert.strictEqual(s.mains[0].length, 13);
  assert.strictEqual(s.mains[1].length, 13);
  assert.strictEqual(s.jetees.length, 1);
  assert.strictEqual(s.pioche.length, 108 - 27);
  const vus = new Set([...s.mains[0], ...s.mains[1], ...s.pioche, ...s.jetees].map((c) => c.id));
  assert.strictEqual(vus.size, 108, 'aucune carte en double ni perdue');
});

test('groupes : même valeur, couleurs différentes, 3 ou 4 cartes', () => {
  assert.ok(R.combinaison([C(9, 'P'), C(9, 'C'), C(9, 'K')]).ok);
  assert.ok(R.combinaison([C(9, 'P'), C(9, 'C'), C(9, 'K'), C(9, 'T')]).ok);
  assert.match(R.combinaison([C(9, 'P'), C(9, 'P'), C(9, 'K')]).raison, /même couleur/);
  assert.match(R.combinaison([C(9, 'P'), C(9, 'C')]).raison, /au moins 3/);
  assert.ok(R.combinaison([C(9, 'P'), J(), C(9, 'K')]).ok, 'avec un joker');
  assert.strictEqual(R.combinaison([C(1, 'P'), C(1, 'C'), C(1, 'K')]).points, 33, 'as à 11');
  assert.strictEqual(R.combinaison([C(12, 'P'), C(12, 'C'), J()]).points, 30, 'figures à 10, joker compris');
});

test('suites : même couleur, qui se suivent, as en bas ou en haut, jamais R-A-2', () => {
  assert.ok(R.combinaison([C(3, 'T'), C(4, 'T'), C(5, 'T')]).ok);
  assert.ok(R.combinaison([C(5, 'T'), C(3, 'T'), C(4, 'T')]).ok, 'dans le désordre');
  assert.match(R.combinaison([C(3, 'T'), C(4, 'C'), C(5, 'T')]).raison, /une seule couleur/);
  assert.match(R.combinaison([C(3, 'T'), C(4, 'T'), C(6, 'T')]).raison, /ne se suivent pas/);
  assert.strictEqual(R.combinaison([C(1, 'C'), C(2, 'C'), C(3, 'C')]).points, 6, 'A-2-3 : as à 1');
  assert.strictEqual(R.combinaison([C(12, 'C'), C(13, 'C'), C(1, 'C')]).points, 31, 'D-R-A : as à 11');
  assert.ok(!R.combinaison([C(13, 'C'), C(1, 'C'), C(2, 'C')]).ok, 'R-A-2 refusé');
  const trou = R.combinaison([C(3, 'T'), J(), C(5, 'T')]);
  assert.ok(trou.ok && trou.places[1] === 4, 'le joker bouche le trou');
  const bout = R.combinaison([C(12, 'K'), C(13, 'K'), J()]);
  assert.ok(bout.ok && bout.places[2] === 14 && bout.points === 31, 'le joker prolonge vers l\'as');
  assert.match(R.combinaison([C(3, 'T'), J(), J()]).raison, /Un seul joker/);
});

// Partie préparée : Mamie (0) a des cartes connues, c'est son tour.
function partie(main0, main1, dessus) {
  const s = R.nouvellePartie(graine(7));
  s.mains[0] = main0; s.mains[1] = main1 || [C(2, 'P'), C(7, 'C'), C(11, 'T')];
  s.jetees = [dessus || C(6, 'C')];
  return s;
}

test('un tour : piocher, puis jeter ; dans le bon ordre et à son tour seulement', () => {
  const s = partie([C(2, 'P'), C(5, 'C'), C(9, 'K')]);
  assert.match(R.jeter(s, 0, s.mains[0][0].id).raison, /Piochez d’abord/);
  assert.match(R.piocher(s, 1, 'pioche').raison, /pas votre tour/);
  const p = R.piocher(s, 0, 'pioche');
  assert.ok(p.ok);
  assert.strictEqual(s.mains[0].length, 4);
  assert.match(R.piocher(s, 0, 'pioche').raison, /Jetez d’abord/);
  assert.ok(R.jeter(s, 0, s.mains[0][0].id).ok);
  assert.strictEqual(s.tour, 1);
  assert.strictEqual(s.mains[0].length, 3);
});

test('la carte prise dans les jetées ne peut pas être rejetée tout de suite', () => {
  const dessus = C(6, 'C');
  const s = partie([C(2, 'P'), C(5, 'C'), C(9, 'K')], null, dessus);
  assert.ok(R.piocher(s, 0, 'jetee').ok);
  assert.match(R.jeter(s, 0, dessus.id).raison, /carte prise ce tour/);
  assert.ok(R.jeter(s, 0, s.mains[0][0].id).ok);
});

test('première pose : 51 points d\'un coup, sinon refusée sans rien perdre', () => {
  const petit = [C(2, 'P'), C(2, 'C'), C(2, 'K')];
  const s = partie([...petit, C(9, 'T'), C(4, 'C')]);
  R.piocher(s, 0, 'pioche');
  const r = R.poser(s, 0, [petit.map((c) => c.id)]);
  assert.match(r.raison, /51 points \(vous en avez 6\)/);
  assert.strictEqual(s.mains[0].length, 6, 'cartes gardées en main');
  assert.strictEqual(s.table.length, 0);

  const g1 = [C(13, 'P'), C(13, 'C'), C(13, 'K')]; // 30
  const g2 = [C(8, 'T'), C(9, 'T'), C(10, 'T'), C(11, 'T')]; // 37
  const s2 = partie([...g1, ...g2, C(4, 'C')]);
  R.piocher(s2, 0, 'pioche');
  const ok = R.poser(s2, 0, [g1.map((c) => c.id), g2.map((c) => c.id)]);
  assert.ok(ok.ok, ok.raison);
  assert.strictEqual(ok.points, 67);
  assert.strictEqual(s2.table.length, 2);
  assert.strictEqual(s2.mains[0].length, 2);
  // Ensuite, plus de minimum.
  s2.etape = 'jouer';
  const g3 = [C(2, 'P'), C(2, 'C'), C(2, 'K')];
  s2.mains[0].push(...g3);
  assert.ok(R.poser(s2, 0, [g3.map((c) => c.id)]).ok);
});

test('une carte ne sert pas deux fois et doit être dans la main', () => {
  const a = C(13, 'P');
  const s = partie([a, C(13, 'C'), C(13, 'K'), C(4, 'C')]);
  R.piocher(s, 0, 'pioche');
  assert.match(R.poser(s, 0, [[a.id, a.id, s.mains[0][1].id]]).raison, /pas dans votre main/);
  assert.match(R.poser(s, 0, [[99999, s.mains[0][1].id, s.mains[0][2].id]]).raison, /pas dans votre main/);
});

test('compléter la table après sa première pose, et reprendre un joker contre la vraie carte', () => {
  const suite = [C(8, 'T'), C(9, 'T'), J(), C(11, 'T'), C(12, 'T'), C(13, 'T')]; // joker = 10 de trèfle ; 8+9+10+30 = 57
  const dix = C(10, 'T'), sept = C(7, 'T'), autre = C(4, 'C');
  const s = partie([...suite, dix, sept, autre]);
  R.piocher(s, 0, 'pioche');
  assert.match(R.completer(s, 0, sept.id, 0).raison, /n’existe pas|Posez d’abord/);
  assert.ok(R.poser(s, 0, [suite.map((c) => c.id)]).ok);
  assert.match(R.completer(s, 0, autre.id, 0).raison, /ne va pas/);
  assert.ok(R.completer(s, 0, sept.id, 0).ok, 'le 7 se met au bout');
  assert.strictEqual(s.table[0].cartes[0].v, 7, 'rangé à sa place');
  const r = R.completer(s, 0, dix.id, 0);
  assert.ok(r.ok && r.joker, 'le vrai 10 remplace le joker');
  assert.ok(s.mains[0].some((c) => c.c === 'J'), 'le joker revient dans la main');
  assert.ok(!s.table[0].cartes.some((c) => c.c === 'J'));
});

test('poser ou jeter sa dernière carte termine la partie', () => {
  const g1 = [C(13, 'P'), C(13, 'C'), C(13, 'K')];
  const g2 = [C(8, 'T'), C(9, 'T'), C(10, 'T')];
  const s = partie([...g1, ...g2]);
  R.piocher(s, 0, 'pioche');
  const der = s.mains[0][s.mains[0].length - 1];
  assert.ok(R.poser(s, 0, [g1.map((c) => c.id), g2.map((c) => c.id)]).ok);
  assert.strictEqual(s.gagnant, -1, 'il reste la carte piochée');
  const j = R.jeter(s, 0, der.id);
  assert.ok(j.fini);
  assert.strictEqual(s.gagnant, 0);
  assert.match(R.piocher(s, 1, 'pioche').raison, /finie/);
});

test('l\'ordinateur ne joue qu\'à son tour, finit toujours son tour, et ne triche pas', () => {
  const s = R.nouvellePartie(graine(3));
  assert.deepStrictEqual(R.ordiJoue(s), [], 'pas son tour : rien');
  R.piocher(s, 0, 'pioche');
  R.jeter(s, 0, s.mains[0][0].id);
  const avant = s.pioche.length;
  const coups = R.ordiJoue(s, graine(4));
  assert.strictEqual(coups[0].coup, 'piocher');
  assert.strictEqual(coups[coups.length - 1].coup, 'jeter');
  assert.strictEqual(s.tour, 0, 'à Mamie');
  assert.ok(s.pioche.length === avant - 1 || coups[0].source === 'jetee');
});

test('l\'ordinateur (normal) prend la carte jetée qui lui fait une combinaison', () => {
  const s = partie([C(2, 'P')], [C(13, 'P'), C(13, 'C'), C(4, 'T'), C(7, 'K')], C(13, 'K'));
  s.tour = 1;
  const coups = R.ordiJoue(s, graine(5), 'normal');
  assert.strictEqual(coups[0].source, 'jetee');
});

test('des parties entières ordinateur contre ordinateur se terminent, sans carte perdue ni règle cassée', () => {
  for (let g = 1; g <= 60; g++) {
    const h = graine(g * 97);
    const s = R.nouvellePartie(h);
    let tours = 0;
    while (s.gagnant < 0 && tours < 2000) {
      // Mamie jouée par le même ordinateur : on échange les places le temps d'un tour.
      if (s.tour === 0) {
        s.mains.reverse(); s.aPose.reverse(); s.table.forEach((t) => { t.joueur = 1 - t.joueur; }); s.tour = 1;
        R.ordiJoue(s, h);
        s.mains.reverse(); s.aPose.reverse(); s.table.forEach((t) => { t.joueur = 1 - t.joueur; });
        if (s.gagnant >= 0) s.gagnant = 1 - s.gagnant; else s.tour = 1;
      } else R.ordiJoue(s, h);
      tours++;
      const total = s.mains[0].length + s.mains[1].length + s.pioche.length + s.jetees.length + s.table.reduce((n, t) => n + t.cartes.length, 0);
      assert.strictEqual(total, 108, 'partie ' + g + ', tour ' + tours + ' : aucune carte perdue');
      for (const t of s.table) assert.ok(R.combinaison(t.cartes).ok, 'la table reste juste');
    }
    assert.ok(s.gagnant >= 0, 'partie ' + g + ' finie (' + tours + ' tours)');
  }
});

test('la main se range par couleur puis valeur, jokers au bout', () => {
  const m = R.trierMain([J(), C(5, 'C'), C(2, 'P'), C(1, 'C')]);
  assert.deepStrictEqual(m.map((c) => c.c + c.v), ['P2', 'C1', 'C5', 'J0']);
});

// Fait jouer une partie : joueur 0 au niveau n0, joueur 1 au niveau n1. Rend le gagnant.
function duel(h, n0, n1) {
  const s = R.nouvellePartie(h);
  let tours = 0;
  while (s.gagnant < 0 && tours < 2000) {
    if (s.tour === 0) {
      s.mains.reverse(); s.aPose.reverse(); s.tour = 1;
      R.ordiJoue(s, h, n0);
      s.mains.reverse(); s.aPose.reverse();
      if (s.gagnant >= 0) s.gagnant = 1 - s.gagnant; else s.tour = 1;
    } else R.ordiJoue(s, h, n1);
    tours++;
  }
  return s.gagnant;
}

test('niveau facile (par défaut) : l\'ordinateur normal le bat nettement plus souvent', () => {
  const h = graine(2024);
  let normal = 0;
  const N = 200;
  for (let g = 0; g < N; g++) if (duel(h, 'normal', 'facile') === 0) normal++;
  assert.ok(normal > N * 0.6, 'normal gagne ' + normal + ' fois sur ' + N);
});

test('« Aide-moi » : quelle carte prendre, quoi poser, où compléter, quoi jeter', () => {
  // Avant de piocher : la carte jetée qui fait un brelan.
  const s = partie([C(13, 'P'), C(13, 'C'), C(4, 'T'), C(7, 'K')], null, C(13, 'K'));
  assert.deepStrictEqual(R.conseil(s, 0), { quoi: 'jetee' });
  const s2 = partie([C(13, 'P'), C(2, 'C'), C(4, 'T')], null, C(9, 'K'));
  assert.deepStrictEqual(R.conseil(s2, 0), { quoi: 'pioche' });
  // Après la pioche : 51 points possibles → les cartes à poser.
  const g1 = [C(13, 'P'), C(13, 'C'), C(13, 'K')], g2 = [C(8, 'T'), C(9, 'T'), C(10, 'T'), C(11, 'T')];
  const s3 = partie([...g1, ...g2, C(4, 'C'), C(6, 'P')]);
  R.piocher(s3, 0, 'pioche');
  const c3 = R.conseil(s3, 0);
  assert.strictEqual(c3.quoi, 'poser');
  assert.deepStrictEqual(new Set(c3.ids), new Set([...g1, ...g2].map((c) => c.id)));
  assert.ok(R.poser(s3, 0, [g1.map((c) => c.id), g2.map((c) => c.id)]).ok, 'le conseil est jouable');
  // Moins de 51 points : pas de pose proposée, une carte à jeter.
  const s4 = partie([C(2, 'P'), C(2, 'C'), C(2, 'K'), C(13, 'T')]);
  R.piocher(s4, 0, 'pioche');
  assert.strictEqual(R.conseil(s4, 0).quoi, 'jeter');
  assert.ok(R.jeter(s4, 0, R.conseil(s4, 0).id).ok);
  // Après sa première pose : une carte qui va sur la table.
  const s5 = partie([C(7, 'T'), C(4, 'C')]);
  s5.aPose[0] = true;
  s5.table = [{ cartes: [C(8, 'T'), C(9, 'T'), C(10, 'T')], joueur: 1 }];
  s5.table[0].places = R.combinaison(s5.table[0].cartes).places;
  R.piocher(s5, 0, 'pioche');
  const c5 = R.conseil(s5, 0);
  if (c5.quoi === 'poser') return; // la carte piochée a pu faire une combinaison : conseil juste aussi
  assert.strictEqual(c5.quoi, 'completer');
  assert.strictEqual(c5.combinaison, 0);
  assert.ok(R.completer(s5, 0, c5.id, 0).ok);
});

test('« Aide-moi » : aucun conseil quand ce n\'est pas son tour ou que la partie est finie', () => {
  const s = R.nouvellePartie(graine(8));
  s.tour = 1;
  assert.strictEqual(R.conseil(s, 0), null);
  s.tour = 0; s.gagnant = 1;
  assert.strictEqual(R.conseil(s, 0), null);
});

// Tanguy, 29/12 : « il faut cliquer un par un ».
test('compléter la table avec plusieurs cartes : toutes, dans l\'ordre qui marche, ou aucune', () => {
  const s = partie([C(12, 'T'), C(11, 'T'), C(2, 'C'), C(3, 'K')]);
  s.aPose[0] = true;
  s.table = [{ cartes: [C(8, 'T'), C(9, 'T'), C(10, 'T')], joueur: 1 }, { cartes: [C(2, 'P'), C(2, 'K'), C(2, 'T')], joueur: 1 }];
  s.table.forEach((t) => { t.places = R.combinaison(t.cartes).places; });
  R.piocher(s, 0, 'pioche');
  const [dame, valet, deux, trois] = s.mains[0].map((c) => c.id);
  assert.deepStrictEqual(R.places(s, 0, [dame]), [], 'la dame seule ne va pas');
  assert.deepStrictEqual(R.places(s, 0, [dame, valet]), [0]);
  assert.deepStrictEqual(R.places(s, 0, [deux]), [1]);
  assert.ok(!R.completerAvec(s, 0, [dame, valet, trois], 0).ok);
  assert.strictEqual(s.table[0].cartes.length, 3, 'rien n\'a bougé');
  assert.ok(R.completerAvec(s, 0, [dame, valet], 0).ok);
  assert.deepStrictEqual(s.table[0].cartes.map((c) => c.v), [8, 9, 10, 11, 12]);
  assert.ok(R.jeter(s, 0, trois).ok);
});

test('en facile, l\'ordinateur ne pose rien avant son 4e tour, puis une combinaison à la fois', () => {
  const h = graine(99);
  let posees = 0;
  for (let g = 0; g < 60; g++) {
    const s = R.nouvellePartie(h);
    for (let n = 1; n < 40 && s.gagnant < 0; n++) {
      R.piocher(s, 0, 'pioche', h); R.jeter(s, 0, s.mains[0][0].id);
      const deja = s.aPose[1], pose = R.ordiJoue(s, h).filter((c) => c.coup === 'poser');
      if (!pose.length) continue;
      posees++;
      if (n < 4) assert.fail('posé au tour ' + n);
      if (deja) assert.strictEqual(pose[0].groupes.length, 1);
    }
  }
  assert.ok(posees > 60);
});
