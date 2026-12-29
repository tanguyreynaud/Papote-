/*
 * Règles du rami contre l'ordinateur (menu « Loisirs », 23/12). Rien d'affiché ici : seulement les règles, pour que
 * l'écran (plus tard) et les essais (android/tests/rami.test.js) s'appuient sur la même chose.
 * Rami classique : deux jeux de 52 cartes et 4 jokers, 13 cartes chacun, on pioche (pioche ou carte jetée), on pose,
 * on complète ce qui est sur la table, on jette une carte. Première pose : au moins 51 points d'un coup. Celui qui n'a
 * plus de carte a fini. Un joker par combinaison ; un joker posé peut être repris contre la vraie carte.
 * Sans internet, sans hasard caché : le mélange prend une fonction « hasard » (Math.random par défaut) pour les essais.
 * Écrit comme tablette.js (ES5) ; dans la page : window.PapoteRami, dans node : require.
 */
(function (racine) {
  'use strict';

  var COULEURS = ['P', 'C', 'K', 'T']; // pique, cœur, carreau, trèfle
  var PREMIERE_POSE = 51;
  var EN_MAIN = 13;

  // ---------- Les cartes ----------
  // Une carte : { id, v, c } ; v de 1 (as) à 13 (roi) ; joker : { id, v: 0, c: 'J' }.

  function paquet() {
    var out = [], id = 0;
    for (var d = 0; d < 2; d++) {
      for (var i = 0; i < COULEURS.length; i++) {
        for (var v = 1; v <= 13; v++) out.push({ id: id++, v: v, c: COULEURS[i] });
      }
      out.push({ id: id++, v: 0, c: 'J' }, { id: id++, v: 0, c: 'J' });
    }
    return out;
  }
  function estJoker(c) { return c.c === 'J'; }
  function melanger(a, hasard) {
    hasard = hasard || Math.random;
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(hasard() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  // Points d'une carte posée : 2 à 10 leur valeur, figures 10, as 11 (1 dans as-2-3).
  function points(v, asBas) {
    if (v === 1) return asBas ? 1 : 11;
    return v > 10 ? 10 : v;
  }

  // ---------- Les combinaisons ----------
  // combinaison(cartes) : { ok, type: 'groupe' | 'suite', places: [valeur jouée par chaque carte], points, raison }.
  // Groupe : 3 ou 4 cartes de même valeur, toutes de couleurs différentes. Suite : 3 cartes ou plus qui se suivent dans
  // la même couleur, as en bas (A-2-3) ou en haut (D-R-A), jamais R-A-2. Un seul joker par combinaison.

  function combinaison(cartes) {
    if (!cartes || cartes.length < 3) return { ok: false, raison: 'Il faut au moins 3 cartes' };
    var vraies = [], jokers = 0, i;
    for (i = 0; i < cartes.length; i++) { if (estJoker(cartes[i])) jokers++; else vraies.push(cartes[i]); }
    if (jokers > 1) return { ok: false, raison: 'Un seul joker par combinaison' };
    if (!vraies.length) return { ok: false, raison: 'Il faut au moins 3 cartes' };
    var g = groupe(cartes, vraies, jokers);
    if (g.ok) return g;
    var s = suite(cartes, vraies, jokers);
    if (s.ok) return s;
    return { ok: false, raison: memeValeur(vraies) ? g.raison : s.raison };
  }
  function memeValeur(vraies) {
    for (var i = 1; i < vraies.length; i++) if (vraies[i].v !== vraies[0].v) return false;
    return true;
  }

  function groupe(cartes, vraies, jokers) {
    if (cartes.length > 4) return { ok: false, raison: 'Quatre cartes au plus de même valeur' };
    if (!memeValeur(vraies)) return { ok: false, raison: 'Ces cartes n’ont pas la même valeur' };
    var vues = {};
    for (var i = 0; i < vraies.length; i++) {
      if (vues[vraies[i].c]) return { ok: false, raison: 'Deux cartes de la même couleur' };
      vues[vraies[i].c] = true;
    }
    var v = vraies[0].v, places = [];
    for (var k = 0; k < cartes.length; k++) places.push(v);
    return { ok: true, type: 'groupe', places: places, completerAvec: completerAvec, points: points(v, false) * cartes.length };
  }

  // Suite : les vraies cartes sont rangées par valeur ; le joker bouche le trou s'il y en a un, sinon il prolonge
  // la suite vers le haut (vers le bas quand le haut est déjà l'as).
  function suite(cartes, vraies, jokers) {
    for (var i = 1; i < vraies.length; i++) if (vraies[i].c !== vraies[0].c) return { ok: false, raison: 'Une suite est d’une seule couleur' };
    // Avec un as : as en bas d'abord (A-2-3), puis en haut. Sans as : le joker peut aller jusqu'à l'as (D-R-joker).
    var asPresent = false;
    for (i = 0; i < vraies.length; i++) if (vraies[i].v === 1) asPresent = true;
    var essais = asPresent ? [false, true] : [true];
    for (var e = 0; e < essais.length; e++) {
      var haut = essais[e];
      var vals = [];
      for (i = 0; i < vraies.length; i++) vals.push(vraies[i].v === 1 && haut ? 14 : vraies[i].v);
      vals.sort(function (a, b) { return a - b; });
      var doublon = false, trous = 0;
      for (i = 1; i < vals.length; i++) {
        if (vals[i] === vals[i - 1]) doublon = true;
        else trous += vals[i] - vals[i - 1] - 1;
      }
      if (doublon) return { ok: false, raison: 'Deux fois la même carte' };
      if (trous > jokers) continue;
      var bas = vals[0], fin = vals[vals.length - 1], reste = jokers - trous;
      while (reste > 0) { if (fin < 14 && (fin < 13 || haut)) fin++; else bas--; reste--; }
      if (bas < 1 || fin > 14 || (fin === 14 && !haut)) continue;
      // Valeur jouée par chaque carte, dans l'ordre de la main ; le joker prend la place libre.
      var libres = [];
      for (var x = bas; x <= fin; x++) if (vals.indexOf(x) < 0) libres.push(x);
      var places = [], total = 0;
      for (i = 0; i < cartes.length; i++) {
        var p = estJoker(cartes[i]) ? libres.shift() : (cartes[i].v === 1 && haut ? 14 : cartes[i].v);
        places.push(p);
        total += p === 14 ? 11 : points(p, true);
      }
      return { ok: true, type: 'suite', places: places, completerAvec: completerAvec, points: total, bas: bas, haut: fin, couleur: vraies[0].c };
    }
    return { ok: false, raison: 'Ces cartes ne se suivent pas' };
  }

  // ---------- La partie ----------

  function nouvellePartie(hasard) {
    var p = melanger(paquet(), hasard);
    var mains = [[], []];
    for (var i = 0; i < EN_MAIN; i++) { mains[0].push(p.pop()); mains[1].push(p.pop()); }
    return {
      mains: mains,                 // 0 = Mamie, 1 = l'ordinateur
      pioche: p,
      jetees: [p.pop()],            // la dernière est sur le dessus
      table: [],                    // [{ cartes, joueur }]
      aPose: [false, false],        // première pose faite
      tour: 0,
      etape: 'piocher',             // 'piocher' puis 'jouer' (poser, compléter, jeter)
      prise: null,                  // id de la carte prise dans les jetées ce tour-ci
      gagnant: -1
    };
  }

  function erreur(raison) { return { ok: false, raison: raison }; }
  function verifierTour(s, joueur, etape) {
    if (s.gagnant >= 0) return erreur('La partie est finie');
    if (s.tour !== joueur) return erreur('Ce n’est pas votre tour');
    if (etape && s.etape !== etape) return erreur(etape === 'piocher' ? 'Jetez d’abord une carte' : 'Piochez d’abord une carte');
    return null;
  }
  function trouver(main, id) {
    for (var i = 0; i < main.length; i++) if (main[i].id === id) return i;
    return -1;
  }
  // Quand la pioche est vide, les cartes jetées (sauf celle du dessus) sont remélangées pour en refaire une.
  function remplirPioche(s, hasard) {
    if (s.pioche.length) return;
    var dessus = s.jetees.pop();
    s.pioche = melanger(s.jetees, hasard);
    s.jetees = dessus ? [dessus] : [];
  }

  // source : 'pioche' ou 'jetee'.
  function piocher(s, joueur, source, hasard) {
    var e = verifierTour(s, joueur, 'piocher');
    if (e) return e;
    var carte;
    if (source === 'jetee') {
      if (!s.jetees.length) return erreur('Il n’y a pas de carte jetée');
      carte = s.jetees.pop();
      s.prise = carte.id;
    } else {
      remplirPioche(s, hasard);
      if (!s.pioche.length) return erreur('Plus de carte à piocher');
      carte = s.pioche.pop();
      s.prise = null;
    }
    s.mains[joueur].push(carte);
    s.etape = 'jouer';
    return { ok: true, carte: carte };
  }

  // poser(s, joueur, [[ids], [ids]…]) : une ou plusieurs combinaisons d'un coup. La première pose doit faire 51 points
  // en tout. Poser toutes ses cartes termine la partie.
  function poser(s, joueur, groupes) {
    var e = verifierTour(s, joueur, 'jouer');
    if (e) return e;
    var main = s.mains[joueur], pris = {}, combis = [], total = 0, i, k;
    for (i = 0; i < groupes.length; i++) {
      var cartes = [];
      for (k = 0; k < groupes[i].length; k++) {
        var id = groupes[i][k], at = trouver(main, id);
        if (at < 0 || pris[id]) return erreur('Cette carte n’est pas dans votre main');
        pris[id] = true;
        cartes.push(main[at]);
      }
      var c = combinaison(cartes);
      if (!c.ok) return c;
      combis.push(ranger(cartes, c));
      total += c.points;
    }
    if (!s.aPose[joueur] && total < PREMIERE_POSE) return erreur('Il faut ' + PREMIERE_POSE + ' points (vous en avez ' + total + ')');
    for (var id2 in pris) if (pris.hasOwnProperty(id2)) main.splice(trouver(main, +id2), 1);
    for (i = 0; i < combis.length; i++) s.table.push({ cartes: combis[i].cartes, places: combis[i].places, joueur: joueur });
    s.aPose[joueur] = true;
    if (!main.length) s.gagnant = joueur;
    return { ok: true, points: total };
  }
  // Combinaison rangée pour la table : une suite dans l'ordre des valeurs (joker à sa place).
  function ranger(cartes, c) {
    var idx = [];
    for (var i = 0; i < cartes.length; i++) idx.push(i);
    if (c.type === 'suite') idx.sort(function (a, b) { return c.places[a] - c.places[b]; });
    var out = { cartes: [], places: [] };
    for (i = 0; i < idx.length; i++) { out.cartes.push(cartes[idx[i]]); out.places.push(c.places[idx[i]]); }
    return out;
  }

  // completer(s, joueur, idCarte, n) : ajoute une carte de la main à la combinaison n de la table (après sa première pose).
  // Si la carte est la vraie carte que remplace un joker de cette combinaison, le joker revient dans la main.
  function completer(s, joueur, idCarte, n) {
    var e = verifierTour(s, joueur, 'jouer');
    if (e) return e;
    if (!s.aPose[joueur]) return erreur('Posez d’abord vos ' + PREMIERE_POSE + ' points');
    var main = s.mains[joueur], at = trouver(main, idCarte), combi = s.table[n];
    if (at < 0) return erreur('Cette carte n’est pas dans votre main');
    if (!combi) return erreur('Cette combinaison n’existe pas');
    var carte = main[at];
    var ech = echangeJoker(combi, carte);
    if (ech >= 0) {
      var joker = combi.cartes[ech];
      combi.cartes[ech] = carte;
      main.splice(at, 1);
      main.push(joker);
      return { ok: true, joker: true };
    }
    var essai = combi.cartes.concat([carte]);
    var c = combinaison(essai);
    if (!c.ok) return erreur('Cette carte ne va pas ici');
    var r = ranger(essai, c);
    combi.cartes = r.cartes; combi.places = r.places;
    main.splice(at, 1);
    if (!main.length) s.gagnant = joueur;
    return { ok: true, fini: !main.length };
  }
  // Rang du joker que la carte peut remplacer dans la combinaison, sinon -1.
  function echangeJoker(combi, carte) {
    if (estJoker(carte)) return -1;
    for (var i = 0; i < combi.cartes.length; i++) {
      if (!estJoker(combi.cartes[i])) continue;
      var essai = combi.cartes.slice();
      essai[i] = carte;
      var c = combinaison(essai);
      if (!c.ok) continue;
      // Un groupe de 3 avec joker : le joker remplace l'une des couleurs qui manquent, n'importe laquelle.
      var place = combi.places[i], nouvelle = carte.v === 1 && place === 14 ? 14 : carte.v;
      if (nouvelle === place) return i;
    }
    return -1;
  }

  function jeter(s, joueur, idCarte) {
    var e = verifierTour(s, joueur, 'jouer');
    if (e) return e;
    var main = s.mains[joueur], at = trouver(main, idCarte);
    if (at < 0) return erreur('Cette carte n’est pas dans votre main');
    if (s.prise === idCarte && main.length > 1) return erreur('Gardez la carte prise ce tour-ci');
    var carte = main.splice(at, 1)[0];
    s.jetees.push(carte);
    s.prise = null;
    if (!main.length) { s.gagnant = joueur; return { ok: true, fini: true }; }
    s.tour = 1 - joueur;
    s.etape = 'piocher';
    return { ok: true };
  }

  // ---------- L'ordinateur ----------
  // Joue simplement et honnêtement (il ne regarde que sa main, la table et la carte jetée) : prend la carte jetée si
  // elle lui fait une combinaison, pose dès qu'il peut, complète la table, jette sa carte la moins utile.

  // Meilleures combinaisons qu'on peut faire avec une main, sans réutiliser une carte : [[cartes]…].
  function chercherCombinaisons(main) {
    var trouvees = [], utilisees = {};
    var libres = function () { return main.filter(function (c) { return !utilisees[c.id]; }); };
    var prendre = function (cartes) { for (var i = 0; i < cartes.length; i++) utilisees[cartes[i].id] = true; trouvees.push(cartes); };
    var i, k;
    // Suites d'abord (les plus longues), couleur par couleur, as en bas puis en haut.
    for (i = 0; i < COULEURS.length; i++) {
      var parV = {};
      libres().forEach(function (c) { if (c.c === COULEURS[i] && !parV[c.v]) parV[c.v] = c; });
      var serie = [];
      for (var v = 1; v <= 14; v++) {
        var c = parV[v === 14 ? 1 : v];
        if (c && !utilisees[c.id] && !(v === 14 && serie.length && serie[0] === c)) { serie.push(c); }
        else { if (serie.length >= 3) prendre(serie); serie = []; }
      }
      if (serie.length >= 3) prendre(serie);
    }
    // Puis groupes de même valeur.
    for (var val = 1; val <= 13; val++) {
      var coul = {}, g = [];
      libres().forEach(function (c) { if (c.v === val && !coul[c.c]) { coul[c.c] = true; g.push(c); } });
      if (g.length >= 3) prendre(g.slice(0, 4));
    }
    // Les jokers complètent une paire (deux cartes de même valeur ou qui se suivent).
    var jokers = libres().filter(estJoker);
    for (k = 0; k < jokers.length; k++) {
      var reste = libres().filter(function (c) { return !estJoker(c); });
      var paire = meilleurePaire(reste);
      if (!paire) break;
      prendre(paire.concat([jokers[k]]));
    }
    return trouvees;
  }
  function meilleurePaire(cartes) {
    var best = null, bestPts = -1;
    for (var i = 0; i < cartes.length; i++) {
      for (var j = i + 1; j < cartes.length; j++) {
        var a = cartes[i], b = cartes[j];
        var ok = (a.v === b.v && a.c !== b.c) || (a.c === b.c && Math.abs(a.v - b.v) <= 2 && a.v !== b.v);
        if (!ok) continue;
        var pts = points(a.v) + points(b.v);
        if (pts > bestPts) { best = [a, b]; bestPts = pts; }
      }
    }
    return best;
  }
  function totalPoints(groupes) {
    var t = 0;
    for (var i = 0; i < groupes.length; i++) t += combinaison(groupes[i]).points;
    return t;
  }
  function ids(cartes) { return cartes.map(function (c) { return c.id; }); }

  // Une carte « sert » quand elle est dans une combinaison possible ou près d'une autre (paire, suite à un trou).
  function utilite(main, carte) {
    if (estJoker(carte)) return 100;
    var u = 0;
    for (var i = 0; i < main.length; i++) {
      var o = main[i];
      if (o === carte || estJoker(o)) continue;
      if (o.v === carte.v && o.c !== carte.c) u += 3;
      if (o.c === carte.c && Math.abs(o.v - carte.v) === 1) u += 3;
      if (o.c === carte.c && Math.abs(o.v - carte.v) === 2) u += 1;
    }
    return u;
  }

  // La carte jetée sert-elle au joueur (elle fait ou allonge une combinaison de sa main, ou va sur la table) ?
  function jeteeUtile(s, joueur) {
    var dessus = s.jetees[s.jetees.length - 1];
    if (!dessus) return false;
    var main = s.mains[joueur];
    // Un joker sert toujours, sauf quand il ne reste que des jokers en main et aucune place sur la table : les deux joueurs
    // se le renvoyaient sans fin (24/12).
    if (estJoker(dessus)) return main.some(function (c) { return !estJoker(c); }) || (s.aPose[joueur] && vaSurLaTable(s, dessus) >= 0);
    var avant = chercherCombinaisons(main.slice()), apres = chercherCombinaisons(main.concat([dessus]));
    var sert = totalPoints(apres) > totalPoints(avant) && apres.some(function (g) { return g.indexOf(dessus) >= 0; });
    if (!sert && s.aPose[joueur]) sert = vaSurLaTable(s, dessus) >= 0;
    return sert;
  }

  // La carte la moins utile de la main (la plus forte à utilité égale, pour ne pas garder de points), hors carte prise.
  // garder (« Aide-moi ») : à utilité égale, garder les fortes cartes tant qu'il faut 51 points pour poser. Après, leurs
  // points ne comptent plus : gagne qui n'a plus de cartes (Tanguy, 29/12 : « pourquoi tu me fais jeter des 10 ? »).
  function moinsUtiles(s, joueur, garder) {
    var main = s.mains[joueur], liste = [], poids = !garder ? -1 : s.aPose[joueur] ? 0 : 1;
    for (var k = 0; k < main.length; k++) {
      if (main[k].id === s.prise && main.length > 1) continue;
      liste.push({ carte: main[k], u: utilite(main, main[k]) * 20 + poids * points(main[k].v) });
    }
    liste.sort(function (a, b) { return a.u - b.u; });
    return liste.map(function (x) { return x.carte; });
  }

  // En facile, il ne vide pas sa main d'un coup (Tanguy, 29/12 : « il a tout posé d'un coup ») : juste de quoi passer
  // 51 points la première fois, puis une combinaison par tour ; et rien avant son 4e tour.
  function peuALaFois(groupes, dejaPose) {
    if (dejaPose) return groupes.slice(0, 1);
    var l = groupes.slice().sort(function (a, b) { return combinaison(b).points - combinaison(a).points; }), out = [];
    while (l.length && totalPoints(out) < PREMIERE_POSE) out.push(l.shift());
    return out;
  }

  // niveau : 'facile' (par défaut, Tanguy 23/12) ou 'normal'. En facile, l'ordinateur ne prend la carte jetée qu'une
  // fois sur deux, ne complète la table qu'une fois sur deux, attend parfois un tour pour poser, et jette de temps en
  // temps une carte qui lui aurait servi. Il reste honnête : il ne regarde que sa main, la table et la carte jetée.
  function ordiJoue(s, hasard, niveau) {
    hasard = hasard || Math.random;
    var facile = niveau !== 'normal';
    var moi = 1, coups = [];
    if (s.tour !== moi || s.gagnant >= 0) return coups;
    // 1. Piocher : la carte jetée si elle lui sert.
    var source = jeteeUtile(s, moi) && (!facile || hasard() < 0.5) ? 'jetee' : 'pioche';
    var r = piocher(s, moi, source, hasard);
    coups.push({ coup: 'piocher', source: source, carte: r.carte });
    // 2. Poser ce qu'il peut (51 points la première fois).
    var groupes = chercherCombinaisons(s.mains[moi].slice());
    if (facile) groupes = peuALaFois(groupes, s.aPose[moi]);
    s.toursOrdi = (s.toursOrdi || 0) + 1;
    var attend = facile && s.mains[moi].length > 4 && (hasard() < 0.5 || !s.aPose[moi] && s.toursOrdi < 4);
    if (groupes.length && !attend && (s.aPose[moi] || totalPoints(groupes) >= PREMIERE_POSE)) {
      var p = poser(s, moi, groupes.map(ids));
      if (p.ok) coups.push({ coup: 'poser', groupes: groupes });
      if (s.gagnant >= 0) return coups; // tout posé : fini
    }
    // 3. Compléter la table, carte par carte, tant qu'il garde de quoi jeter.
    if (s.aPose[moi] && (!facile || hasard() < 0.5)) {
      var encore = true;
      while (encore && s.mains[moi].length > 1) {
        encore = false;
        for (var i = 0; i < s.mains[moi].length && s.mains[moi].length > 1; i++) {
          var c = s.mains[moi][i];
          if (estJoker(c) && !jokerPourFinir(s.mains[moi])) continue;
          var n = vaSurLaTable(s, c);
          if (n >= 0 && completer(s, moi, c.id, n).ok) { coups.push({ coup: 'completer', carte: c, combinaison: n }); encore = !facile; break; }
        }
      }
    }
    // 4. Jeter la carte la moins utile ; en facile, une fois sur quatre, l'une des trois moins utiles au hasard.
    var choix = moinsUtiles(s, moi), pire = choix[0];
    if (facile && choix.length > 1 && hasard() < 0.25) pire = choix[Math.floor(hasard() * Math.min(3, choix.length))];
    jeter(s, moi, pire.id);
    coups.push({ coup: 'jeter', carte: pire });
    return coups;
  }

  // « Aide-moi » (Tanguy, 23/12) : un conseil pour le joueur, sans jouer à sa place.
  //  { quoi: 'jetee' | 'pioche' }                     avant de piocher : laquelle prendre ;
  //  { quoi: 'poser', ids: [...] }                     des cartes qu'il peut poser maintenant (51 points la 1re fois) ;
  //  { quoi: 'completer', id, combinaison: n }         une carte qui va sur la table ;
  //  { quoi: 'jeter', id }                             rien à poser : la carte la moins utile.
  function conseil(s, joueur) {
    if (s.gagnant >= 0 || s.tour !== joueur) return null;
    if (s.etape === 'piocher') return { quoi: jeteeUtile(s, joueur) ? 'jetee' : 'pioche' };
    var main = s.mains[joueur];
    var groupes = chercherCombinaisons(main.slice());
    if (groupes.length && (s.aPose[joueur] || totalPoints(groupes) >= PREMIERE_POSE)) {
      var tout = [];
      for (var g = 0; g < groupes.length; g++) tout = tout.concat(ids(groupes[g]));
      return { quoi: 'poser', ids: tout, points: totalPoints(groupes) };
    }
    if (s.aPose[joueur]) {
      for (var i = 0; i < main.length; i++) {
        if (estJoker(main[i]) && !jokerPourFinir(main)) continue;
        var n = vaSurLaTable(s, main[i]);
        if (n >= 0) return { quoi: 'completer', id: main[i].id, combinaison: n };
      }
    }
    var jet = moinsUtiles(s, joueur, true)[0];
    return jet ? { quoi: 'jeter', id: jet.id, seule: !utilite(main, jet) } : null;
  }
  // Un joker se garde pour ses combinaisons, sauf à la fin : quand il ne reste que des jokers et une carte au plus, il va
  // sur la table et la dernière carte se jette (24/12).
  function jokerPourFinir(main) {
    return main.length > 1 && main.filter(function (c) { return !estJoker(c); }).length <= 1;
  }
  // Numéro d'une combinaison de la table où la carte va (ou remplace un joker), sinon -1.
  function vaSurLaTable(s, carte) {
    for (var n = 0; n < s.table.length; n++) {
      var combi = s.table[n];
      if (echangeJoker(combi, carte) >= 0) return n;
      if (combinaison(combi.cartes.concat([carte])).ok) return n;
    }
    return -1;
  }

  // Plusieurs cartes à la fois sur la même combinaison (Tanguy, 29/12) : toutes, dans l'ordre qui marche, ou aucune.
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
    if (!ordre) return erreur('Ces cartes ne vont pas toutes ici');
    for (var i = 0; i < ordre.length; i++) { r = completer(s, joueur, ordre[i], n); if (!r.ok) return r; joker = joker || !!r.joker; }
    if (joker) r.joker = true;
    return r;
  }
  // Pour l'écran : toutes les combinaisons de la table où ces cartes vont ensemble (celles qui s'allument).
  function places(s, joueur, ids) {
    var out = [];
    for (var n = 0; n < s.table.length; n++) if (ordrePour(s, joueur, ids, n)) out.push(n);
    return out;
  }

  // Pour l'écran : la main rangée par couleur puis valeur (jokers au bout), comme on la tient.
  function trierMain(main) {
    var ordre = { P: 0, C: 1, T: 2, K: 3, J: 4 };
    return main.slice().sort(function (a, b) { return ordre[a.c] - ordre[b.c] || a.v - b.v || a.id - b.id; });
  }

  var api = {
    PREMIERE_POSE: PREMIERE_POSE,
    paquet: paquet, melanger: melanger, combinaison: combinaison, nouvellePartie: nouvellePartie,
    piocher: piocher, poser: poser, completer: completer, jeter: jeter, ordiJoue: ordiJoue,
    chercherCombinaisons: chercherCombinaisons, trierMain: trierMain, points: points, conseil: conseil, places: places, completerAvec: completerAvec
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.PapoteRami = api;
})(this);
