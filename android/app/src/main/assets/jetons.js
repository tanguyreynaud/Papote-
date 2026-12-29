/*
 * Règles du rami à jetons contre l'ordinateur (menu « Loisirs », 23/12). Notre version à nous (Tanguy : Mamie connaît
 * le principe) : jamais le nom ni l'aspect d'un jeu du commerce. Rien d'affiché ici : seulement les règles.
 * 106 jetons : les nombres 1 à 13 en 4 couleurs (bleu, rouge, vert, noir), deux fois, et 2 jokers ; 14 jetons chacun.
 * À son tour : poser des combinaisons ou compléter celles de la table ; si on ne pose rien, on pioche un jeton.
 * Première pose : au moins 30 points avec ses propres jetons. Celui qui n'a plus de jeton a fini.
 * Groupe : 3 ou 4 jetons du même nombre, de couleurs différentes. Suite : 3 jetons ou plus qui se suivent dans la même
 * couleur (1 toujours en bas, jamais après 13). Les jokers remplacent n'importe quel jeton.
 * Mamie peut déplacer et couper les combinaisons de la table (29/12) ; l'ordinateur ne fait que compléter.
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
    return { ok: true, type: 'suite', places: places, points: total };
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
    noter(s, joueur);
    for (var id2 in pris) if (pris.hasOwnProperty(id2)) main.splice(trouver(main, +id2), 1);
    for (g = 0; g < combis.length; g++) s.table.push({ jetons: combis[g].jetons, places: combis[g].places, joueur: joueur });
    s.aPose[joueur] = true;
    s.posesDuTour++;
    if (!main.length && !bancales(s).length) s.gagnant = joueur;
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
    noter(s, joueur);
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
    // Table remuée sans rien poser : elle reprend sa forme du début du tour. Encore bancale : le tour ne finit pas.
    if (joueur === 0 && s.debut) {
      if (!s.posesDuTour) toutRemettre(s);
      else if (bancales(s).length) return erreur('Complétez ce qui est en orange');
      s.debut = null; s.remaniee = false;
    }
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
  // ---------- Défaire et refaire la table (Tanguy, 29/12 : « je peux rien déplacer ni splitter ») ----------
  // deplacer : des jetons, de sa main ou de la table, vont sur la combinaison n, ou en forment une nouvelle (n = -1).
  // Ce qui reste peut être bancal un moment (moins de 3 jetons, une suite trouée se coupe en deux) ; à la fin du tour,
  // toute la table doit être juste, sinon finirTour refuse. s.debut garde la table du début du tour : toutRemettre.

  function noter(s, joueur) {
    if (joueur === 0 && !s.debut) s.debut = JSON.parse(JSON.stringify({ main: s.mains[0], table: s.table, aPose: s.aPose[0] }));
  }
  function toutRemettre(s) {
    if (!s.debut || s.tour !== 0 || s.gagnant >= 0) return erreur('Rien à remettre');
    s.mains[0] = s.debut.main; s.table = s.debut.table; s.aPose[0] = s.debut.aPose;
    s.debut = null; s.remaniee = false; s.posesDuTour = 0;
    return { ok: true };
  }
  function bancales(s) {
    var out = [];
    for (var n = 0; n < s.table.length; n++) if (!combinaison(s.table[n].jetons).ok) out.push(n);
    return out;
  }
  // Une combinaison à laquelle on a pris des jetons : une suite trouée se coupe au trou.
  function morceaux(t, pris) {
    var out = [], bout = null, avant = 0, suite = false;
    for (var i = 1; i < t.places.length; i++) if (t.places[i] !== t.places[0]) suite = true;
    for (i = 0; i < t.jetons.length; i++) {
      if (pris[t.jetons[i].id]) continue;
      if (!bout || suite && t.places[i] !== avant + 1) { bout = { jetons: [], places: [], joueur: t.joueur }; out.push(bout); }
      bout.jetons.push(t.jetons[i]); bout.places.push(t.places[i]); avant = t.places[i];
    }
    return out;
  }
  // Où ces jetons iraient sur t : la combinaison agrandie ; une suite coupée en deux par un nombre qu'elle a déjà
  // (5 sur 3-4-5-6-7 : 3-4-5 et 5-6-7) ; un reste bancal complété en partie ; sinon null.
  function accueille(t, jetons) {
    var tout = t.jetons.concat(jetons), c = combinaison(tout), r;
    if (c.ok) { r = ranger(tout, c); return [{ jetons: r.jetons, places: r.places, joueur: t.joueur }]; }
    if (jetons.length === 1 && !estJoker(jetons[0])) {
      for (var i = 2; i <= t.jetons.length - 3; i++) {
        if (t.places[i] !== jetons[0].v || t.places[i - 1] === t.places[i]) continue;
        var a = t.jetons.slice(0, i).concat(jetons), b = t.jetons.slice(i), ca = combinaison(a), cb = combinaison(b);
        if (!ca.ok || !cb.ok) continue;
        a = ranger(a, ca); b = ranger(b, cb);
        return [{ jetons: a.jetons, places: a.places, joueur: t.joueur }, { jetons: b.jetons, places: b.places, joueur: t.joueur }];
      }
    }
    if (tout.length > 2 || combinaison(t.jetons).ok) return null;
    // Un jeton seul et un autre : la paire se garde si un troisième peut la finir.
    var x = tout[0], y = tout[1], gr = x.v === y.v && x.c !== y.c, su = x.c === y.c && Math.abs(x.v - y.v) === 1;
    if (!gr && !su && !estJoker(x) && !estJoker(y)) return null;
    if (su && x.v > y.v) tout.reverse();
    return [{ jetons: tout, places: tout.map(function (j) { return estJoker(j) ? (x.v || y.v) : j.v; }), joueur: t.joueur }];
  }
  function sansEux(s, ids) {
    var pris = {}, trouves = [], table = [], i;
    for (i = 0; i < ids.length; i++) pris[ids[i]] = true;
    s.mains[0].forEach(function (j) { if (pris[j.id]) trouves.push(j); });
    s.table.forEach(function (t, n) {
      var touchee = false;
      t.jetons.forEach(function (j) { if (pris[j.id]) { trouves.push(j); touchee = true; } });
      if (!touchee) table.push({ n: n, l: [t] });
      else table.push({ n: n, source: true, l: morceaux(t, pris) });
    });
    return trouves.length === ids.length ? { jetons: trouves, table: table, pris: pris } : null;
  }
  function deplacer(s, ids, n) {
    var e = verifier(s, 0);
    if (e) return e;
    if (!s.aPose[0]) return erreur('Posez d’abord vos ' + PREMIERE_POSE + ' points');
    var d = sansEux(s, ids), neuf = null, c;
    if (!d) return erreur('Ce jeton n’est pas à vous');
    if (n < 0) {
      c = combinaison(d.jetons);
      if (!c.ok) return c;
      neuf = [ranger(d.jetons, c)]; neuf[0].joueur = 0;
    } else {
      if (!s.table[n] || d.table[n].source) return erreur('Ces jetons y sont déjà');
      neuf = accueille(s.table[n], d.jetons);
      if (!neuf) return erreur(ids.length > 1 ? 'Ces jetons ne vont pas tous ici' : 'Ce jeton ne va pas ici');
    }
    noter(s, 0);
    var table = [], deLaTable = d.table.some(function (t) { return t.source; });
    d.table.forEach(function (t) { table = table.concat(t.n === n ? neuf : t.l); });
    if (n < 0) table = table.concat(neuf);
    s.table = table;
    if (deLaTable || neuf.length > 1) s.remaniee = true;
    s.mains[0] = s.mains[0].filter(function (j) { return !d.pris[j.id]; });
    s.posesDuTour = s.debut.main.length - s.mains[0].length;
    if (!s.mains[0].length && !bancales(s).length) s.gagnant = 0;
    return { ok: true };
  }
  // Pour l'écran : toutes les combinaisons de la table où ces jetons vont ensemble (celles qui s'allument).
  function places(s, joueur, ids) {
    var out = [], d = ids.length ? sansEux(s, ids) : null;
    if (d) for (var n = 0; n < s.table.length; n++) if (!d.table[n].source && accueille(s.table[n], d.jetons)) out.push(n);
    return out;
  }
  // « Aide-moi » : un jeton de la table qu'on peut emprunter sans rien casser, avec deux de la main.
  function emprunt(s) {
    var main = s.mains[0];
    for (var n = 0; n < s.table.length; n++) {
      var t = s.table[n];
      for (var i = 0; i < t.jetons.length; i++) {
        var pris = {}; pris[t.jetons[i].id] = true;
        if (!morceaux(t, pris).every(function (m) { return combinaison(m.jetons).ok; })) continue;
        for (var a = 0; a < main.length; a++) for (var b = a + 1; b < main.length; b++) {
          if (estJoker(main[a]) || estJoker(main[b])) continue; // un joker se garde
          if (combinaison([t.jetons[i], main[a], main[b]]).ok) return { quoi: 'emprunter', ids: [t.jetons[i].id, main[a].id, main[b].id] };
        }
      }
    }
    return null;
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
    if (s.aPose[joueur] && joueur === 0) {
      for (i = 0; i < main.length; i++) { // une suite qui se coupe en deux
        var ou = places(s, 0, [main[i].id]);
        if (ou.length) return { quoi: 'completer', id: main[i].id, combinaison: ou[0] };
      }
      var em = emprunt(s);
      if (em) return em;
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
    chercherCombinaisons: chercherCombinaisons, pointsEnMain: pointsEnMain, places: places, deplacer: deplacer, toutRemettre: toutRemettre, bancales: bancales
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.PapoteJetons = api;
})(this);
