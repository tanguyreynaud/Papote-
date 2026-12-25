/*
 * Dominos contre l'ordinateur (25/12) : les règles et l'ordinateur, sans écran (il est dans jeux.js).
 * Le jeu classique à deux : 28 dominos, 7 chacun, le plus fort double commence. Qui ne peut pas jouer pioche jusqu'à
 * pouvoir ; pioche vide, il passe. Le premier sans domino gagne ; si plus personne ne peut jouer, c'est celui à qui il
 * reste le moins de points. L'ordinateur ne regarde jamais la main de Mamie ni la pioche. ES5, rien n'est téléchargé.
 *
 * Domino : { id, a, b } (a <= b). Dans la chaîne : { id, g, d }, g le nombre à gauche, d à droite. Coup : { id, bout } ('g' ou 'd').
 */
(function (racine) {
  'use strict';

  function jeuComplet() {
    var l = [];
    for (var a = 0; a <= 6; a++) for (var b = a; b <= 6; b++) l.push({ id: l.length, a: a, b: b });
    return l;
  }
  function melanger(l, hasard) {
    for (var i = l.length - 1; i > 0; i--) { var j = Math.floor(hasard() * (i + 1)), t = l[i]; l[i] = l[j]; l[j] = t; }
    return l;
  }
  function points(main) { var n = 0; for (var i = 0; i < main.length; i++) n += main[i].a + main[i].b; return n; }

  // tour et gagnant : 0 = Mamie, 1 = l'ordinateur ; gagnant -1 en cours, 2 = égalité. premier : id du domino qui ouvre.
  function nouvellePartie(hasard) {
    hasard = hasard || Math.random;
    var l = melanger(jeuComplet(), hasard);
    var s = { mains: [l.slice(0, 7), l.slice(7, 14)], pioche: l.slice(14), chaine: [], tour: 0, gagnant: -1, bloque: false, passes: 0, manque: [[], []], premier: 0 };
    var fort = -1;
    for (var j = 0; j < 2; j++) for (var i = 0; i < 7; i++) {
      var d = s.mains[j][i], f = d.a === d.b ? 100 + d.a : d.b * 7 + d.a; // un double d'abord, sinon le plus gros
      if (f > fort) { fort = f; s.tour = j; s.premier = d.id; }
    }
    return s;
  }

  function bouts(s) { return s.chaine.length ? { g: s.chaine[0].g, d: s.chaine[s.chaine.length - 1].d } : null; }
  function coups(s, joueur) {
    if (s.gagnant >= 0) return [];
    var main = s.mains[joueur], b = bouts(s), l = [];
    if (!b) return main.some(function (d) { return d.id === s.premier; }) ? [{ id: s.premier, bout: 'd' }] : [];
    for (var i = 0; i < main.length; i++) {
      var d = main[i];
      if (d.a === b.g || d.b === b.g) l.push({ id: d.id, bout: 'g' });
      if (b.d !== b.g && (d.a === b.d || d.b === b.d)) l.push({ id: d.id, bout: 'd' });
      // Le même nombre aux deux bouts : le domino va des deux côtés, à Mamie de choisir.
      else if (b.d === b.g && (d.a === b.d || d.b === b.d)) l.push({ id: d.id, bout: 'd' });
    }
    return l;
  }

  function poser(s, joueur, id, bout) {
    if (s.tour !== joueur || !coups(s, joueur).some(function (c) { return c.id === id && c.bout === bout; })) return false;
    var main = s.mains[joueur], i = 0;
    while (main[i].id !== id) i++;
    var d = main.splice(i, 1)[0], b = bouts(s);
    if (!b) s.chaine.push({ id: id, g: d.a, d: d.b });
    else if (bout === 'g') s.chaine.unshift(d.b === b.g ? { id: id, g: d.a, d: d.b } : { id: id, g: d.b, d: d.a });
    else s.chaine.push(d.a === b.d ? { id: id, g: d.a, d: d.b } : { id: id, g: d.b, d: d.a });
    s.passes = 0;
    if (!main.length) s.gagnant = joueur;
    s.tour = 1 - joueur;
    return true;
  }
  // Rien à jouer : pioche jusqu'à pouvoir jouer. Rend les dominos piochés ; pioche vide et toujours rien : le tour passe.
  function piocher(s, joueur) {
    if (s.gagnant >= 0 || s.tour !== joueur || coups(s, joueur).length) return null;
    var pris = [], b = bouts(s);
    while (s.pioche.length && !coups(s, joueur).length) { var d = s.pioche.pop(); s.mains[joueur].push(d); pris.push(d.id); }
    // Tout le monde l'a vu : il n'a aucun de ces deux nombres (à part le dernier domino pioché, qu'il va poser).
    if (pris.length) s.manque[joueur] = [b.g, b.d];
    else s.manque[joueur] = s.manque[joueur].concat([b.g, b.d]);
    if (!coups(s, joueur).length) {
      s.tour = 1 - joueur;
      if (++s.passes >= 2) {
        s.bloque = true;
        var p = [points(s.mains[0]), points(s.mains[1])];
        s.gagnant = p[0] === p[1] ? 2 : p[0] < p[1] ? 0 : 1;
      }
    }
    return pris;
  }

  // ---------- L'ordinateur ----------

  // Note d'un coup au jugé : se défaire des gros et des doubles, garder de quoi rejouer aux deux bouts, gêner l'autre.
  function note(s, joueur, c) {
    var main = s.mains[joueur], d = null, n = [0, 0, 0, 0, 0, 0, 0], i;
    for (i = 0; i < main.length; i++) {
      if (main[i].id === c.id) d = main[i];
      else { n[main[i].a]++; if (main[i].a !== main[i].b) n[main[i].b]++; }
    }
    var b = bouts(s);
    if (!b) return 0;
    var neuf = d.a === b[c.bout] ? d.b : d.a, reste = c.bout === 'g' ? b.d : b.g, autre = s.manque[1 - joueur];
    var v = (d.a + d.b) * 0.5 + (d.a === d.b ? 4 : 0) + n[neuf] * 2 + (neuf === reste ? 0 : n[reste]);
    if (autre.indexOf(neuf) >= 0) v += 5;
    if (autre.indexOf(neuf) >= 0 && autre.indexOf(reste) >= 0) v += 6;
    if (!n[neuf] && !n[reste]) v -= 5;
    return v;
  }
  function meilleur(s, joueur, l, hasard) {
    var m = null, v = -1e9;
    for (var i = 0; i < l.length; i++) { var x = note(s, joueur, l[i]) + hasard() * 0.5; if (x > v) { v = x; m = l[i]; } }
    return m;
  }

  // Expert : imagine des mains possibles pour l'autre (d'après ce qui est posé et ce qu'il n'avait pas), et finit la partie.
  function imaginer(s, joueur, hasard) {
    var autre = 1 - joueur, n = s.mains[autre].length, caches = melanger(s.mains[autre].concat(s.pioche), hasard), non = s.manque[autre];
    var main = [], pioche = [], reste = [];
    for (var i = 0; i < caches.length; i++) {
      var d = caches[i], exclu = non.indexOf(d.a) >= 0 || non.indexOf(d.b) >= 0;
      if (!exclu && main.length < n) main.push(d); else if (exclu) reste.push(d); else pioche.push(d);
    }
    while (main.length < n) main.push(reste.pop());
    var x = { mains: [], pioche: melanger(pioche.concat(reste), hasard), chaine: s.chaine.slice(), tour: joueur, gagnant: -1, bloque: false, passes: s.passes, manque: [s.manque[0].slice(), s.manque[1].slice()], premier: s.premier };
    x.mains[joueur] = s.mains[joueur].slice(); x.mains[autre] = main;
    return x;
  }
  function essais(s, joueur, l, combien, hasard) {
    var total = l.map(function () { return 0; });
    for (var e = 0; e < combien; e++) {
      var monde = imaginer(s, joueur, hasard);
      for (var i = 0; i < l.length; i++) {
        var x = { mains: [monde.mains[0].slice(), monde.mains[1].slice()], pioche: monde.pioche.slice(), chaine: monde.chaine.slice(), tour: joueur, gagnant: -1, passes: monde.passes, manque: [monde.manque[0], monde.manque[1]], premier: monde.premier };
        poser(x, joueur, l[i].id, l[i].bout);
        for (var k = 0; k < 80 && x.gagnant < 0; k++) {
          var j = x.tour, c = coups(x, j);
          if (!c.length) piocher(x, j); else { c = meilleur(x, j, c, hasard); poser(x, j, c.id, c.bout); }
        }
        total[i] += x.gagnant === joueur ? 100 + points(x.mains[1 - joueur]) * 0.1 : x.gagnant === 2 ? 50 : -points(x.mains[joueur]) * 0.1;
      }
    }
    var m = 0;
    for (var t = 1; t < l.length; t++) if (total[t] > total[m]) m = t;
    return l[m];
  }

  function choisir(s, joueur, force, hasard) {
    hasard = hasard || Math.random;
    var l = coups(s, joueur);
    if (l.length < 2) return l[0] || null;
    if (force === 'classique') return l[Math.floor(hasard() * l.length)];
    if (force === 'releve') return meilleur(s, joueur, l, hasard);
    return essais(s, joueur, l, 40, hasard);
  }
  // Un coup de l'ordinateur : { pris: dominos piochés, coup: le domino posé ou null s'il passe }.
  function ordiJoue(s, force, hasard) {
    if (s.gagnant >= 0 || s.tour !== 1) return null;
    var pris = coups(s, 1).length ? [] : piocher(s, 1), c = s.tour === 1 && s.gagnant < 0 ? choisir(s, 1, force, hasard) : null;
    if (c) poser(s, 1, c.id, c.bout);
    return { pris: pris, coup: c };
  }

  // ---------- La chaîne sur la table ----------

  /*
   * Place de chaque domino, en moitiés de domino (l'unité est le petit côté). La chaîne part de `depart` (le premier posé,
   * au milieu), va à droite et tourne vers le bas au bord ; l'autre bout va à gauche et tourne vers le haut.
   * Rend { l: [{ x, y, debout, inverse }], g, d (où se poserait le suivant), minY, maxY } ; x, y : le milieu.
   * debout : le petit côté en travers ; inverse : le nombre g est à droite (ou en bas).
   */
  function disposer(chaine, depart, large) {
    var J = 0.12, l = [], i0 = 0, minY = -1, maxY = 1;
    for (var i = 0; i < chaine.length; i++) if (chaine[i].id === depart) i0 = i;
    var c = chaine[i0], dbl = c.g === c.d;
    l[i0] = { x: 0, y: 0, debout: dbl, inverse: false };
    // sens : +1 le bras de droite, -1 celui de gauche (même dessin, tourné d'un demi-tour).
    function bras(sens) {
      var x = (dbl ? 0.5 : 1) + J, y = 0, va = 1, i = i0; // x : le bord libre, dans le sens de la marche
      function suivant(double) {
        var demi = double ? 0.5 : 1, p;
        if (x * va + demi * 2 <= large / 2) {
          p = { x: x + va * demi, y: y, debout: double, inverse: va < 0 };
          x += va * (demi * 2 + J);
        } else {
          // Le bord : ce domino descend, sous la moitié du dernier, et la rangée d'après repart dans l'autre sens.
          var xc = x - va * (J + 0.5);
          var haut = dernierDouble ? 1 : 0.5;
          p = { x: xc, y: y + haut + J + 1, debout: true, inverse: false };
          y = p.y + 0.5; va = -va; x = xc + va * (0.5 + J);
        }
        dernierDouble = double && p.y === y;
        return p;
      }
      var dernierDouble = dbl;
      function rendre(p) {
        return sens > 0 ? p : { x: -p.x, y: -p.y, debout: p.debout, inverse: p.inverse };
      }
      for (i = i0 + sens; i >= 0 && i < chaine.length; i += sens) l[i] = rendre(suivant(chaine[i].g === chaine[i].d));
      return rendre(suivant(false));
    }
    var d = bras(1), g = bras(-1);
    l.concat([d, g]).forEach(function (p) { var h = p.debout ? 1 : 0.5; minY = Math.min(minY, p.y - h); maxY = Math.max(maxY, p.y + h); });
    return { l: l, g: g, d: d, minY: minY, maxY: maxY };
  }

  var api = {
    jeuComplet: jeuComplet, nouvellePartie: nouvellePartie, bouts: bouts, coups: coups, poser: poser, piocher: piocher, points: points,
    choisir: choisir, ordiJoue: ordiJoue, disposer: disposer
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.PapoteDominos = api;
})(typeof window !== 'undefined' ? window : this);
