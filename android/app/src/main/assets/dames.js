/*
 * Jeu de dames contre l'ordinateur (25/12) : les règles et l'ordinateur, sans écran (il est dans jeux.js).
 * Les dames françaises : 100 cases, 20 pions chacun, les blancs commencent. Prise obligatoire, en avant comme en arrière,
 * toujours du côté qui prend le plus ; la dame va aussi loin qu'elle veut. Un pion devient dame s'il finit sur la
 * dernière rangée. ES5, rien n'est téléchargé.
 *
 * Cases : 0 à 49, seulement les cases foncées, de haut en bas. Pièces : 1 pion, 2 dame ; positif = Mamie (les blancs, en
 * bas), négatif = l'ordinateur (les noirs, en haut), 0 = vide.
 * Coup : { de, chemin: [cases touchées, la dernière est l'arrivée], pris: [cases des pièces prises] }.
 */
(function (racine) {
  'use strict';

  function rang(i) { return Math.floor(i / 5); }
  function col(i) { return (i % 5) * 2 + (rang(i) % 2 ? 0 : 1); }
  function caseDe(r, c) { return r < 0 || r > 9 || c < 0 || c > 9 || (r + c) % 2 === 0 ? -1 : r * 5 + Math.floor(c / 2); }

  // RAYONS[case][direction] : les cases d'une diagonale, de la plus proche à la plus loin. 0 et 1 montent, 2 et 3 descendent.
  var RAYONS = [];
  (function () {
    var D = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
    for (var i = 0; i < 50; i++) {
      RAYONS.push(D.map(function (d) {
        var l = [], r = rang(i) + d[0], c = col(i) + d[1];
        while (caseDe(r, c) >= 0) { l.push(caseDe(r, c)); r += d[0]; c += d[1]; }
        return l;
      }));
    }
  })();

  // ---------- Règles ----------

  // Toutes les prises d'une pièce. Une pièce prise reste sur le damier jusqu'à la fin du coup : on ne la saute pas deux fois.
  function prises(t, de, sortie) {
    var piece = t[de], camp = piece > 0 ? 1 : -1, dame = piece === 2 * camp, chemin = [], pris = [];
    t[de] = 0;
    (function suite(ici) {
      var plus = false;
      for (var d = 0; d < 4; d++) {
        var l = RAYONS[ici][d], k = 0;
        if (dame) while (k < l.length && !t[l[k]]) k++;
        if (k + 1 >= l.length || t[l[k]] * camp >= 0 || pris.indexOf(l[k]) >= 0) continue;
        var proie = l[k];
        for (var a = k + 1; a < l.length && !t[l[a]]; a++) {
          plus = true;
          chemin.push(l[a]); pris.push(proie);
          suite(l[a]);
          chemin.pop(); pris.pop();
          if (!dame) break;
        }
      }
      if (!plus && pris.length) sortie.push({ de: de, chemin: chemin.slice(), pris: pris.slice() });
    })(de);
    t[de] = piece;
  }

  function lesPrises(t, camp) {
    var l = [], max = 0, i;
    for (i = 0; i < 50; i++) if (t[i] * camp > 0) prises(t, i, l);
    for (i = 0; i < l.length; i++) if (l[i].pris.length > max) max = l[i].pris.length;
    return l.filter(function (c) { return c.pris.length === max; });
  }

  function coupsDe(t, camp) {
    var l = lesPrises(t, camp);
    if (l.length) return l;
    for (var i = 0; i < 50; i++) {
      if (t[i] * camp <= 0) continue;
      var dame = t[i] === 2 * camp;
      for (var d = dame || camp > 0 ? 0 : 2; d < (dame || camp < 0 ? 4 : 2); d++) {
        var r = RAYONS[i][d];
        for (var k = 0; k < r.length && !t[r[k]]; k++) {
          l.push({ de: i, chemin: [r[k]], pris: [] });
          if (!dame) break;
        }
      }
    }
    return l;
  }

  function arrivee(c) { return c.chemin[c.chemin.length - 1]; }
  function appliquer(t, c) {
    var n = t.slice(), p = n[c.de], a = arrivee(c);
    n[c.de] = 0;
    for (var i = 0; i < c.pris.length; i++) n[c.pris[i]] = 0;
    if (p === 1 && a < 5) p = 2; else if (p === -1 && a > 44) p = -2;
    n[a] = p;
    return n;
  }

  // ---------- Partie ----------

  // tour : 0 = Mamie, 1 = l'ordinateur. gagnant : -1 en cours, 0, 1, ou 2 = partie nulle.
  function nouvellePartie() {
    var t = [], ids = [];
    for (var i = 0; i < 50; i++) { t.push(i < 20 ? -1 : i > 29 ? 1 : 0); ids.push(i < 20 || i > 29 ? i + 1 : 0); }
    return { t: t, ids: ids, tour: 0, gagnant: -1, calmes: 0, finale: 0, vues: {}, dernier: null, avant: null };
  }
  function camp(s) { return s.tour === 0 ? 1 : -1; }
  function coups(s) { return s.gagnant >= 0 ? [] : coupsDe(s.t, camp(s)); }

  // Peu de pièces et une dame seule d'un côté : on n'attend pas des heures.
  function finDePartie(t) {
    var n = [0, 0], dames = [0, 0];
    for (var i = 0; i < 50; i++) if (t[i]) { var j = t[i] > 0 ? 0 : 1; n[j]++; if (Math.abs(t[i]) === 2) dames[j]++; }
    return (n[0] === 1 && dames[0] === 1 && n[1] <= 3 && dames[1] > 0) || (n[1] === 1 && dames[1] === 1 && n[0] <= 3 && dames[0] > 0);
  }

  function jouer(s, c) {
    var bon = coups(s).filter(function (x) { return x.de === c.de && x.chemin.join() === c.chemin.join() && x.pris.join() === c.pris.join(); })[0];
    if (!bon) return false;
    // Avant chaque coup de Mamie : de quoi le reprendre si le doigt a glissé.
    if (s.tour === 0) s.avant = { t: s.t.slice(), ids: s.ids.slice(), calmes: s.calmes, finale: s.finale, vues: copie(s.vues), dernier: s.dernier };
    var pion = Math.abs(s.t[bon.de]) === 1, a = arrivee(bon), id = s.ids[bon.de];
    s.t = appliquer(s.t, bon);
    s.ids[bon.de] = 0;
    for (var i = 0; i < bon.pris.length; i++) s.ids[bon.pris[i]] = 0;
    s.ids[a] = id;
    s.dernier = { de: bon.de, chemin: bon.chemin, pris: bon.pris, joueur: s.tour, dame: pion && Math.abs(s.t[a]) === 2 };
    if (pion || bon.pris.length) { s.calmes = 0; s.vues = {}; } else s.calmes++;
    s.finale = finDePartie(s.t) ? s.finale + 1 : 0;
    var joueur = s.tour;
    s.tour = 1 - joueur;
    var cle = s.tour + s.t.join('');
    s.vues[cle] = (s.vues[cle] || 0) + 1;
    if (!coupsDe(s.t, camp(s)).length) s.gagnant = joueur;
    // Nulle : 25 coups de dames chacun sans rien prendre, trois fois la même position, ou la fin qui tourne en rond.
    else if (s.calmes >= 50 || s.vues[cle] >= 3 || s.finale >= 32) s.gagnant = 2;
    return true;
  }
  function copie(o) { var n = {}; for (var k in o) n[k] = o[k]; return n; }
  // Mamie reprend son dernier coup (et la réponse de l'ordinateur).
  function reprendreCoup(s) {
    var a = s.avant;
    if (!a) return false;
    s.t = a.t; s.ids = a.ids; s.calmes = a.calmes; s.finale = a.finale; s.vues = a.vues; s.dernier = a.dernier;
    s.tour = 0; s.gagnant = -1; s.avant = null;
    return true;
  }

  // ---------- L'ordinateur ----------

  // profondeur : coups d'avance ; flou : jusqu'à combien il se trompe en jugeant une position (100 = un pion) ;
  // distrait : part des coups joués sans réfléchir ; noeuds : positions regardées au plus, pour que la tablette réponde vite.
  var FORCES = {
    classique: { profondeur: 1, flou: 70, distrait: 0.33, noeuds: 3000 },
    releve: { profondeur: 2, flou: 40, distrait: 0.05, noeuds: 12000 },
    expert: { profondeur: 9, flou: 0, noeuds: 45000 },
    conseil: { profondeur: 5, flou: 0, noeuds: 15000 }
  };

  // Valeur pour les blancs : pièces, avance vers la dame, centre, et la dernière rangée gardée.
  function valeur(t) {
    var v = 0;
    for (var i = 0; i < 50; i++) {
      var p = t[i];
      if (!p) continue;
      if (p === 2) v += 300;
      else if (p === -2) v -= 300;
      else {
        var r = rang(i), c = i % 5, centre = c > 0 && c < 4 ? 2 : 0;
        if (p > 0) v += 100 + (9 - r) * 2 + centre + (r === 9 ? 6 : 0);
        else v -= 100 + r * 2 + centre + (r === 0 ? 6 : 0);
      }
    }
    return v;
  }

  // Une réflexion par petites tranches : pas() avance d'un coup à la fois et rend true quand c'est décidé.
  function reflexion(s, force, hasard) {
    hasard = hasard || Math.random;
    var f = FORCES[force] || FORCES.classique, sens = camp(s), noeuds = 0, STOP = {};
    var l = coups(s).map(function (c) { return { c: c, t: appliquer(s.t, c), v: 0, flou: f.flou ? (hasard() * 2 - 1) * f.flou : hasard() * 3 }; });
    var prof = 1, k = 0, alpha = -1e9, valeurs = [], o = { coup: l.length ? l[0].c : null, pas: pas };

    function chercher(t, qui, reste, a, b, plis) {
      if (++noeuds > f.noeuds) throw STOP;
      var c = reste > 0 ? coupsDe(t, qui) : lesPrises(t, qui);
      if (!c.length) {
        if (reste > 0 || !coupsDe(t, qui).length) return -20000 + plis; // plus rien à jouer : perdu
        return valeur(t) * qui;
      }
      // Au bout, on finit toujours les prises commencées. Un seul coup possible ne coûte pas de profondeur.
      if (plis > 30) return valeur(t) * qui;
      for (var i = 0; i < c.length; i++) {
        var v = -chercher(appliquer(t, c[i]), -qui, reste > 0 ? (c.length === 1 && c[i].pris.length ? reste : reste - 1) : 0, -b, -a, plis + 1);
        if (v > a) a = v;
        if (a >= b) break;
      }
      return a;
    }

    if (f.distrait && l.length > 1 && hasard() < f.distrait) { o.coup = l[Math.floor(hasard() * l.length)].c; o.pas = function () { return true; }; }

    function pas() {
      if (l.length < 2) return true;
      try {
        var x = l[k];
        // Une position déjà vue deux fois ferait nulle.
        var nulle = (s.vues[(1 - s.tour) + x.t.join('')] || 0) >= 2;
        // La marge garde des valeurs justes pour les coups presque aussi bons, que le flou peut faire passer devant.
        x.n = nulle ? 0 : -chercher(x.t, -sens, prof - 1, -1e9, -(alpha - 2 * f.flou - 6), 1);
        if (x.n > alpha) alpha = x.n;
      } catch (e) {
        if (e !== STOP) throw e;
        return true; // le meilleur de la profondeur précédente
      }
      if (++k < l.length) return false;
      for (var i = 0; i < l.length; i++) l[i].v = l[i].n + l[i].flou;
      l.sort(function (p, q) { return q.v - p.v; });
      o.coup = l[0].c; o.profondeur = prof;
      k = 0; alpha = -1e9;
      return ++prof > f.profondeur || l[0].v > 15000;
    }
    return o;
  }
  function choisir(s, force, hasard) {
    var r = reflexion(s, force, hasard);
    while (!r.pas()) { /* suite */ }
    return r.coup;
  }

  var api = {
    nouvellePartie: nouvellePartie, coups: coups, jouer: jouer, reprendreCoup: reprendreCoup, arrivee: arrivee,
    reflexion: reflexion, choisir: choisir, rang: rang, col: col, caseDe: caseDe, coupsDe: coupsDe, FORCES: FORCES
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.PapoteDames = api;
})(typeof window !== 'undefined' ? window : this);
