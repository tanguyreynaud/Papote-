// Règles de la belote contre l'ordinateur (belote.js, menu « Loisirs », 23/12). Sans navigateur : seulement les règles.
// Lancement : node --test android/tests/belote.test.js
const test = require('node:test');
const assert = require('node:assert');
const B = require('../app/src/main/assets/belote.js');

function graine(s) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
let n = 500;
const C = (v, c) => ({ id: n++, v, c });
// Les vraies cartes du paquet (même id), pour les parties préparées.
const P = B.paquet();
const K = (v, c) => P.find((x) => x.v === v && x.c === c);

// Donne préparée : atout choisi, c'est à `tour` de jouer, pli en cours donné.
function enJeu(mains, atout, pli = [], tour, preneur = 0) {
  const s = B.nouvelleDonne(3, graine(1));
  s.mains = mains; s.atout = atout; s.etape = 'jeu'; s.preneur = preneur; s.pli = pli;
  s.tour = tour !== undefined ? tour : (pli.length ? (pli[pli.length - 1].joueur + 1) % 4 : 0);
  return s;
}
const ids = (l) => l.map((c) => c.v + c.c).sort();

test('la donne : 32 cartes, 5 chacun puis une retournée ; le preneur finit à 8 comme les autres', () => {
  assert.strictEqual(B.paquet().length, 32);
  const s = B.nouvelleDonne(3, graine(2));
  for (const m of s.mains) assert.strictEqual(m.length, 5);
  assert.strictEqual(s.reste.length, 12);
  assert.strictEqual(s.tour, 0, 'Mamie, à gauche du donneur, parle la première');
  assert.ok(B.encherir(s, 0, 'passe').ok);
  assert.ok(B.encherir(s, 1, s.retournee.c).ok);
  for (const m of s.mains) assert.strictEqual(m.length, 8);
  assert.strictEqual(s.atout, s.retournee.c);
  assert.ok(s.mains[1].some((c) => c.id === s.retournee.id), 'le preneur a la retournée');
  const tous = new Set(s.mains.flat().map((c) => c.id));
  assert.strictEqual(tous.size, 32);
  assert.strictEqual(s.tour, 0, 'Mamie entame');
});

test('enchères : 1er tour à la couleur retournée, 2e tour une autre, tout le monde passe = on redonne', () => {
  const s = B.nouvelleDonne(3, graine(3));
  const autre = ['P', 'C', 'K', 'T'].find((c) => c !== s.retournee.c);
  assert.match(B.encherir(s, 0, autre).raison, /couleur retournée/);
  assert.match(B.encherir(s, 1, 'passe').raison, /pas votre tour/);
  for (let i = 0; i < 4; i++) B.encherir(s, s.tour, 'passe');
  assert.strictEqual(s.tourEnchere, 2);
  assert.match(B.encherir(s, s.tour, s.retournee.c).raison, /autre couleur/);
  for (let i = 0; i < 4; i++) B.encherir(s, s.tour, 'passe');
  assert.strictEqual(s.etape, 'rien');
});

test('fournir : on joue la couleur demandée quand on l\'a', () => {
  const s = enJeu([[K(7, 'C'), K(1, 'P'), K(11, 'T')], [], [], []], 'T', [{ joueur: 3, carte: K(10, 'C') }]);
  assert.deepStrictEqual(ids(B.coupsPermis(s, 0)), ['7C']);
  assert.match(B.jouer(s, 0, K(1, 'P').id).raison, /couleur demandée/);
});

test('couper quand on n\'a pas la couleur, sauf si son partenaire est maître', () => {
  const main = [K(1, 'P'), K(7, 'T'), K(9, 'T')];
  const s = enJeu([main, [], [], []], 'T', [{ joueur: 3, carte: K(10, 'C') }]);
  assert.deepStrictEqual(ids(B.coupsPermis(s, 0)), ['7T', '9T'], 'adversaire maître : on coupe');
  const s2 = enJeu([main, [], [], []], 'T', [{ joueur: 1, carte: K(7, 'C') }, { joueur: 2, carte: K(1, 'C') }, { joueur: 3, carte: K(8, 'C') }]);
  assert.strictEqual(B.coupsPermis(s2, 0).length, 3, 'partenaire maître : carte libre');
});

test('surcouper si on peut ; sinon un atout plus petit quand même (24/12), jamais une autre couleur', () => {
  const pli = [{ joueur: 1, carte: K(1, 'C') }, { joueur: 2, carte: K(7, 'C') }, { joueur: 3, carte: K(10, 'T') }];
  const s = enJeu([[K(8, 'T'), K(9, 'T'), K(1, 'P')], [], [], []], 'T', pli);
  assert.deepStrictEqual(ids(B.coupsPermis(s, 0)), ['9T'], 'le 9 bat le 10 à l\'atout');
  const s2 = enJeu([[K(8, 'T'), K(1, 'P')], [], [], []], 'T', pli);
  assert.deepStrictEqual(ids(B.coupsPermis(s2, 0)), ['8T'], 'sous-coupe obligée');
  assert.match(B.jouer(s2, 0, K(1, 'P').id).raison, /jouer de l’atout/);
  assert.match(B.jouer(s, 0, K(8, 'T').id).raison, /atout plus fort/);
  const s3 = enJeu([[K(8, 'T'), K(7, 'T')], [], [], []], 'T', pli);
  assert.strictEqual(B.coupsPermis(s3, 0).length, 2, 'que de l\'atout : on sous-coupe');
});

test('monter à l\'atout quand l\'atout est demandé', () => {
  const s = enJeu([[K(7, 'T'), K(1, 'T'), K(1, 'P')], [], [], []], 'T', [{ joueur: 3, carte: K(10, 'T') }]);
  assert.deepStrictEqual(ids(B.coupsPermis(s, 0)), ['1T']);
  assert.match(B.jouer(s, 0, K(7, 'T').id).raison, /monter/);
});

test('qui gagne le pli : valet d\'atout, puis 9 ; sinon l\'as de la couleur demandée', () => {
  assert.strictEqual(B.maitreDuPli([{ joueur: 0, carte: K(1, 'T') }, { joueur: 1, carte: K(9, 'T') }, { joueur: 2, carte: K(11, 'T') }], 'T'), 2);
  assert.strictEqual(B.maitreDuPli([{ joueur: 0, carte: K(10, 'C') }, { joueur: 1, carte: K(1, 'C') }, { joueur: 2, carte: K(1, 'P') }], 'T'), 1, 'l\'as de pique ne compte pas');
  assert.strictEqual(B.maitreDuPli([{ joueur: 0, carte: K(1, 'C') }, { joueur: 1, carte: K(7, 'T') }], 'T'), 1, 'le 7 d\'atout coupe');
});

test('162 points par donne (dix de der compris), belote-rebelote annoncée', () => {
  for (let g = 1; g <= 40; g++) {
    const h = graine(g * 31);
    let s;
    do { s = B.nouvelleDonne(g % 4, h); while (s.etape === 'enchere') B.ordiJoue(s); } while (s.etape === 'rien');
    const annonces = [];
    while (s.etape === 'jeu') { const r = B.ordiJoue(s); assert.ok(r.ok, r.raison); if (r.annonce) annonces.push(r.annonce); }
    const r = s.resultat;
    if (r.capot < 0) assert.strictEqual(s.points[0] + s.points[1], 162, 'donne ' + g);
    if (s.belote >= 0) assert.deepStrictEqual(annonces, ['Belote', 'Rebelote'], 'donne ' + g);
    else assert.deepStrictEqual(annonces, []);
    for (const m of s.mains) assert.strictEqual(m.length, 0);
  }
});

test('le preneur « dedans » : 162 à la défense ; capot à 250', () => {
  // Les 7 premiers plis sont déjà ramassés ; on joue le dernier pour compter la donne.
  const t = enJeu([[K(7, 'P')], [K(8, 'P')], [K(9, 'P')], [K(10, 'P')]], 'T', [], 0, 0);
  t.plis = Array.from({ length: 7 }, () => ({ cartes: [], gagnant: 1 }));
  t.points = [0, 152 - 10 - 0];
  t.belote = -1;
  for (let j = 0; j < 4; j++) B.jouer(t, j, t.mains[j][0].id);
  const r = t.resultat;
  assert.strictEqual(r.capot, 1, 'la défense a tout ramassé');
  assert.strictEqual(r.reussi, false);
  assert.deepStrictEqual(r.marque, [0, 250]);

  const u = enJeu([[K(7, 'P')], [K(8, 'P')], [K(9, 'P')], [K(10, 'P')]], 'T', [], 0, 0);
  u.plis = Array.from({ length: 7 }, (_, i) => ({ cartes: [], gagnant: i < 4 ? 0 : 1 }));
  u.points = [40, 102]; u.belote = -1;
  for (let j = 0; j < 4; j++) B.jouer(u, j, u.mains[j][0].id); // le 10 de pique (joueur 3) gagne : +10 +10 de der
  assert.strictEqual(u.resultat.reussi, false);
  assert.deepStrictEqual(u.resultat.marque, [0, 162]);
});

test('l\'ordinateur ne joue jamais une carte interdite et ne regarde pas les autres mains', () => {
  for (let g = 1; g <= 200; g++) {
    const h = graine(g * 7 + 1);
    let s;
    do { s = B.nouvelleDonne(g % 4, h); while (s.etape === 'enchere') B.ordiJoue(s); } while (s.etape === 'rien');
    while (s.etape === 'jeu') {
      const permis = B.coupsPermis(s, s.tour).map((c) => c.id);
      const c = B.choisirCarte(s);
      assert.ok(permis.includes(c.id), 'donne ' + g);
      // Même choix si on mélange les cartes des autres entre eux (il ne les voit pas).
      const autres = [0, 1, 2, 3].filter((j) => j !== s.tour);
      const avant = autres.map((j) => s.mains[j]);
      const tas = avant.flat().reverse();
      autres.forEach((j, i) => { s.mains[j] = tas.splice(0, avant[i].length); });
      assert.strictEqual(B.choisirCarte(s).id, c.id, 'donne ' + g + ' : choix indépendant des mains cachées');
      autres.forEach((j, i) => { s.mains[j] = avant[i]; });
      B.jouer(s, s.tour, c.id);
    }
  }
});

test('niveau Classique : les adversaires respectent les règles, le partenaire joue de son mieux', () => {
  const h = graine(77);
  let adversaires = 0;
  for (let g = 0; g < 200; g++) {
    let s;
    do { s = B.nouvelleDonne(g % 4, h); while (s.etape === 'enchere') B.ordiJoue(s, true, h); } while (s.etape === 'rien');
    while (s.etape === 'jeu') {
      const qui = s.tour, mieux = B.choisirCarte(s).id;
      const r = B.ordiJoue(s, true, h);
      assert.ok(r.ok, r.raison);
      if (qui === 2) assert.strictEqual(r.carte.id, mieux);
      if (qui % 2 && r.carte.id !== mieux) adversaires++;
    }
  }
  assert.ok(adversaires > 200, 'ils jouent moins bien : ' + adversaires);
});

test('l\'ordinateur prend avec un bon jeu, passe avec un mauvais', () => {
  const s = B.nouvelleDonne(3, graine(4));
  s.retournee = K(7, 'C');
  s.mains[0] = [K(11, 'C'), K(9, 'C'), K(1, 'C'), K(1, 'P'), K(8, 'K')];
  B.ordiEnchere(s);
  assert.strictEqual(s.atout, 'C');
  const t = B.nouvelleDonne(3, graine(4));
  t.retournee = K(7, 'C');
  t.mains[0] = [K(8, 'P'), K(7, 'K'), K(8, 'T'), K(12, 'P'), K(13, 'K')];
  B.ordiEnchere(t);
  assert.strictEqual(t.atout, null);
});

test('la main se range atout d\'abord, puis par couleur et par force', () => {
  const m = B.trierMain([K(7, 'P'), K(11, 'C'), K(1, 'P'), K(9, 'C')], 'C');
  assert.deepStrictEqual(m.map((c) => c.v + c.c), ['11C', '9C', '1P', '7P']);
});
