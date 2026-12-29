/*
 * Règles du rami à jetons contre l'ordinateur (menu « Loisirs », 23/12). Notre version à nous (Tanguy : Mamie connaît
 * le principe) : jamais le nom ni l'aspect d'un jeu du commerce. Rien d'affiché ici : seulement les règles.
 * 106 jetons : les nombres 1 à 13 en 4 couleurs (bleu, rouge, vert, noir), deux fois, et 2 jokers ; 14 jetons chacun.
 * À son tour : poser des combinaisons ou compléter celles de la table ; si on ne pose rien, on pioche un jeton.
 * Première pose : au moins 30 points avec ses propres jetons. Celui qui n'a plus de jeton a fini.
 * Groupe : 3 ou 4 jetons du même nombre, de couleurs différentes. Suite : 3 jetons ou plus qui se suivent dans la même
 * couleur (1 toujours en bas, jamais après 13). Les jokers remplacent n'importe quel jeton.
 * Version simple (pour l'instant) : on ne défait pas les combinaisons de la table.
 * Écrit comme tablette.js (ES5) ; dans la page : window.PapoteJetons, dans node : require.
 */
(function (racine) {
  'use strict';

  var COULEURS = ['B', 'R', 'V', 'N']; // bleu, rouge, vert, noir
  var PREMIERE_POSE = 30;
  var EN_MAIN = 14;
  // Une partie courte (Tanguy, 25/12) : une petite pioche au lieu de 78 jetons (106 moins les deux mains).
  var EN_PIOCHE = 24; // 30 jusqu'au 29/12 : piocher finit maintenant le tour, 24 garde des parties d'environ 18 tours (simulé)

  function sac() {
    var out = [], id = 0;
    for (var d = 0; d < 2; d++) {
      for (var i = 0; i < COULEURS.length; i++) for (var v = 1; v <= 13; v++) out.push({ id: id++, v: v, c: COULEURS[i] });
      out.push({ id: id++, v: 0, c: 'J' });
    }
    return out;
  }
  function estJoker(j) { return j.c === 'J'; }
  function melanger(a, hasard) {
    hasard = hasard || Math.random;
    for (var i = a.length - 1; i > 0; i--) { var k = Math.floor(hasard() * (i + 1)); var t = a[i]; a[i] = a[k]; a[k] = t; }
    return a;
  }
  function erreur(raison) { return { ok: false, raison: raison }; }
  function trouver(main, id) {
    for (var i = 0; i < main.length; i++) if (main[i].id === id) return i;
    return -1;
  }

  // ---------- Les combinaisons ----------
  // combinaison(jetons) : { ok, type, places (nombre joué par chaque jeton), points } ou { ok: false, raison }.

  function combinaison(jetons) {
    if (!jetons || jetons.length < 3) return erreur('Il faut au moins 3 jetons');
    var vrais = [], jokers = 0, i;
    for (i = 0; i < jetons.length; i++) { if (estJoker(jetons[i])) jokers++; else vrais.push(jetons[i]); }
    if (!vrais.length) return erreur('Il faut au moins un vrai jeton');
    var meme = true;
    for (i = 1; i < vrais.length; i++) if (vrais[i].v !== vrais[0].v) meme = false;
    if (meme) {
      if (jetons.length > 4) return erreur('Quatre jetons au plus du même nombre');
      var vues = {};
      for (i = 0; i < vrais.length; i++) {
        if (vues[vrais[i].c]) return erreur('Deux jetons de la même couleur');
        vues[vrais[i].c] = true;
      }
      var pl = [];
      for (i = 0; i < jetons.length; i++) pl.push(vrais[0].v);
      return { ok: true, type: 'groupe', places: pl, points: vrais[0].v * jetons.length };
    }
    for (i = 1; i < vrais.length; i++) if (vrais[i].c !== vrais[0].c) return erreur('Une suite est d’une seule couleur');
    var vals = vrais.map(function (j) { return j.v; }).sort(function (a, b) { return a - b; });
    var trous = 0;
    for (i = 1; i < vals.length; i++) {
      if (vals[i] === vals[i - 1]) return erreur('Deux fois le même nombre');
      trous += vals[i] - vals[i - 1] - 1;
    }
    if (trous > jokers) return erreur('Ces jetons ne se suivent pas');
    var bas = vals[0], haut = vals[vals.length - 1], reste = jokers - trous;
    while (reste > 0) { if (haut < 13) haut++; else bas--; reste--; }
    if (bas < 1) return erreur('Ces jetons ne se suivent pas');
    var libres = [];
    for (var x = bas; x <= haut; x++) if (vals.indexOf(x) < 0) libres.push(x);
    var places = [], total = 0;
    for (i = 0; i < jetons.length; i++) {
      var p = estJoker(jetons[i]) ? libres.shift() : jetons[i].v;
      places.push(p); total += p;
    }
    return { ok: true, type: 'suite', places: places, completerAvec: completerAvec, points: total };
  }
  function ranger(jetons, c) {
    var idx = jetons.map(function (_, i) { return i; });
    if (c.type === 'suite') idx.sort(function (a, b) { return c.places[a] - c.places[b]; });
    return { jetons: idx.map(function (i) { return jetons[i]; }), places: idx.map(function (i) { return c.places[i]; }) };
  }

  // ---------- La partie ----------

  function nouvellePartie(hasard) {
    var s = melanger(sac(), hasard), mains = [[], []];
    for (var i = 0; i < EN_MAIN; i++) { mains[0].push(s.pop()); mains[1].push(s.pop()); }
    return { mains: mains, pioche: s.slice(0, EN_PIOCHE), table: [], aPose: [false, false], tour: 0, posesDuTour: 0, aPioche: false, gagnant: -1 };
  }
  function verifier(s, joueur) {
    if (s.gagnant >= 0) return erreur('La partie est finie');
    if (s.tour !== joueur) return erreur('Ce n’est pas votre tour');
    return null;
  }

  // poser(s, joueur, [[ids]…]) : une ou plusieurs combinaisons ; la première fois, 30 points d'un coup.
  function poser(s, joueur, groupes) {
    var e = verifier(s, joueur);
    if (e) return e;
    var main = s.mains[joueur], pris = {}, combis = [], total = 0;
    for (var g = 0; g < groupes.length; g++) {
      var jetons = [];
      for (var k = 0; k < groupes[g].length; k++) {
        var id = groupes[g][k], at = trouver(main, id);
        if (at < 0 || pris[id]) return erreur('Ce jeton n’est pas à vous');
        pris[id] = true; jetons.push(main[at]);
      }
      var c = combinaison(jetons);
      if (!c.ok) return c;
      combis.push(ranger(jetons, c)); total += c.points;
    }
    if (!s.aPose[joueur] && total < PREMIERE_POSE) return erreur('Il faut ' + PREMIERE_POSE + ' points (vous en avez ' + total + ')');
    for (var id2 in pris) if (pris.hasOwnProperty(id2)) main.splice(trouver(main, +id2), 1);
    for (g = 0; g < combis.length; g++) s.table.push({ jetons: combis[g].jetons, places: combis[g].places, joueur: joueur });
    s.aPose[joueur] = true;
    s.posesDuTour++;
    if (!main.length) s.gagnant = joueur;
    return { ok: true, points: total };
  }

  // completer(s, joueur, id, n) : ajoute un jeton à la combinaison n de la table (après sa première pose).
  function completer(s, joueur, id, n) {
    var e = verifier(s, joueur);
    if (e) return e;
    if (!s.aPose[joueur]) return erreur('Posez d’abord vos ' + PREMIERE_POSE + ' points');
    var main = s.mains[joueur], at = trouver(main, id), combi = s.table[n];
    if (at < 0) return erreur('Ce jeton n’est pas à vous');
    if (!combi) return erreur('Cette combinaison n’existe pas');
    var essai = combi.jetons.concat([main[at]]), c = combinaison(essai);
    if (!c.ok) return erreur('Ce jeton ne va pas ici');
    var r = ranger(essai, c);
    combi.jetons = r.jetons; combi.places = r.places;
    main.splice(at, 1);
    s.posesDuTour++;
    if (!main.length) s.gagnant = joueur;
    return { ok: true };
  }

  function pointsEnMain(m) { return m.reduce(function (t, j) { return t + (estJoker(j) ? 30 : j.v); }, 0); }

  // piocher : un jeton, une fois par tour et seulement si rien n'a été posé ; ensuite on peut encore poser.
  function piocher(s, joueur) {
    var e = verifier(s, joueur);
    if (e) return e;
    if (s.posesDuTour) return erreur('Vous avez déjà posé');
    if (s.aPioche) return erreur('Vous avez déjà pioché');
    if (!s.pioche.length) return erreur('La pioche est vide');
    var jeton = s.pioche.pop();
    s.mains[joueur].push(jeton);
    s.aPioche = true;
    return { ok: true, pioche: jeton };
  }

  // Peut-il encore poser quelque chose ? Sinon son tour finit tout seul après la pioche. Dans le doute, oui.
  function peutPoser(s, joueur) {
    var main = s.mains[joueur], utiles = {}, trouve = false, total = 0;
    if (s.aPose[joueur]) for (var i = 0; i < main.length; i++) if (vaSurLaTable(s, main[i]) >= 0) return true;
    for (var a = 0; a < main.length; a++) for (var b = a + 1; b < main.length; b++) for (var c = b + 1; c < main.length; c++) {
      if (!combinaison([main[a], main[b], main[c]]).ok) continue;
      if (s.aPose[joueur]) return true;
      utiles[a] = utiles[b] = utiles[c] = trouve = true;
    }
    if (!trouve) return false;
    for (var k in utiles) if (utiles.hasOwnProperty(k)) total += estJoker(main[k]) ? 13 : main[k].v;
    return total >= PREMIERE_POSE;
  }

  // finirTour : ni posé ni pioché ce tour-ci, on pioche un jeton ; puis c'est à l'autre.
  function finirTour(s, joueur) {
    var e = verifier(s, joueur);
    if (e) return e;
    var pioche = null;
    if (s.posesDuTour || s.aPioche) s.passes = 0;
    else if (s.pioche.length) { pioche = s.pioche.pop(); s.mains[joueur].push(pioche); s.passes = 0; }
    else s.passes = (s.passes || 0) + 1;
    s.posesDuTour = 0;
    s.aPioche = false;
    s.tour = 1 - joueur;
    // Plus de pioche et les deux joueurs n'ont plus rien posé : celui qui a le moins de points en main a fini.
    if (s.passes >= 2) {
      var pts = s.mains.map(pointsEnMain);
      s.gagnant = pts[0] === pts[1] ? 2 : pts[0] < pts[1] ? 0 : 1; // 2 : égalité
      s.bloquee = true;
    }
    return { ok: true, pioche: pioche };
  }

  // ---------- Combinaisons à trouver dans une main (ordinateur et « Aide-moi ») ----------

  function chercherCombinaisons(main) {
    var trouvees = [], pris = {};
    var libres = function () { return main.filter(function (j) { return !pris[j.id] && !estJoker(j); }); };
    var prendre = function (l) { for (var i = 0; i < l.length; i++) pris[l[i].id] = true; trouvees.push(l); };
    for (var i = 0; i < COULEURS.length; i++) {
      var parV = {};
      libres().forEach(function (j) { if (j.c === COULEURS[i] && !parV[j.v]) parV[j.v] = j; });
      var serie = [];
      for (var v = 1; v <= 14; v++) {
        if (parV[v]) serie.push(parV[v]);
        else { if (serie.length >= 3) prendre(serie); serie = []; }
      }
    }
    for (var val = 1; val <= 13; val++) {
      var coul = {}, g = [];
      libres().forEach(function (j) { if (j.v === val && !coul[j.c]) { coul[j.c] = true; g.push(j); } });
      if (g.length >= 3) prendre(g.slice(0, 4));
    }
    // Les jokers complètent une paire (même nombre, ou même couleur à 1 ou 2 d'écart).
    var jokers = main.filter(function (j) { return estJoker(j) && !pris[j.id]; });
    for (var k = 0; k < jokers.length; k++) {
      var l = libres(), best = null, bestPts = -1;
      for (var a = 0; a < l.length; a++) for (var b = a + 1; b < l.length; b++) {
        var x = l[a], y = l[b];
        var ok = (x.v === y.v && x.c !== y.c) || (x.c === y.c && x.v !== y.v && Math.abs(x.v - y.v) <= 2);
        if (ok && x.v + y.v > bestPts) { best = [x, y]; bestPts = x.v + y.v; }
      }
      if (!best) break;
      prendre(best.concat([jokers[k]]));
    }
    return trouvees;
  }
  function totalPoints(gs) { var t = 0; for (var i = 0; i < gs.length; i++) t += combinaison(gs[i]).points; return t; }
  function ids(l) { return l.map(function (j) { return j.id; }); }
  // Plusieurs jetons à la fois sur la même combinaison (Tanguy, 29/12) : tous, dans l'ordre qui marche, ou aucun.
  function ordrePour(s, joueur, ids, n) {
    var t = JSON.parse(JSON.stringify({ mains: s.mains, table: s.table })), reste = ids.slice(), ordre = [], avance = true;
    t.aPose = [true, true]; t.tour = joueur; t.etape = 'jouer'; t.gagnant = -1; t.posesDuTour = 0;
    while (reste.length && avance) {
      avance = false;
      for (var i = 0; i < reste.length; i++) {
        if (!completer(t, joueur, reste[i], n).ok) continue;
        ordre.push(reste.splice(i, 1)[0]); avance = true; break;
      }
    }
    return reste.length ? null : ordre;
  }
  function completerAvec(s, joueur, ids, n) {
    if (ids.length === 1 || !s.aPose[joueur]) return completer(s, joueur, ids[0], n);
    var ordre = ordrePour(s, joueur, ids, n), r = null, joker = false;
    if (!ordre) return erreur('Ces jetons ne vont pas tous ici');
    for (var i = 0; i < ordre.length; i++) { r = completer(s, joueur, ordre[i], n); if (!r.ok) return r; joker = joker || !!r.joker; }
    if (joker) r.joker = true;
    return r;
  }
  // Pour l'écran : toutes les combinaisons de la table où ces jetons vont ensemble (celles qui s'allument).
  function places(s, joueur, ids) {
    var out = [];
    for (var n = 0; n < s.table.length; n++) if (ordrePour(s, joueur, ids, n)) out.push(n);
    return out;
  }
  function vaSurLaTable(s, jeton) {
    for (var n = 0; n < s.table.length; n++) if (combinaison(s.table[n].jetons.concat([jeton])).ok) return n;
    return -1;
  }

  // Conseil (« Aide-moi ») : { quoi: 'poser', ids } | { quoi: 'completer', id, combinaison } | { quoi: 'piocher' }.
  function conseil(s, joueur) {
    if (s.gagnant >= 0 || s.tour !== joueur) return null;
    var main = s.mains[joueur], gs = chercherCombinaisons(main.slice());
    if (gs.length && (s.aPose[joueur] || totalPoints(gs) >= PREMIERE_POSE)) {
      var tout = [];
      for (var g = 0; g < gs.length; g++) tout = tout.concat(ids(gs[g]));
      return { quoi: 'poser', ids: tout };
    }
    if (s.aPose[joueur]) {
      for (var i = 0; i < main.length; i++) {
        var n = vaSurLaTable(s, main[i]);
        if (n >= 0) return { quoi: 'completer', id: main[i].id, combinaison: n };
      }
    }
    return { quoi: 'piocher' };
  }

  // L'ordinateur (niveau facile par défaut, comme au rami) : pose ce qu'il trouve, complète la table, sinon pioche.
  function ordiJoue(s, hasard, niveau) {
    hasard = hasard || Math.random;
    var facile = niveau !== 'normal', moi = 1, coups = [];
    if (s.tour !== moi || s.gagnant >= 0) return coups;
    var attend = facile && hasard() < 0.35 && s.mains[moi].length > 4, complete = !facile || hasard() < 0.6;
    function essayer() {
      var gs = chercherCombinaisons(s.mains[moi].slice());
      if (gs.length && !attend && (s.aPose[moi] || totalPoints(gs) >= PREMIERE_POSE)) {
        if (poser(s, moi, gs.map(ids)).ok) coups.push({ coup: 'poser', groupes: gs });
      }
      var encore = s.aPose[moi] && complete;
      while (encore && s.gagnant < 0) {
        encore = false;
        for (var i = 0; i < s.mains[moi].length; i++) {
          var j = s.mains[moi][i], n = vaSurLaTable(s, j);
          if (n >= 0 && completer(s, moi, j.id, n).ok) { coups.push({ coup: 'completer', jeton: j, combinaison: n }); encore = true; break; }
        }
      }
    }
    essayer();
    if (!coups.length && s.pioche.length) {
      coups.push({ coup: 'piocher', jeton: piocher(s, moi).pioche }); // piocher finit le tour, comme pour Mamie (29/12)
    }
    if (s.gagnant >= 0) return coups;
    finirTour(s, moi);
    return coups;
  }

  function trierMain(main) {
    var ordre = { B: 0, R: 1, V: 2, N: 3, J: 4 };
    return main.slice().sort(function (a, b) { return ordre[a.c] - ordre[b.c] || a.v - b.v || a.id - b.id; });
  }

  var api = {
    PREMIERE_POSE: PREMIERE_POSE, sac: sac, combinaison: combinaison, nouvellePartie: nouvellePartie, poser: poser,
    completer: completer, piocher: piocher, peutPoser: peutPoser, finirTour: finirTour, conseil: conseil, ordiJoue: ordiJoue, trierMain: trierMain,
    chercherCombinaisons: chercherCombinaisons, pointsEnMain: pointsEnMain, places: places, completerAvec: completerAvec
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.PapoteJetons = api;
})(this);
