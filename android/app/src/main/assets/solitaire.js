/*
 * Solitaire (la réussite à sept colonnes), règles seulement : l'écran est dans jeux.js (24/12).
 * Une carte à la fois dans la pioche, qu'on reprend autant de fois qu'on veut.
 * Toutes les donnes se gagnent : DONNES a été trié par outils/donnes-solitaire.js, aucune partie n'est perdue
 * d'avance. L'état se rejoue depuis la donne et la liste des coups : « Annuler » en retire un, sans limite.
 *
 * État : { donne, coups, talon, vu, col: [{ dos: [], face: [] } x 7], base: { P, C, K, T } }
 *   talon : la pioche dans l'ordre où elle sort ; vu : combien en sont sorties (la carte visible est talon[vu - 1]) ;
 *   base : la plus haute carte rangée de chaque couleur, 0 au départ.
 * Coup : ['p'] piocher (ou reprendre la pioche), ['t', but] la carte visible, ['c', colonne, rang, but] une carte
 *   d'une colonne et celles posées dessus. but : 'b' (rangée en haut) ou le numéro d'une colonne.
 * ES5, sans navigateur : essayé par android/tests/solitaire.test.js.
 */
(function (racine) {
  'use strict';

  var COULEURS = ['P', 'C', 'K', 'T'];

  // Donnes gagnables, les plus faciles sur 3 000 (outils/donnes-solitaire.js les retrouve).
  var DONNES = [
    9, 20, 29, 36, 39, 59, 62, 65, 72, 75, 76, 78, 107, 121, 123, 130, 133, 139, 143, 149, 159, 178, 189, 190, 195,
    197, 201, 213, 223, 224, 236, 239, 246, 247, 248, 251, 259, 267, 270, 278, 286, 287, 294, 300, 305, 306, 319,
    331, 336, 344, 346, 347, 350, 358, 360, 361, 363, 365, 371, 372, 376, 379, 404, 416, 423, 427, 428, 434, 440,
    451, 452, 460, 461, 469, 471, 483, 491, 493, 496, 500, 501, 503, 520, 524, 534, 546, 548, 554, 562, 566, 567,
    578, 594, 598, 608, 626, 640, 650, 656, 668, 679, 681, 689, 702, 705, 707, 717, 720, 726, 731, 737, 747, 754,
    766, 768, 776, 780, 791, 795, 799, 831, 832, 834, 843, 847, 855, 861, 872, 875, 879, 888, 894, 904, 905, 908,
    926, 927, 947, 949, 954, 956, 963, 971, 977, 987, 1005, 1020, 1024, 1036, 1037, 1040, 1044, 1084, 1089, 1102,
    1110, 1117, 1139, 1140, 1141, 1148, 1156, 1161, 1174, 1184, 1205, 1259, 1283, 1290, 1293, 1294, 1296, 1303,
    1317, 1324, 1330, 1335, 1338, 1351, 1361, 1365, 1366, 1368, 1380, 1382, 1384, 1386, 1387, 1395, 1398, 1413,
    1416, 1422, 1428, 1447, 1459, 1471, 1476, 1479, 1480, 1484, 1485, 1492, 1493, 1507, 1528, 1545, 1549, 1554,
    1580, 1583, 1585, 1609, 1611, 1631, 1635, 1644, 1647, 1649, 1654, 1655, 1658, 1668, 1678, 1685, 1695, 1699,
    1703, 1710, 1715, 1719, 1721, 1725, 1729, 1742, 1765, 1766, 1775, 1799, 1802, 1810, 1811, 1813, 1825, 1826,
    1849, 1851, 1860, 1869, 1883, 1886, 1902, 1906, 1907, 1926, 1930, 1940, 1947, 1949, 1954, 1957, 1958, 1961,
    1978, 1980, 1983, 1986, 1991, 2005, 2008, 2010, 2014, 2015, 2019, 2022, 2025, 2033, 2034, 2041, 2049, 2064,
    2065, 2068, 2088, 2089, 2090, 2095, 2103, 2115, 2125, 2131, 2136, 2137, 2148, 2160, 2162, 2169, 2170, 2171,
    2191, 2209, 2212, 2214, 2225, 2238, 2241, 2242, 2266, 2267, 2272, 2273, 2276, 2291, 2293, 2302, 2322, 2323,
    2326, 2328, 2344, 2347, 2358, 2362, 2363, 2373, 2376, 2379, 2389, 2391, 2404, 2412, 2423, 2430, 2462, 2464,
    2471, 2474, 2484, 2486, 2497, 2501, 2503, 2516, 2518, 2521, 2525, 2529, 2533, 2549, 2564, 2565, 2567, 2570,
    2580, 2597, 2605, 2608, 2612, 2616, 2624, 2627, 2655, 2657, 2659, 2662, 2664, 2673, 2674, 2699, 2704, 2707,
    2713, 2724, 2742, 2753, 2798, 2803, 2806, 2815, 2818, 2831, 2847, 2850, 2862, 2863, 2872, 2880, 2884, 2888,
    2891, 2892, 2907, 2909, 2911, 2916, 2936, 2941, 2955, 2962, 2984
  ];

  function rouge(c) { return c.c === 'C' || c.c === 'K'; }

  function paquet() {
    var out = [];
    for (var k = 0; k < 4; k++) for (var v = 1; v <= 13; v++) out.push({ id: k * 13 + v, v: v, c: COULEURS[k] });
    return out;
  }

  // Même numéro de donne, même mélange, sur toutes les tablettes.
  function melange(donne) {
    var s = donne % 2147483646 + 1, a = paquet();
    for (var k = 0; k < 10; k++) s = (s * 16807) % 2147483647; // deux numéros voisins ne se ressemblent plus
    for (var i = a.length - 1; i > 0; i--) {
      s = (s * 16807) % 2147483647;
      var j = s % (i + 1), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function nouvelle(donne) {
    var a = melange(donne), col = [], n = 0;
    for (var i = 0; i < 7; i++) {
      col.push({ dos: a.slice(n, n + i), face: [a[n + i]] });
      n += i + 1;
    }
    return { donne: donne, coups: [], talon: a.slice(n), vu: 0, col: col, base: { P: 0, C: 0, K: 0, T: 0 } };
  }
  function auHasard(hasard, sauf) {
    var d, n = 0;
    do { d = DONNES[Math.floor((hasard || Math.random)() * DONNES.length)]; } while (d === sauf && n++ < 20);
    return nouvelle(d);
  }

  // ---------- Coups ----------

  function vaEnHaut(s, c) { return s.base[c.c] === c.v - 1; }
  function vaSur(s, c, n) {
    var f = s.col[n].face, d = f[f.length - 1];
    return d ? d.v === c.v + 1 && rouge(d) !== rouge(c) : c.v === 13;
  }
  // Les cartes que le coup déplace, sans rien changer.
  function cartesDe(s, coup) {
    if (coup[0] === 't') return s.vu ? [s.talon[s.vu - 1]] : [];
    return coup[0] === 'c' ? s.col[coup[1]].face.slice(coup[2]) : [];
  }
  function permis(s, coup) {
    if (coup[0] === 'p') return s.talon.length > 0;
    var l = cartesDe(s, coup), but = coup[coup.length - 1];
    if (!l.length) return false;
    if (but === 'b') return l.length === 1 && vaEnHaut(s, l[0]);
    return !(coup[0] === 'c' && coup[1] === but) && vaSur(s, l[0], but);
  }
  function appliquer(s, coup) {
    if (coup[0] === 'p') { s.vu = s.vu < s.talon.length ? s.vu + 1 : 0; return; }
    var but = coup[coup.length - 1], l;
    if (coup[0] === 't') { l = s.talon.splice(s.vu - 1, 1); s.vu--; }
    else {
      var c = s.col[coup[1]];
      l = c.face.splice(coup[2]);
      if (!c.face.length && c.dos.length) c.face.push(c.dos.pop());
    }
    if (but === 'b') s.base[l[0].c]++;
    else s.col[but].face = s.col[but].face.concat(l);
  }
  function jouer(s, coup) {
    if (!permis(s, coup)) return false;
    appliquer(s, coup);
    s.coups.push(coup);
    return true;
  }
  // La même partie, n coups plus tôt.
  function revenir(s, n) {
    var out = nouvelle(s.donne), fin = Math.max(0, s.coups.length - n);
    for (var i = 0; i < fin; i++) jouer(out, s.coups[i]);
    return out;
  }

  /*
   * Une carte touchée : où va-t-elle ? En haut si elle peut, sinon sur la colonne qui convient, un roi dans une colonne
   * vide. Un roi déjà au fond de sa colonne ne change pas de place pour rien. null = nulle part.
   */
  function meilleurBut(s, coupSansBut) {
    var l = cartesDe(s, coupSansBut.concat(['b']));
    if (!l.length) return null;
    if (l.length === 1 && vaEnHaut(s, l[0])) return 'b';
    var vide = null;
    for (var n = 0; n < 7; n++) {
      if (!permis(s, coupSansBut.concat([n]))) continue;
      if (s.col[n].face.length) return n;
      if (vide === null) vide = n;
    }
    if (vide !== null && coupSansBut[0] === 'c' && coupSansBut[2] === 0 && !s.col[coupSansBut[1]].dos.length) return null;
    return vide;
  }

  function gagnee(s) { return s.base.P + s.base.C + s.base.K + s.base.T === 52; }

  // Plus aucune carte cachée : la fin se range toute seule, carte par carte.
  function finToute(s) {
    if (gagnee(s)) return false;
    for (var i = 0; i < 7; i++) if (s.col[i].dos.length) return false;
    return true;
  }
  function rangerUne(s) {
    var c, i, k;
    // La plus petite carte qui manque en haut est toujours libre à ce moment-là : au bout d'une colonne ou dans la pioche.
    for (i = 0; i < 7; i++) {
      c = s.col[i].face;
      if (c.length && vaEnHaut(s, c[c.length - 1])) { jouer(s, ['c', i, c.length - 1, 'b']); return true; }
    }
    for (k = 0; k < s.talon.length; k++) {
      if (!vaEnHaut(s, s.talon[k])) continue;
      while (s.vu !== k + 1) jouer(s, ['p']);
      jouer(s, ['t', 'b']);
      return true;
    }
    return false;
  }

  // ---------- Chercher un chemin jusqu'à la fin ----------

  function copie(s) {
    var col = [];
    for (var i = 0; i < 7; i++) col.push({ dos: s.col[i].dos.slice(), face: s.col[i].face.slice() });
    return { talon: s.talon.slice(), vu: s.vu, col: col, base: { P: s.base.P, C: s.base.C, K: s.base.K, T: s.base.T } };
  }
  function cle(s) {
    var out = s.base.P + ',' + s.base.C + ',' + s.base.K + ',' + s.base.T + '|' + s.talon.length, cols = [];
    for (var i = 0; i < 7; i++) {
      var c = s.col[i], t = c.dos.length + ':';
      for (var k = 0; k < c.face.length; k++) t += c.face[k].id + '.';
      cols.push(t);
    }
    // Deux colonnes échangées, c'est la même position.
    return out + '|' + cols.sort().join('/');
  }
  /*
   * Les coups utiles, du plus sûr au moins sûr. La pioche se reprend sans limite : chacune de ses cartes est jouable, quel
   * que soit l'endroit où l'on en est ; ['k', rang, but] = amener cette carte, puis la jouer. Un coup de colonne à
   * colonne découvre toujours une carte (ou en libère une pour le haut) : les conseils ne tournent jamais en rond.
   */
  function utiles(s) {
    var out = [], i, k, n, f;
    for (i = 0; i < 7; i++) {
      f = s.col[i].face;
      if (f.length && vaEnHaut(s, f[f.length - 1])) out.push(['c', i, f.length - 1, 'b']);
    }
    var cachees = [];
    for (i = 0; i < 7; i++) if (s.col[i].face.length) cachees.push(i);
    cachees.sort(function (a, b) { return s.col[b].dos.length - s.col[a].dos.length; });
    for (k = 0; k < cachees.length; k++) {
      i = cachees[k];
      for (n = 0; n < 7; n++) {
        if (n === i || !vaSur(s, s.col[i].face[0], n)) continue;
        if (!s.col[n].face.length && !s.col[i].dos.length) continue; // un roi d'une colonne vide à l'autre
        out.push(['c', i, 0, n]);
      }
    }
    for (k = 0; k < s.talon.length; k++) if (vaEnHaut(s, s.talon[k])) out.push(['k', k, 'b']);
    for (k = 0; k < s.talon.length; k++) for (n = 0; n < 7; n++) {
      if (!vaSur(s, s.talon[k], n)) continue;
      out.push(['k', k, n]);
      if (!s.col[n].face.length) break; // toutes les colonnes vides se valent
    }
    for (i = 0; i < 7; i++) {
      f = s.col[i].face;
      for (k = 1; k < f.length; k++) {
        if (!vaEnHaut(s, f[k - 1])) continue;
        for (n = 0; n < 7; n++) if (n !== i && s.col[n].face.length && vaSur(s, f[k], n)) out.push(['c', i, k, n]);
      }
    }
    return out;
  }
  function avancer(s, coup) {
    if (coup[0] !== 'k') { appliquer(s, coup); return; }
    s.vu = coup[1] + 1;
    appliquer(s, ['t', coup[2]]);
  }
  /*
   * Premier coup d'un chemin gagnant, null si aucun n'a été trouvé en « limite » positions. compte.n : positions vues.
   */
  function chemin(depart, limite, compte) {
    var vus = {}, n = 0;
    // Pile écrite à la main : jamais de récursion profonde dans la page.
    var pile = [{ s: copie(depart), coups: null, i: 0 }];
    while (pile.length) {
      var h = pile[pile.length - 1];
      if (!h.coups) {
        if (gagnee(h.s) || finToute(h.s)) { if (compte) compte.n = n; return pile.length > 1 ? pile[0].coups[pile[0].i - 1] : null; }
        h.coups = utiles(h.s);
      }
      if (h.i >= h.coups.length) { pile.pop(); continue; }
      var t = copie(h.s);
      avancer(t, h.coups[h.i++]);
      var c = cle(t);
      if (vus[c]) continue;
      vus[c] = true;
      if (++n > limite) break;
      pile.push({ s: t, coups: null, i: 0 });
    }
    if (compte) compte.n = n;
    return null;
  }

  /*
   * « Aide-moi » : le coup à montrer.
   *   { quoi: 'jouer', coup }  une carte à toucher (celle d'une colonne ou la carte sortie)
   *   { quoi: 'piocher' }      la bonne carte est plus loin dans la pioche
   *   { quoi: 'reculer', n }   d'ici on ne peut plus finir : il faut reprendre n coups plus tôt
   */
  function conseil(s, limite) {
    if (gagnee(s)) return null;
    limite = limite || 1500;
    var c = chemin(s, limite);
    if (!c) {
      for (var n = 1; n < s.coups.length * 2; n *= 2) {
        var k = Math.min(n, s.coups.length);
        if (chemin(revenir(s, k), 600)) return { quoi: 'reculer', n: k };
        if (k === s.coups.length) break;
      }
      return s.coups.length ? { quoi: 'reculer', n: s.coups.length } : { quoi: 'piocher' };
    }
    if (c[0] !== 'k') return { quoi: 'jouer', coup: c };
    return s.vu === c[1] + 1 ? { quoi: 'jouer', coup: ['t', c[2]] } : { quoi: 'piocher' };
  }

  var api = {
    DONNES: DONNES, nouvelle: nouvelle, auHasard: auHasard, permis: permis, jouer: jouer, revenir: revenir, cartesDe: cartesDe,
    meilleurBut: meilleurBut, gagnee: gagnee, finToute: finToute, rangerUne: rangerUne, chemin: chemin, conseil: conseil,
    utiles: utiles, avancer: avancer, copie: copie
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.PapoteSolitaire = api;
})(this);
