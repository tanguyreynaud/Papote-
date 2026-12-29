/*
 * Règles de la belote contre l'ordinateur (menu « Loisirs », 23/12). Rien d'affiché ici : seulement les règles, pour que
 * l'écran (plus tard) et les essais (android/tests/belote.test.js) s'appuient sur la même chose.
 * Belote classique à quatre : Mamie (0) et son partenaire l'ordinateur (2) contre deux ordinateurs (1 et 3), qui jouent
 * dans l'ordre 0, 1, 2, 3 (à l'écran : Mamie, sa gauche, en face, sa droite : le sens des aiguilles d'une montre). 32 cartes, 5 chacun puis une carte retournée ; on prend à la couleur retournée (1er tour) ou à
 * une autre (2e tour) ; le preneur reçoit la retournée et 2 cartes, les autres 3. Il faut fournir ; sinon couper (sauf si
 * son partenaire est maître) ; monter à l'atout ; surcouper quand on peut,
 * sinon jouer un atout plus petit. Belote-rebelote, dix de der, capot.
 * Le preneur doit faire plus de points que la défense, sinon il est « dedans ».
 * Sans internet ; le mélange prend une fonction « hasard » (Math.random par défaut) pour les essais.
 * Écrit comme tablette.js (ES5) ; dans la page : window.PapoteBelote, dans node : require.
 */
(function (racine) {
  'use strict';

  var COULEURS = ['P', 'C', 'K', 'T']; // pique, cœur, carreau, trèfle
  var VALEURS = [7, 8, 9, 10, 11, 12, 13, 1]; // 7, 8, 9, 10, valet, dame, roi, as
  // Force et points : à l'atout V 9 A 10 R D 8 7 ; ailleurs A 10 R D V 9 8 7.
  var FORCE_ATOUT = { 11: 8, 9: 7, 1: 6, 10: 5, 13: 4, 12: 3, 8: 2, 7: 1 };
  var FORCE = { 1: 8, 10: 7, 13: 6, 12: 5, 11: 4, 9: 3, 8: 2, 7: 1 };
  var POINTS_ATOUT = { 11: 20, 9: 14, 1: 11, 10: 10, 13: 4, 12: 3, 8: 0, 7: 0 };
  var POINTS = { 1: 11, 10: 10, 13: 4, 12: 3, 11: 2, 9: 0, 8: 0, 7: 0 };
  var CAPOT = 250, DIX_DE_DER = 10, BELOTE = 20;

  function paquet() {
    var out = [], id = 0;
    for (var i = 0; i < COULEURS.length; i++) for (var k = 0; k < VALEURS.length; k++) out.push({ id: id++, v: VALEURS[k], c: COULEURS[i] });
    return out;
  }
  function melanger(a, hasard) {
    hasard = hasard || Math.random;
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(hasard() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function equipe(joueur) { return joueur % 2; } // 0 = Mamie et son partenaire, 1 = les deux autres
  function suivant(joueur) { return (joueur + 1) % 4; }
  function force(c, atout) { return c.c === atout ? 100 + FORCE_ATOUT[c.v] : FORCE[c.v]; }
  function valeur(c, atout) { return c.c === atout ? POINTS_ATOUT[c.v] : POINTS[c.v]; }
  function erreur(raison) { return { ok: false, raison: raison }; }
  function trouver(main, id) {
    for (var i = 0; i < main.length; i++) if (main[i].id === id) return i;
    return -1;
  }

  // ---------- La donne et les enchères ----------

  function nouvelleDonne(donneur, hasard) {
    var p = melanger(paquet(), hasard);
    var mains = [[], [], [], []];
    for (var t = 0; t < 2; t++) {
      var n = t === 0 ? 3 : 2;
      for (var j = 1; j <= 4; j++) for (var k = 0; k < n; k++) mains[(donneur + j) % 4].push(p.pop());
    }
    return {
      donneur: donneur || 0,
      mains: mains,
      reste: p,                       // 12 cartes : la retournée est la dernière
      retournee: p[p.length - 1],
      tourEnchere: 1,
      passes: 0,
      tour: suivant(donneur || 0),    // qui doit parler ou jouer
      etape: 'enchere',               // 'enchere', 'jeu', 'fini', 'rien' (tout le monde a passé : on redonne)
      atout: null,
      preneur: -1,
      pli: [],                        // [{ joueur, carte }] du pli en cours
      plis: [],                       // plis finis : { cartes: [{ joueur, carte }], gagnant }
      points: [0, 0],                 // points des plis ramassés, par équipe
      belote: -1,                     // joueur qui a la belote (roi + dame d'atout), -1 sinon
      beloteDite: 0,                  // 1 = « belote » dite, 2 = « rebelote »
      resultat: null
    };
  }

  // choix : 'passe', ou une couleur ('P', 'C', 'K', 'T'). Au 1er tour, seule la couleur retournée ; au 2e, une autre.
  function encherir(s, joueur, choix) {
    if (s.etape !== 'enchere') return erreur('Les enchères sont finies');
    if (s.tour !== joueur) return erreur('Ce n’est pas votre tour');
    if (choix === 'passe') {
      s.passes++;
      s.tour = suivant(joueur);
      if (s.passes === 4) {
        if (s.tourEnchere === 2) { s.etape = 'rien'; return { ok: true, rien: true }; }
        s.tourEnchere = 2; s.passes = 0;
      }
      return { ok: true };
    }
    if (COULEURS.indexOf(choix) < 0) return erreur('Couleur inconnue');
    if (s.tourEnchere === 1 && choix !== s.retournee.c) return erreur('Au premier tour, on prend à la couleur retournée');
    if (s.tourEnchere === 2 && choix === s.retournee.c) return erreur('Au deuxième tour, choisissez une autre couleur');
    s.atout = choix;
    s.preneur = joueur;
    // Distribution du reste : le preneur prend la retournée et 2 cartes, les autres 3.
    var r = s.reste;
    s.mains[joueur].push(r.pop());
    for (var j = 1; j <= 4; j++) {
      var qui = (s.donneur + j) % 4, n = qui === joueur ? 2 : 3;
      for (var k = 0; k < n; k++) s.mains[qui].push(r.pop());
    }
    s.reste = [];
    for (var q = 0; q < 4; q++) if (aBelote(s.mains[q], choix)) s.belote = q;
    s.etape = 'jeu';
    s.tour = suivant(s.donneur);
    return { ok: true };
  }
  function aBelote(main, atout) {
    var r = false, d = false;
    for (var i = 0; i < main.length; i++) {
      if (main[i].c !== atout) continue;
      if (main[i].v === 13) r = true;
      if (main[i].v === 12) d = true;
    }
    return r && d;
  }

  // ---------- Le jeu de la carte ----------

  // Qui gagne le pli en cours (ou fini) : le plus fort atout, sinon la plus forte carte de la couleur demandée.
  function maitreDuPli(pli, atout) {
    if (!pli.length) return -1;
    var demandee = pli[0].carte.c, best = 0;
    for (var i = 1; i < pli.length; i++) {
      var c = pli[i].carte, b = pli[best].carte;
      var fc = c.c === atout ? force(c, atout) : (c.c === demandee ? force(c, atout) : 0);
      var fb = b.c === atout ? force(b, atout) : (b.c === demandee ? force(b, atout) : 0);
      if (fc > fb) best = i;
    }
    return pli[best].joueur;
  }

  // Cartes que le joueur a le droit de jouer maintenant.
  function coupsPermis(s, joueur) {
    var main = s.mains[joueur], atout = s.atout, pli = s.pli;
    if (!pli.length) return main.slice();
    var demandee = pli[0].carte.c;
    var memes = main.filter(function (c) { return c.c === demandee; });
    var atouts = main.filter(function (c) { return c.c === atout; });
    var plusFortAtout = 0;
    for (var i = 0; i < pli.length; i++) if (pli[i].carte.c === atout) plusFortAtout = Math.max(plusFortAtout, force(pli[i].carte, atout));
    var audessus = function (liste) { return liste.filter(function (c) { return force(c, atout) > plusFortAtout; }); };
    if (demandee === atout) {
      if (!memes.length) return main.slice();
      var monter = audessus(memes);
      return monter.length ? monter : memes; // monter à l'atout quand on peut
    }
    if (memes.length) return memes;         // fournir
    var partenaireMaitre = equipe(maitreDuPli(pli, atout)) === equipe(joueur);
    if (partenaireMaitre || !atouts.length) return main.slice(); // partenaire maître : on joue ce qu'on veut
    var sur = audessus(atouts);
    if (plusFortAtout === 0) return atouts;  // couper
    if (sur.length) return sur;              // surcouper
    return atouts;                           // pas plus fort : un atout plus petit quand même (« pisser »), règle courante
  }

  function jouer(s, joueur, id) {
    if (s.etape !== 'jeu') return erreur(s.etape === 'enchere' ? 'On n’a pas fini de choisir l’atout' : 'La donne est finie');
    if (s.tour !== joueur) return erreur('Ce n’est pas votre tour');
    var main = s.mains[joueur], at = trouver(main, id);
    if (at < 0) return erreur('Cette carte n’est pas dans votre main');
    var permis = coupsPermis(s, joueur), ok = false;
    for (var i = 0; i < permis.length; i++) if (permis[i].id === id) ok = true;
    if (!ok) return erreur(pourquoi(s, joueur));
    var carte = main.splice(at, 1)[0], annonce = null;
    if (s.belote === joueur && carte.c === s.atout && (carte.v === 13 || carte.v === 12)) {
      s.beloteDite++;
      annonce = s.beloteDite === 1 ? 'Belote' : 'Rebelote';
    }
    s.pli.push({ joueur: joueur, carte: carte });
    var r = { ok: true, carte: carte, annonce: annonce };
    if (s.pli.length < 4) { s.tour = suivant(joueur); return r; }
    // Pli complet : ramassé par le maître, qui rejoue.
    var gagnant = maitreDuPli(s.pli, s.atout), pts = 0;
    for (var k = 0; k < 4; k++) pts += valeur(s.pli[k].carte, s.atout);
    s.plis.push({ cartes: s.pli, gagnant: gagnant });
    s.pli = [];
    if (s.plis.length === 8) pts += DIX_DE_DER;
    s.points[equipe(gagnant)] += pts;
    s.tour = gagnant;
    r.pli = { gagnant: gagnant, points: pts };
    if (s.plis.length === 8) { s.etape = 'fini'; s.resultat = compter(s); r.resultat = s.resultat; }
    return r;
  }
  // Une phrase simple pour dire pourquoi la carte est refusée.
  function pourquoi(s, joueur) {
    var demandee = s.pli[0].carte.c, main = s.mains[joueur];
    var a = function (coul) { return main.some(function (c) { return c.c === coul; }); };
    if (a(demandee)) return demandee === s.atout ? 'Il faut monter à l’atout' : 'Il faut jouer la couleur demandée';
    var permis = coupsPermis(s, joueur), atouts = main.filter(function (c) { return c.c === s.atout; });
    return permis.length < atouts.length ? 'Il faut couper avec un atout plus fort' : 'Il faut jouer de l’atout';
  }

  // Score de la donne. Le preneur doit faire plus que la défense (belote comprise), sinon « dedans » : 162 à la défense.
  function compter(s) {
    var pre = equipe(s.preneur), def = 1 - pre, pts = s.points.slice();
    var capot = -1;
    var plisPar = [0, 0];
    for (var i = 0; i < s.plis.length; i++) plisPar[equipe(s.plis[i].gagnant)]++;
    if (plisPar[0] === 8) capot = 0; else if (plisPar[1] === 8) capot = 1;
    if (capot >= 0) { pts[capot] = CAPOT; pts[1 - capot] = 0; }
    var bel = s.belote >= 0 ? equipe(s.belote) : -1;
    var avecBelote = pts.slice();
    if (bel >= 0) avecBelote[bel] += BELOTE;
    var reussi = avecBelote[pre] > avecBelote[def];
    var marque = avecBelote.slice();
    if (!reussi) { marque[def] = (capot === def ? CAPOT : 162) + (bel === def ? BELOTE : 0); marque[pre] = bel === pre ? BELOTE : 0; }
    return { preneur: s.preneur, reussi: reussi, capot: capot, belote: bel, plis: pts, marque: marque };
  }

  // ---------- L'ordinateur ----------
  // Honnête : il ne regarde que sa main, les cartes déjà jouées et le pli en cours.

  // Prend quand la couleur est forte dans sa main : valet ou 9 d'atout, et assez d'atouts ou d'as à côté.
  function forceMain(main, coul) {
    var f = 0, atouts = 0;
    for (var i = 0; i < main.length; i++) {
      var c = main[i];
      if (c.c === coul) { atouts++; f += c.v === 11 ? 4 : c.v === 9 ? 3 : c.v === 1 ? 2 : 1; }
      else if (c.v === 1) f += 1.5;
    }
    return { force: f, atouts: atouts };
  }
  function choisirEnchere(s) {
    var moi = s.tour, main = s.mains[moi].concat([s.retournee]);
    if (s.tourEnchere === 1) {
      var f = forceMain(main, s.retournee.c);
      return f.force >= 6 && f.atouts >= 3 ? s.retournee.c : 'passe';
    }
    var best = 'passe', bestF = 5.5;
    for (var i = 0; i < COULEURS.length; i++) {
      if (COULEURS[i] === s.retournee.c) continue;
      var g = forceMain(s.mains[moi], COULEURS[i]);
      if (g.atouts >= 3 && g.force > bestF) { best = COULEURS[i]; bestF = g.force; }
    }
    return best;
  }
  function ordiEnchere(s) { return encherir(s, s.tour, choisirEnchere(s)); }

  // Carte la plus forte de sa couleur encore en jeu ?
  function estMaitre(s, carte) {
    var jouees = {};
    for (var i = 0; i < s.plis.length; i++) for (var k = 0; k < 4; k++) jouees[s.plis[i].cartes[k].carte.id] = true;
    for (k = 0; k < s.pli.length; k++) jouees[s.pli[k].carte.id] = true;
    var tout = paquet();
    for (i = 0; i < tout.length; i++) {
      var c = tout[i];
      if (c.c !== carte.c || jouees[c.id] || c.id === carte.id) continue;
      if (trouver(s.mains[s.tour], c.id) >= 0) continue; // dans sa propre main : ne menace pas
      if (force(c, s.atout) > force(carte, s.atout)) return false;
    }
    return true;
  }
  function plusFaible(liste, atout) {
    return liste.slice().sort(function (a, b) { return (valeur(a, atout) - valeur(b, atout)) || (force(a, atout) - force(b, atout)); })[0];
  }
  function plusChere(liste, atout) {
    return liste.slice().sort(function (a, b) { return (valeur(b, atout) - valeur(a, atout)) || (force(a, atout) - force(b, atout)); })[0];
  }

  function choisirCarte(s) {
    var moi = s.tour, atout = s.atout, permis = coupsPermis(s, moi);
    if (permis.length === 1) return permis[0];
    if (!s.pli.length) {
      // Entame : l'équipe du preneur tire les atouts ; sinon une carte maîtresse ; sinon la plus petite.
      var atouts = permis.filter(function (c) { return c.c === atout; });
      if (equipe(moi) === equipe(s.preneur) && atouts.length) {
        var fort = atouts.slice().sort(function (a, b) { return force(b, atout) - force(a, atout); })[0];
        if (estMaitre(s, fort)) return fort;
      }
      var maitres = permis.filter(function (c) { return c.c !== atout && estMaitre(s, c); });
      if (maitres.length) return plusChere(maitres, atout);
      var autres = permis.filter(function (c) { return c.c !== atout; });
      return plusFaible(autres.length ? autres : permis, atout);
    }
    var partenaire = equipe(maitreDuPli(s.pli, atout)) === equipe(moi);
    var dernier = s.pli.length === 3;
    var gagnantes = permis.filter(function (c) {
      var essai = s.pli.concat([{ joueur: moi, carte: c }]);
      return maitreDuPli(essai, atout) === moi;
    });
    if (partenaire) {
      // Le partenaire est maître : on lui donne des points s'il est sûr de gagner, sinon on garde.
      var sur = dernier || estMaitre(s, s.pli.filter(function (p) { return p.joueur === maitreDuPli(s.pli, atout); })[0].carte);
      var horsAtout = permis.filter(function (c) { return c.c !== atout; });
      if (sur && horsAtout.length) return plusChere(horsAtout, atout);
      return plusFaible(permis, atout);
    }
    if (gagnantes.length) {
      // Gagner le moins cher possible (au dernier, avec la plus chère : le pli est sûr).
      if (dernier) return plusChere(gagnantes, atout);
      return gagnantes.slice().sort(function (a, b) { return force(a, atout) - force(b, atout); })[0];
    }
    return plusFaible(permis, atout);
  }
  /*
   * Niveau Classique : les deux adversaires jouent comme des débutants. Ils entament au petit bonheur, ne retiennent pas
   * les cartes tombées et ne donnent pas de points à leur partenaire ; ils respectent les règles et ne trichent pas.
   * Le partenaire de Mamie, lui, joue toujours de son mieux.
   */
  function choisirFacile(s, hasard) {
    var moi = s.tour, atout = s.atout, permis = coupsPermis(s, moi);
    if (!s.pli.length) return permis[Math.floor((hasard || Math.random)() * permis.length)];
    var gagnantes = equipe(maitreDuPli(s.pli, atout)) === equipe(moi) ? [] : permis.filter(function (c) {
      return maitreDuPli(s.pli.concat([{ joueur: moi, carte: c }]), atout) === moi;
    });
    if (gagnantes.length) return gagnantes.slice().sort(function (a, b) { return force(b, atout) - force(a, atout); })[0];
    return plusFaible(permis, atout);
  }
  function ordiJoue(s, facile, hasard) {
    if (s.etape === 'enchere') return ordiEnchere(s);
    if (s.etape !== 'jeu') return erreur('La donne est finie');
    return jouer(s, s.tour, (facile && equipe(s.tour) === 1 ? choisirFacile(s, hasard) : choisirCarte(s)).id);
  }

  // Pour l'écran : la main rangée par couleur (atout en premier), puis par force.
  function trierMain(main, atout) {
    var ordre = { P: 1, C: 2, T: 3, K: 4 };
    return main.slice().sort(function (a, b) {
      var oa = a.c === atout ? 0 : ordre[a.c], ob = b.c === atout ? 0 : ordre[b.c];
      return oa - ob || force(b, atout) - force(a, atout);
    });
  }

  var api = {
    paquet: paquet, nouvelleDonne: nouvelleDonne, encherir: encherir, coupsPermis: coupsPermis, jouer: jouer,
    maitreDuPli: maitreDuPli, ordiJoue: ordiJoue, ordiEnchere: ordiEnchere, choisirEnchere: choisirEnchere, choisirFacile: choisirFacile, choisirCarte: choisirCarte,
    trierMain: trierMain, valeur: valeur, equipe: equipe
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.PapoteBelote = api;
})(this);
