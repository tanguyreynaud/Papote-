// Jeux de Loisirs, règles et « Aide-moi » : relecture Fable du 24/12, tête 3p746z 38cedb92.
// Lancement : node --test android/tests/      (sans navigateur)
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const A = path.join(__dirname, '..', 'app', 'src', 'main', 'assets');
const B = require(path.join(A, 'belote.js')), R = require(path.join(A, 'rami.js'));
const hasardDe = (g) => () => (g = (g * 1103515245 + 12345) % 2147483648) / 2147483648;
const c = (id, v, coul) => ({ id, v, c: coul });

// ---------- Belote : l'adversaire a coupé, on ne peut pas monter ----------
// Atout cœur. À gauche (3) entame l'as de pique, Mamie (0)… non : ici c'est à Mamie de jouer en dernier.
// Pli : 1 joue le roi de trèfle, 2 (partenaire de Mamie) fournit le 7 de trèfle, 3 coupe du valet de cœur (le plus fort).
// Mamie n'a pas de trèfle ; elle a le 7 de cœur (atout, plus petit que le valet) et le 8 de carreau.
function donneSousCoupe() {
  const s = B.nouvelleDonne(0, hasardDe(1));
  s.etape = 'jeu'; s.atout = 'C'; s.preneur = 1; s.reste = []; s.belote = -1;
  s.mains = [[c(100, 7, 'C'), c(101, 8, 'K')], [c(102, 9, 'P')], [c(103, 10, 'P')], [c(104, 12, 'P')]];
  s.pli = [{ joueur: 1, carte: c(105, 13, 'T') }, { joueur: 2, carte: c(106, 7, 'T') }, { joueur: 3, carte: c(107, 11, 'C') }];
  s.tour = 0;
  return s;
}
test('Belote, témoin : l’adversaire coupe, Mamie peut surcouper, elle y est obligée', () => {
  const s = donneSousCoupe();
  s.pli[2].carte = c(107, 8, 'C'); // il coupe du 8 : le 7 ne monte pas… on lui donne le 9
  s.mains[0][0] = c(100, 9, 'C');
  assert.deepStrictEqual(B.coupsPermis(s, 0).map((x) => x.id), [100]);
});
test('Belote : l’adversaire a coupé plus fort, Mamie doit quand même jouer atout (sous-couper)', () => {
  const s = donneSousCoupe();
  assert.deepStrictEqual(B.coupsPermis(s, 0).map((x) => x.id), [100],
    'règle courante : pas de trèfle, adversaire maître, on joue atout même plus petit ; ici le jeu impose le 8 de carreau et interdit le 7 d’atout');
});

// ---------- Rami : il ne reste qu'un joker en main ----------
// Sur la table, un brelan de 9 sans joker : un joker peut s'y ajouter. L'ordinateur a déjà posé, il lui reste un joker.
function partieJoker(qui) {
  const s = R.nouvellePartie(hasardDe(7));
  const joker = s.mains.flat().concat(s.pioche, s.jetees).find((x) => x.c === 'J');
  const neufs = ['P', 'C', 'K'].map((coul) => s.mains.flat().concat(s.pioche, s.jetees).find((x) => x.v === 9 && x.c === coul));
  const pris = new Set([joker.id].concat(neufs.map((x) => x.id)));
  const reste = s.mains.flat().concat(s.pioche, s.jetees).filter((x) => !pris.has(x.id) && x.c !== 'J'); // l'autre joker écarté du jeu
  s.table = [{ cartes: neufs, places: [9, 9, 9], joueur: qui }];
  s.aPose = [true, true];
  s.mains = [[], []];
  s.mains[qui] = [joker];
  s.mains[1 - qui] = reste.splice(0, 13);
  s.jetees = [reste.pop()];
  s.pioche = reste;
  s.tour = qui; s.etape = 'piocher'; s.prise = null; s.gagnant = -1;
  return s;
}
test('Rami, témoin : le jeu accepte qu’un joker s’ajoute au brelan, puis la dernière carte jetée finit la partie', () => {
  const s = partieJoker(0);
  assert.ok(R.piocher(s, 0, 'pioche').ok);
  const joker = s.mains[0].find((x) => x.c === 'J'), autre = s.mains[0].find((x) => x.c !== 'J');
  assert.ok(R.completer(s, 0, joker.id, 0).ok, 'le joker va sur le brelan');
  assert.ok(R.jeter(s, 0, autre.id).fini, 'la dernière carte jetée : gagné');
});
// Le vrai blocage, vu 6 fois sur 1 000 parties jouées par la machine : il reste un joker à chacun, et un troisième
// joker est sur le tas des cartes jetées. « Aide-moi » dit de le prendre (« La carte jetée vous sert »), puis de jeter
// l'autre joker ; l'ordinateur fait pareil. Le joker passe de l'un à l'autre sans fin, alors qu'il suffit de poser un
// joker sur le brelan et de jeter l'autre pour gagner.
test('Rami : 400 parties jouées avec les conseils finissent toutes', () => {
  const h = hasardDe(77);
  for (let g = 0; g < 400; g++) {
    const s = R.nouvellePartie(h);
    let tours = 0;
    while (s.gagnant < 0 && tours++ < 400) {
      if (s.tour === 1) { R.ordiJoue(s, h, 'normal'); continue; }
      const k = R.conseil(s, 0);
      let r;
      if (k.quoi === 'jetee' || k.quoi === 'pioche') r = R.piocher(s, 0, k.quoi, h);
      else if (k.quoi === 'completer') r = R.completer(s, 0, k.id, k.combinaison);
      else if (k.quoi === 'poser') r = R.poser(s, 0, R.chercherCombinaisons(s.mains[0].slice()).map((x) => x.map((y) => y.id)));
      else r = R.jeter(s, 0, k.id);
      assert.ok(r.ok, 'partie ' + g + ', conseil refusé : ' + JSON.stringify(k) + ' ' + r.raison);
    }
    assert.ok(s.gagnant >= 0, 'partie ' + g + ' sans fin');
  }
});
