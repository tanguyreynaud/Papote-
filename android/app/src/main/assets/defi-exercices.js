/*
 * Exercices du « Défi du jour » (24/12) : fabriqués par la tablette, sans internet. Rien ici ne touche à l'écran
 * (dessins : defi-dessins.js, écrans : defi.js), pour que les réponses soient vérifiées sur des années par
 * android/tests/defi.test.js.
 * Six genres (mémoire, calcul, mots, logique, observation, culture), quatre par jour ; jamais la même famille deux jours
 * de suite. Le même jour donne toujours les mêmes exercices. Les exercices d'un seul toucher ont plusieurs manches (m).
 * Règles : un adulte joue. Jamais rien qui ressemble à un test de médecin (mots à répéter, date du jour, horloge à
 * dessiner, compter à rebours) ni à un devoir d'école, aucune promesse de santé.
 * Écrit comme jeux.js (ES5).
 */
(function () {
  'use strict';

  // ---------- Hasard qui se rejoue ----------

  function Hasard(graine) {
    var a = graine | 0;
    function r() { // mulberry32
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    r.entre = function (x, y) { return x + Math.floor(r() * (y - x + 1)); };
    r.un = function (l) { return l[Math.floor(r() * l.length)]; };
    r.melange = function (l) {
      l = l.slice();
      for (var i = l.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = l[i]; l[i] = l[j]; l[j] = t; }
      return l;
    };
    r.pris = function (l, n) { return r.melange(l).slice(0, n); };
    return r;
  }
  // Le n-ième d'une longue liste, mélangée toujours pareil : rien ne revient avant la fin de la liste.
  function tour(liste, n, sel) { return Hasard(7919 + sel).melange(liste)[((n % liste.length) + liste.length) % liste.length]; }

  function euros(c) { return Math.floor(c / 100) + ',' + ('0' + c % 100).slice(-2) + ' €'; }
  function heure(m) { m = (m + 1440) % 1440; return Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + ('0' + m % 60).slice(-2) : ''); }
  function duree(m) { return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + ('0' + m % 60).slice(-2) : ''); }
  function voyelle(m) { return /^[aeiouyhàâéèêîôûœ]/i.test(m); }
  // Des réponses proches, dans l'ordre : on ne devine pas la bonne à sa place.
  function proches(r, bonne, ecarts, n, dit, mini) {
    // La bonne est aussi souvent en haut, au milieu ou en bas : son rang est tiré d'abord.
    var e = r.melange(ecarts).filter(function (x) { return bonne + x >= mini; });
    var bas = e.filter(function (x) { return x < 0; }), haut = e.filter(function (x) { return x > 0; });
    var sous = Math.max(n - 1 - haut.length, Math.min(bas.length, r.entre(0, n - 1)));
    var l = [0].concat(bas.slice(0, sous), haut.slice(0, n - 1 - sous)).map(function (x) { return bonne + x; });
    l.sort(function (a, b) { return a - b; });
    return { choix: l.map(dit), bonne: l.indexOf(bonne) };
  }

  var FEMMES = ['Jeanne', 'Colette', 'Simone', 'Odette', 'Marie', 'Lucie', 'Nicole', 'Hélène', 'Denise', 'Rose', 'Annie', 'Louise', 'Sylvie', 'Irène'];
  var HOMMES = ['Paul', 'Henri', 'Lucien', 'Robert', 'Louis', 'Marcel', 'André', 'Jean', 'Michel', 'Pierre', 'Roger', 'Georges', 'Alain', 'René'];
  function gens(r, n) {
    var f = r.pris(FEMMES, Math.ceil(n / 2)), h = r.pris(HOMMES, Math.floor(n / 2));
    return r.melange(f.concat(h));
  }
  function femme(p) { return FEMMES.indexOf(p) >= 0; }

  // ---------- Mémoire ----------

  function table(r, niv, n, m) {
    // Les mêmes convives pour toutes les manches, une autre place à chaque question ; jamais le même face-à-face retourné.
    var cote = niv ? 4 : 3, g = gens(r, cote * 2), deja = [], milieu = r.entre(0, 2), d;
    for (var i = 0; i <= m; i++) { do { d = place(r, niv, g, cote, i === milieu); } while (deja.indexOf(d.place) >= 0); deja.push(d.place); if (d.voit.length === 1) deja.push(d.voit[0]); }
    return d;
  }
  function place(r, niv, g, cote, milieu) {
    // Classique : deux « en face » (jamais les places du milieu) et un « entre ».
    var x = niv ? r.entre(0, cote - 1) : r.un([0, 2]), rang = r.entre(0, 1), d = { places: g, cote: cote }, bonne;
    var genre = niv === 0 ? (milieu ? 'entre' : 'face') : r.un(['face', 'entre']);
    if (genre === 'entre') {
      x = r.entre(1, cote - 2);
      d.voit = [rang * cote + x - 1, rang * cote + x + 1];
      bonne = rang * cote + x;
      d.question = 'Qui est entre ' + g[d.voit[0]] + ' et ' + g[d.voit[1]] + ' ?';
    } else {
      d.voit = [rang * cote + x];
      bonne = (1 - rang) * cote + x;
      d.question = 'Qui est en face ' + (voyelle(g[d.voit[0]]) ? 'd’' : 'de ') + g[d.voit[0]] + ' ?';
    }
    // À « Expert », les voisins de table déjà connus ne sont plus montrés.
    d.cache = niv === 2;
    var autres = r.pris(g.filter(function (p, i) { return i !== bonne && d.voit.indexOf(i) < 0; }), niv ? 3 : 2);
    d.choix = r.melange(autres.concat(g[bonne]));
    d.bonne = d.choix.indexOf(g[bonne]);
    d.place = bonne;
    return d;
  }

  var COMMANDES = ['un café crème', 'un thé à la menthe', 'un chocolat chaud', 'un jus d’orange', 'une limonade', 'un cidre', 'une part de tarte', 'une crêpe', 'un croissant', 'une glace vanille', 'un sirop de menthe', 'une tisane', 'une gaufre', 'un jus de pomme', 'un éclair', 'une citronnade'];
  function commande(r, niv, passage, m) {
    var n = 4 + niv, g = gens(r, n), c = r.pris(COMMANDES, n), i = r.melange([0, 1, 2, 3, 4, 5].slice(0, n))[m], d = { gens: g, plats: c, qui: i };
    for (var saut = 0; saut < m * 9; saut++) r();
    var pourQui = r() < 0.5, source = pourQui ? g : c, reste = [];
    for (var k = 0; k < n; k++) if (k !== i) reste.push(source[k]);
    d.question = pourQui ? 'Pour qui est ' + c[i].replace(/^un /, 'le ').replace(/^une /, 'la ').replace(/^le éclair/, 'l’éclair') + ' ?' : 'Qu’a commandé ' + g[i] + ' ?';
    d.choix = r.melange(r.pris(reste, niv ? 3 : 2).concat(source[i]));
    d.bonne = d.choix.indexOf(source[i]);
    return d;
  }

  // Une main de cartes ; pendant que le dos est tourné, une carte est remplacée. v : 1 (as) à 13 (roi), c : P C K T.
  function main(r, niv) {
    var n = 5 + niv, paquet = [];
    ['P', 'C', 'K', 'T'].forEach(function (c) { for (var v = 1; v <= 13; v++) paquet.push({ v: v, c: c }); });
    paquet = r.melange(paquet);
    var avant = paquet.slice(0, n), i = r.entre(0, n - 1), v = avant[i], neuve = null;
    var rouge = function (c) { return c === 'C' || c === 'K'; };
    for (var k = n; k < 52 && !neuve; k++) {
      var p = paquet[k];
      // Classique : tout change. Relevé : la même couleur, noire ou rouge. Expert : la même enseigne, une valeur voisine.
      if (p.v === v.v) continue;
      if (niv === 0 ? rouge(p.c) !== rouge(v.c) : niv === 1 ? rouge(p.c) === rouge(v.c) : p.c === v.c && Math.abs(p.v - v.v) <= 5) neuve = p;
    }
    if (!neuve) return main(r, niv);
    var apres = avant.slice(); apres[i] = neuve;
    return { avant: avant, apres: apres, bonne: i, question: 'Quelle carte a changé ?' };
  }

  // ---------- Calcul de tous les jours ----------

  var CARTE = [['café', 'cafés', 180], ['café crème', 'cafés crème', 290], ['chocolat chaud', 'chocolats chauds', 390], ['thé', 'thés', 320], ['limonade', 'limonades', 350], ['jus d’orange', 'jus d’orange', 420], ['part de tarte', 'parts de tarte', 450], ['crêpe au sucre', 'crêpes au sucre', 380], ['croque-monsieur', 'croque-monsieur', 750], ['salade verte', 'salades vertes', 460], ['glace', 'glaces', 550], ['croissant', 'croissants', 140]];
  function addition(r, niv) {
    var l = r.pris(CARTE, niv ? 4 : 3), total = 0, lignes = [];
    for (var i = 0; i < l.length; i++) {
      var q = r.entre(1, niv ? 3 : 2), u = l[i][2] + 10 * r.entre(-2, 3);
      total += q * u;
      // Relevé et Expert : le prix d'un seul, à multiplier de tête.
      lignes.push({ nom: q + ' ' + l[i][q > 1 ? 1 : 0], prix: euros(niv && q > 1 ? u : q * u) + (niv && q > 1 ? ' pièce' : ''), somme: q * u });
    }
    var d = { lignes: lignes, total: total }, p;
    if (niv === 2) {
      var n = r.un([2, 3, 4]);
      if (total % (n * 5)) return addition(r, niv);
      p = proches(r, total / n, [-150, -100, -50, 50, 100, 150], 3, euros, 100);
      d.question = 'On partage à ' + ['', '', 'deux', 'trois', 'quatre'][n] + '. Combien chacun ?'; d.parts = n;
    } else {
      var billet = total < 2000 ? 2000 : 5000;
      if (total > 4900 || billet - total < 50) return addition(r, niv);
      p = proches(r, billet - total, [-1000, -200, -100, -50, 50, 100, 200, 1000].filter(function (e) { return Math.abs(e) < 1000 || niv; }), 3, euros, 10);
      d.billet = billet; d.question = 'Combien vous rend-on ?';
    }
    d.choix = p.choix; d.bonne = p.bonne;
    d.info = 'Total : ' + euros(total);
    return d;
  }

  // Le porte-monnaie : poser exactement la somme.
  var PIECES = [1000, 500, 200, 100, 50, 20, 10, 5];
  // Ce qu'on achète, et entre quels prix c'est vraisemblable.
  var ACHATS = [['La boulangerie', 250, 1500], ['Un magazine', 250, 900], ['Un carnet', 250, 900], ['Le glacier', 300, 1500], ['Un pot de miel', 400, 1200], ['La papeterie', 250, 1500], ['Le marché', 600, 9999], ['Un livre', 600, 3000], ['Le fromager', 500, 4000], ['Un bouquet', 900, 5000], ['Le fleuriste', 900, 5000], ['Le poissonnier', 900, 9999], ['La pharmacie', 300, 3000], ['La librairie', 700, 9999]];
  function appoint(r, niv) {
    var n = [8, 10, 12][niv], garde = [4, 5, 6][niv], sorte = niv ? PIECES : PIECES.slice(1, 7), l = [], i;
    for (i = 0; i < n; i++) l.push(r.un(sorte));
    var ordre = [], sol = [], prix = 0;
    for (i = 0; i < n; i++) ordre.push(i);
    sol = r.pris(ordre, garde);
    for (i = 0; i < garde; i++) prix += l[sol[i]];
    var gros = 0, tout = 0;
    for (i = 0; i < n; i++) { tout += l[i]; gros = Math.max(gros, l[i]); }
    // Ni une seule pièce qui suffit, ni presque tout le porte-monnaie.
    if (l.indexOf(prix) >= 0 || prix > tout * 0.8 || prix < 250) return appoint(r, niv);
    var tri = ordre.slice().sort(function (a, b) { return l[b] - l[a]; });
    return { pieces: tri.map(function (k) { return l[k]; }), solution: sol.map(function (k) { return tri.indexOf(k); }).sort(function (a, b) { return a - b; }), prix: prix, compte: niv < 2, quoi: r.un(ACHATS.filter(function (a) { return prix >= a[1] && prix <= a[2]; }))[0] };
  }

  var PRODUITS = [['le fromage', 1200], ['le café', 1400], ['la confiture', 800], ['les cerises', 700], ['le miel', 1300], ['les fraises', 900], ['le chocolat', 1500], ['les noix', 1000], ['le beurre', 1000], ['le jambon', 1600], ['les olives', 1100], ['les amandes', 1500], ['les pruneaux', 900], ['le raisin', 500], ['les clémentines', 400], ['le saucisson', 1900], ['les tomates', 450]];
  // Des poids qui se comparent de tête : le double, la moitié, le triple.
  var POIDS = [[250, 500, 1000, 2000], [200, 400, 800, 1000], [250, 500, 750, 1500]], CHERTE = [0, 1.25, 1.6, 1.9];
  function affaire(r, niv, passage, m) {
    var p = tour(PRODUITS, passage * 3 + m, 5), n = niv === 2 ? 4 : 3, poids = r.pris(niv ? r.un(POIDS) : [250, 500, 1000, 2000], n);
    var ecart = [0.15, 0.1, 0.07][niv], l = [], kilo = p[1] * (0.9 + r() * 0.2);
    var rangs = []; for (var i = 0; i < n; i++) rangs.push(i);
    rangs = r.melange(rangs);
    for (i = 0; i < n; i++) {
      var prix = Math.round(kilo * (1 + ecart * CHERTE[rangs[i]]) * poids[i] / 1000 / 10) * 10;
      l.push({ poids: poids[i], prix: prix, kilo: Math.round(prix * 1000 / poids[i]) });
    }
    var tri = l.slice().sort(function (a, b) { return a.kilo - b.kilo; });
    if (tri[1].kilo < tri[0].kilo * (1 + ecart)) return affaire(r, niv, passage, m);
    // Le gros paquet n'est pas toujours la bonne affaire, le prix le plus bas non plus.
    return { produit: p[0], lots: l.map(function (x) { return { poids: x.poids < 1000 ? x.poids + ' g' : (x.poids / 1000 + ' kg').replace('.', ','), prix: euros(x.prix), kilo: euros(x.kilo) + ' le kilo', g: x.poids, c: x.prix }; }), bonne: l.indexOf(tri[0]), question: 'Où ' + (/^les/.test(p[0]) ? 'sont' : 'est') + ' ' + p[0] + ' au meilleur prix ?' };
  }

  var HORAIRES = [
    ['Le train part à', 'Le trajet dure', 'À quelle heure arrive-t-on ?', 420, 1080, 65, 260],
    ['Le rôti est au four à', 'Il cuit pendant', 'À quelle heure est-il prêt ?', 630, 690, 45, 110],
    ['Le film commence à', 'Il dure', 'À quelle heure finit-il ?', 840, 1240, 85, 165],
    ['Le match commence à', 'Il dure', 'À quelle heure finit-il ?', 860, 1260, 95, 125],
    ['On prend la route à', 'Il faut rouler', 'À quelle heure arrive-t-on ?', 480, 960, 75, 290],
    ['La sieste commence à', 'Elle dure', 'À quelle heure se lève-t-on ?', 780, 890, 40, 95],
    ['La promenade démarre à', 'Elle dure', 'À quelle heure rentre-t-on ?', 545, 900, 50, 190],
    ['Le bateau part à', 'La traversée dure', 'À quelle heure arrive-t-on ?', 480, 1000, 70, 230],
    ['Le concert commence à', 'Il dure', 'À quelle heure finit-il ?', 1140, 1245, 80, 150],
    ['La lessive démarre à', 'Elle dure', 'À quelle heure est-elle finie ?', 520, 1000, 65, 155],
    ['La belote commence à', 'Elle dure', 'À quelle heure finit-elle ?', 840, 930, 65, 160]
  ];
  var DEPARTS = [
    ['Le train est à', 'Il faut pour aller à la gare', 'À quelle heure partir de la maison ?', 500, 1080, 25, 95],
    ['On déjeune à', 'Le gratin cuit pendant', 'À quelle heure le mettre au four ?', 735, 780, 50, 110],
    ['Il faut être à l’aéroport à', 'Le taxi met', 'À quelle heure partir de la maison ?', 660, 1100, 45, 130],
    ['Les invités arrivent à', 'Le rôti cuit pendant', 'À quelle heure le mettre au four ?', 1140, 1200, 65, 130],
    ['Le spectacle commence à', 'Il faut pour s’y rendre', 'À quelle heure partir ?', 1140, 1230, 35, 95],
    ['On dîne à', 'Le pot-au-feu cuit pendant', 'À quelle heure le mettre au feu ?', 1155, 1215, 125, 215],
    ['Le goûter est à', 'Le cake cuit pendant', 'À quelle heure le mettre au four ?', 945, 1000, 40, 75],
    ['Le mariage est à', 'Il faut rouler', 'À quelle heure partir ?', 840, 960, 70, 200],
    ['Le ferry est à', 'Il faut pour aller au port', 'À quelle heure partir ?', 540, 1020, 35, 100],
    ['On pique-nique à', 'Il faut marcher', 'À quelle heure partir ?', 720, 780, 50, 130]
  ];
  function horaire(r, niv, passage, m) {
    // Classique : la troisième remonte le temps, en heures et demi-heures.
    var envers = niv === 2 || (niv === 1 ? r() < 0.5 : m === 2), h = tour(envers ? DEPARTS : HORAIRES, passage * 3 + m, 3), pas = niv ? 5 : envers ? 30 : 15;
    var t = Math.round(r.entre(h[3], h[4]) / pas) * pas, long = Math.round(r.entre(h[5], h[6]) / pas) * pas, d = { lignes: [[h[0], heure(t)], [h[1], duree(long)]] }, fin = envers ? t - long : t + long;
    // Il faut passer une heure ronde, sinon rien à calculer.
    if (Math.floor(t / 60) === Math.floor(fin / 60) || long % 60 === 0) return horaire(r, niv, passage, m);
    if (niv === 2) { var marge = r.un([10, 15, 20]); d.lignes.push([/cuit/.test(h[1]) ? 'Il repose' : 'On veut être en avance de', duree(marge)]); fin -= marge; }
    else if (niv === 1 && !envers && h[0] === 'Le train part à') { var retard = r.un([10, 15, 25]); d.lignes.push(['Il a du retard', retard + ' min']); fin += retard; }
    var p = proches(r, fin, niv === 0 ? [-60, -30, 30, 60] : [-60, -20, -10, 10, 20, 40, 60], 3, heure, 0);
    d.question = h[2]; d.choix = p.choix; d.bonne = p.bonne; d.resultat = fin;
    return d;
  }

  // ---------- Mots ----------

  function mots() { return window.PapoteDefiMots; }
  function majuscules(m) {
    return m.toUpperCase().replace(/Œ/g, 'OE').replace(/[ÀÂÄ]/g, 'A').replace(/[ÉÈÊË]/g, 'E').replace(/[ÎÏ]/g, 'I').replace(/[ÔÖ]/g, 'O').replace(/[ÛÙÜ]/g, 'U').replace(/Ç/g, 'C').replace(/[^A-Z]/g, '');
  }
  // Mélange qui ne laisse pas le mot à moitié lisible.
  function brouiller(r, l, mot) {
    for (var e = 0; e < 60; e++) {
      var t = r.melange(l), pareil = 0;
      for (var i = 0; i < mot.length; i++) if (t[i] === mot[i]) pareil++;
      if (pareil <= Math.max(1, mot.length / 5) && t.slice(0, 2).join('') !== mot.slice(0, 2)) return t;
    }
    return t;
  }
  var piles = null;
  function lettres(r, niv, n, manche) {
    if (!piles) {
      piles = [[], [], []];
      mots().lettres.forEach(function (t) {
        var p = t.split('|');
        for (var i = 1; i < p.length; i++) {
          var l = majuscules(p[i]).length, m = [p[0], p[i]];
          if (l <= 7) piles[0].push(m);
          if (l >= 7 && l <= 9) piles[1].push(m);
          if (l >= 9) piles[2].push(m);
        }
      });
      // Trois thèmes différents dans la même partie.
      piles = piles.map(function (l) {
        l = Hasard(7930).melange(l); l = l.slice(0, l.length - l.length % 3);
        for (var i = 0; i < l.length; i++) for (var j = i; j < l.length; j++) {
          if (l.slice(i - i % 3, i).some(function (x) { return x[0] === l[j][0]; })) continue;
          var t = l[i]; l[i] = l[j]; l[j] = t; break;
        }
        return l;
      });
    }
    var m = piles[niv][(n * 3 + manche) % piles[niv].length], mot = majuscules(m[1]);
    return { theme: m[0], reponse: m[1], mot: mot, tirage: brouiller(r, mot.split(''), mot) };
  }

  // D'autres devinettes à chaque niveau : changer de niveau ne montre pas les mêmes.
  function commun(r, niv, n, manche) {
    var p = tour(mots().communs, n * 3 + manche + niv * 42, 23).split('|'), d = { expressions: p.slice(1), reponse: p[0], question: 'Quel mot va partout ?' };
    if (niv === 0) {
      // Chacune va dans une des trois expressions, une seule dans les trois.
      var pris = mots().pieges.filter(function (t) { return t.split(' ')[0] === p[0]; })[0].split(' ').slice(1);
      d.choix = r.melange(pris.concat(p[0]));
      d.bonne = d.choix.indexOf(p[0]);
      return d;
    }
    d.mot = majuscules(p[0]);
    var l = d.mot.split('');
    for (var k = 0; k < (niv === 2 ? 4 : 2); k++) l.push(r.un('AEIOLNRSTUMPCD'.split('')));
    d.tirage = brouiller(r, l, d.mot);
    return d;
  }

  // Mot par mot. Classique : une phrase de huit mots au plus ; ensuite, des mots d'une autre phrase s'y glissent.
  function phrase(r, niv, n, manche) {
    n = n * 2 + manche;
    var l = mots().phrases.map(function (p) { return p.replace(/\//g, ' ').split(' '); });
    if (!niv) l = l.filter(function (p) { return p.length <= 8; });
    var p = tour(l, n, 37), t;
    var trop = r.pris(tour(l, n + 41, 37).filter(function (x) { return p.indexOf(x) < 0; }), [0, 2, 3][niv]);
    do { t = r.melange(p.concat(trop)); } while (t.slice(0, 2).join(' ') === p.slice(0, 2).join(' '));
    return { phrase: p, tirage: t };
  }

  // Mots croisés : cinq à sept mots qui se croisent, chacun avec ses lettres à remettre. Une réserve de mots par passage :
  // rien ne revient avant la fin de la liste.
  var LARGE = 8, HAUT = 7, RESERVE = 13;
  function croises(r, niv, n) {
    var tous = Hasard(7950).melange(culture().croises), tours = Math.floor(tous.length / RESERVE), k = (n % tours) * RESERVE, mieux = [];
    var l = tous.slice(k, k + RESERVE).map(function (t) { return t.split('|'); }).filter(function (t) { return t[0].length <= LARGE; }), but = 5 + niv;
    for (var essai = 0; essai < 400 && mieux.length < but; essai++) {
      var g = {}, pris = [], ordre = r.melange(l);
      for (var i = 0; i < ordre.length && pris.length < but; i++) {
        // Jamais deux mots dont l'un donne l'autre (« le trésor de l'huître » avec HUITRE).
        if (pris.some(function (q) { return cite(q, ordre[i]) || cite({ mot: ordre[i][0], def: ordre[i][1] }, [q.mot]); })) continue;
        var p = i ? croiser(r, g, pris, ordre[i][0]) : { x: 0, y: 0, bas: false };
        if (!p) continue;
        p.mot = ordre[i][0]; p.def = niv < 2 ? ordre[i][1] : ordre[i][1].replace(/ \([^)]*\)$/, ''); pris.push(p);
        for (var c = 0; c < p.mot.length; c++) g[(p.x + (p.bas ? 0 : c)) + ',' + (p.y + (p.bas ? c : 0))] = p.mot.charAt(c);
      }
      if (pris.length > mieux.length) mieux = pris;
    }
    var b = bornes(mieux);
    mieux.forEach(function (p) { p.x -= b.x0; p.y -= b.y0; });
    mieux.sort(function (p, q) { return p.y - q.y || p.x - q.x; });
    mieux.forEach(function (p) {
      // tirage : rangs des lettres du mot, puis des lettres en trop, sauf au Classique (Tanguy, 29/12).
      var rangs = [], trop = [];
      for (var c = 0; c < p.mot.length; c++) rangs.push(c);
      for (c = 0; c < [0, 2, 3][niv]; c++) { trop.push(r.un('AEIOLNRSTU'.split(''))); rangs.push(p.mot.length + c); }
      p.lettres = p.mot.split('').concat(trop); p.tirage = r.melange(rangs);
    });
    return { mots: mieux, large: b.x1 - b.x0 + 1, haut: b.y1 - b.y0 + 1 };
  }
  function cite(p, autre) {
    return p.def.split(/[^A-Za-zÀ-ÿœŒ]+/).some(function (m) { m = majuscules(m); return m === autre[0] || m === autre[0] + 'S'; });
  }
  function bornes(l) {
    var b = { x0: 0, y0: 0, x1: 0, y1: 0 };
    l.forEach(function (p, i) {
      var x1 = p.x + (p.bas ? 0 : p.mot.length - 1), y1 = p.y + (p.bas ? p.mot.length - 1 : 0);
      if (!i) b = { x0: p.x, y0: p.y, x1: x1, y1: y1 };
      b.x0 = Math.min(b.x0, p.x); b.y0 = Math.min(b.y0, p.y); b.x1 = Math.max(b.x1, x1); b.y1 = Math.max(b.y1, y1);
    });
    return b;
  }
  // Une place où le mot en croise au moins un, sans en toucher un autre par le côté.
  function croiser(r, g, pris, mot) {
    var bons = [];
    pris.forEach(function (q) {
      for (var a = 0; a < q.mot.length; a++) for (var c = 0; c < mot.length; c++) if (q.mot.charAt(a) === mot.charAt(c)) {
        var p = q.bas ? { x: q.x - c, y: q.y + a, bas: false, mot: mot } : { x: q.x + a, y: q.y - c, bas: true, mot: mot };
        if (libre(g, p)) { var b = bornes(pris.concat(p)); if (b.x1 - b.x0 < LARGE && b.y1 - b.y0 < HAUT) bons.push(p); }
      }
    });
    return bons.length ? r.un(bons) : null;
  }
  function libre(g, p) {
    var dx = p.bas ? 0 : 1, dy = p.bas ? 1 : 0, n = p.mot.length;
    function a(k, cote) { return g[(p.x + dx * k + dy * cote) + ',' + (p.y + dy * k + dx * cote)]; }
    if (a(-1, 0) || a(n, 0)) return false;
    for (var k = 0; k < n; k++) { if (a(k, 0)) { if (a(k, 0) !== p.mot.charAt(k)) return false; } else if (a(k, 1) || a(k, -1)) return false; }
    return true;
  }

  // ---------- Culture ----------

  function culture() { return window.PapoteDefiCulture; }
  // La part du passage n dans une liste mélangée : tout est vu avant qu'un élément ne revienne.
  function part(liste, n, taille, sel) {
    var parts = Math.floor(liste.length / taille), k = (n % parts) * taille;
    return Hasard(7919 + sel).melange(liste).slice(k, k + taille);
  }

  // Des événements à remettre dans l'ordre ; les années se montrent à la fin.
  function dates(r, niv, n) {
    var ecart = [8, 5, 2][niv], but = niv ? 5 : 4, l;
    for (var essai = 0; ; essai++) {
      if (essai === 60) { ecart--; essai = 0; }
      l = [];
      // Quand la même part revient, des mois plus tard, d'abord les événements pas encore vus.
      var liste = part(culture().dates, n, 13, 53), deja = Math.floor(n / Math.floor(culture().dates.length / 13)) * but % 13;
      liste = Hasard(7940 + n % Math.floor(culture().dates.length / 13)).melange(liste);
      if (essai) liste = r.melange(liste.slice(deja).concat(liste.slice(0, deja)).slice(0, 7 + essai % 7)); else liste = liste.slice(deja).concat(liste.slice(0, deja));
      liste.forEach(function (t) {
        var i = t.indexOf('|'), a = +t.slice(0, i);
        if (l.length < but && l.every(function (x) { return Math.abs(x.an - a) >= ecart; })) l.push({ an: a, t: t.slice(i + 1) });
      });
      if (l.length === but) break;
    }
    var ordre = l.slice().sort(function (a, b) { return a.an - b.an; }), t;
    do { t = r.melange(l); } while (t[0] === ordre[0] && t[1] === ordre[1]);
    return { tirage: t.map(function (x) { return x.t; }), ordre: ordre.map(function (x) { return x.t; }), ans: ordre.map(function (x) { return String(x.an); }) };
  }

  function duos(r, niv, n) {
    var t = tour(culture().duos, n, 61), l = r.pris([t.l.slice(0, 9), t.l, t.l.slice(-10)][niv], 4 + niv).map(function (x) { return x.split('|'); }), d;
    d = { nom: t.nom, gauche: l.map(function (x) { return x[0]; }), ordre: l.map(function (x) { return x[1]; }) };
    do { d.tirage = r.melange(d.ordre); } while (d.tirage[0] === d.ordre[0] || d.tirage[1] === d.ordre[1]);
    return d;
  }

  function intrus(r, niv, n, m) {
    var c = culture().intrus, l = niv === 0 ? c.doux : niv === 2 ? c.corses : m === 1 ? c.doux : c.corses, p = tour(l, n * 3 + m, 67).split('|');
    var d = { choix: r.melange(p.slice(0, 4)), question: 'Quel est l’intrus ?', reponse: p[3], raison: p[4] };
    d.bonne = d.choix.indexOf(p[3]);
    return d;
  }

  // ---------- Logique ----------

  function permutations(n) {
    var out = [];
    (function va(p) {
      if (p.length === n) { out.push(p); return; }
      for (var i = 0; i < n; i++) if (p.indexOf(i) < 0) va(p.concat(i));
    })([]);
    return out;
  }
  // indices possibles : { t: texte, ok: function (place) }, place[personne] = rang. Garde le moins d'indices possible
  // pour une seule solution, et aucun de trop.
  function enquete(r, n, possibles, combien) {
    var toutes = permutations(n), pris = [], restent = toutes;
    for (var i = 0; i < possibles.length && restent.length > 1; i++) {
      var suite = restent.filter(possibles[i].ok);
      if (suite.length < restent.length) { pris.push(possibles[i]); restent = suite; }
    }
    if (restent.length !== 1) return null;
    for (i = pris.length - 1; i >= 0; i--) {
      var sans = pris.slice(0, i).concat(pris.slice(i + 1));
      if (toutes.filter(function (p) { return sans.every(function (x) { return x.ok(p); }); }).length === 1) pris = sans;
    }
    return pris.length >= combien[0] && pris.length <= combien[1] ? pris : null;
  }

  function voisins(r, niv) {
    var n = niv === 2 ? 5 : 4, g = gens(r, n), couleurs = r.pris(['bleue', 'rouge', 'verte', 'jaune', 'blanche'], n), place = r.melange([0, 1, 2, 3, 4].slice(0, n));
    var l = [];
    function dit(t, ok, genre) { if (ok(place)) l.push({ t: t, ok: ok, genre: genre }); }
    for (var a = 0; a < n; a++) (function (a) {
      var A = g[a];
      if (niv === 0) dit(A + ' habite la maison ' + couleurs[place[a]] + '.', function (p) { return p[a] === place[a]; }, 'direct');
      dit(A + ' habite au bout de la rue.', function (p) { return p[a] === 0 || p[a] === n - 1; }, 'bout');
      for (var c = 0; c < n; c++) (function (c) {
        dit(A + ' n’habite pas la maison ' + couleurs[c] + '.', function (p) { return p[a] !== c; }, 'non');
        dit(A + ' habite à côté de la maison ' + couleurs[c] + '.', function (p) { return Math.abs(p[a] - c) === 1; }, 'cote');
      })(c);
      for (var b = a + 1; b < n; b++) (function (b) {
        var mot = femme(A) && femme(g[b]) ? 'voisines' : 'voisins';
        dit(A + ' et ' + g[b] + ' sont ' + mot + '.', function (p) { return Math.abs(p[a] - p[b]) === 1; }, 'voisins');
        dit(A + ' et ' + g[b] + ' ne sont pas ' + mot + '.', function (p) { return Math.abs(p[a] - p[b]) !== 1; }, 'loin');
        for (var c = 0; c < n; c++) if (c !== a && c !== b) (function (c) {
          dit(g[c] + ' habite entre ' + A + ' et ' + g[b] + '.', function (p) { return Math.abs(p[a] - p[c]) === 1 && Math.abs(p[b] - p[c]) === 1; }, 'entre');
        })(c);
      })(b);
    })(a);
    for (var essai = 0; essai < 300; essai++) {
      var s = enquete(r, n, r.melange(l), niv === 2 ? [3, 4] : [3, 3]);
      if (!s) continue;
      var directs = s.filter(function (x) { return x.genre === 'direct'; }).length, genres = {};
      s.forEach(function (x) { genres[x.genre] = 1; });
      if (directs > 1 || Object.keys(genres).length < 2) continue;
      // La question porte sur quelqu'un dont la maison n'est pas donnée.
      var libres = []; for (var i = 0; i < n; i++) if (!s.some(function (x) { return x.genre === 'direct' && x.t.indexOf(g[i] + ' ') === 0; })) libres.push(i);
      var q = r.un(libres);
      return { maisons: couleurs, gens: g, place: place, indices: s.map(function (x) { return x.t; }), question: 'Qui habite la maison ' + couleurs[place[q]] + ' ?', choix: g, bonne: q };
    }
    return voisins(r, niv);
  }

  var FILES = [
    { nom: 'Dans l’ordre d’arrivée', avant: ' est arrivé$ avant ', juste: ' est arrivé$ juste avant ', tete: ' est arrivé$ en tête.', pasTete: ' n’est pas arrivé$ en tête.', fin: ' est arrivé$ en dernier.', pasFin: ' n’est pas arrivé$ en dernier.' },
    { nom: 'Dans l’ordre de la file', avant: ' est devant ', juste: ' est juste devant ', tete: ' est en tête.', pasTete: ' n’est pas en tête.', fin: ' est au bout de la file.', pasFin: ' n’est pas au bout de la file.' }
  ];
  function file(r, niv) {
    var n = niv === 2 ? 5 : 4, g = gens(r, n), f = r.un(FILES), place = r.melange([0, 1, 2, 3, 4].slice(0, n)), l = [];
    function dit(t, ok, genre) { if (ok(place)) l.push({ t: t, ok: ok, genre: genre }); }
    function accord(t, p) { return p + t.replace('$', femme(p) ? 'e' : ''); }
    for (var a = 0; a < n; a++) (function (a) {
      if (niv === 0) { dit(accord(f.tete, g[a]), function (p) { return p[a] === 0; }, 'tete'); dit(accord(f.fin, g[a]), function (p) { return p[a] === n - 1; }, 'fin'); }
      dit(accord(f.pasTete, g[a]), function (p) { return p[a] !== 0; }, 'pasTete');
      dit(accord(f.pasFin, g[a]), function (p) { return p[a] !== n - 1; }, 'pasFin');
      for (var b = 0; b < n; b++) if (b !== a) (function (b) {
        dit(accord(f.avant, g[a]) + g[b] + '.', function (p) { return p[a] < p[b]; }, 'avant');
        dit(accord(f.juste, g[a]) + g[b] + '.', function (p) { return p[a] === p[b] - 1; }, 'juste');
        if (a < b) dit('Une seule personne sépare ' + g[a] + ' et ' + g[b] + '.', function (p) { return Math.abs(p[a] - p[b]) === 2; }, 'ecart');
      })(b);
    })(a);
    for (var essai = 0; essai < 300; essai++) {
      var s = enquete(r, n, r.melange(l), niv === 2 ? [3, 4] : [3, 3]), genres = {};
      if (!s) continue;
      s.forEach(function (x) { genres[x.genre] = (genres[x.genre] || 0) + 1; });
      if (Object.keys(genres).length < 2 || genres.juste > 2) continue;
      // Pas de « Pierre est en tête » suivi de « Pierre est juste devant Jeanne » : il n'y aurait rien à trouver.
      if (s.some(function (x) { return (x.genre === 'tete' || x.genre === 'fin') && s.some(function (y) { return y.genre === 'juste' && y.t.replace('.', '').split(' ').indexOf(x.t.split(' ')[0]) >= 0; }); })) continue;
      var ordre = []; for (var i = 0; i < n; i++) ordre[place[i]] = g[i];
      return { nom: f.nom, gens: g, ordre: ordre, indices: s.map(function (x) { return x.t; }) };
    }
    return file(r, niv);
  }

  // Sudoku de six : chaque ligne, chaque colonne et chaque bloc de 2 × 3 contient les chiffres de 1 à 6.
  function permisCase(g, k) {
    var li = Math.floor(k / 6), co = k % 6, bl = Math.floor(li / 2) * 2, bc = Math.floor(co / 3) * 3, non = 0, i;
    for (i = 0; i < 6; i++) non |= (1 << g[li * 6 + i]) | (1 << g[i * 6 + co]) | (1 << g[(bl + Math.floor(i / 3)) * 6 + bc + i % 3]);
    var out = []; for (i = 1; i <= 6; i++) if (!(non & (1 << i))) out.push(i);
    return out;
  }
  function solutions(g, max) {
    var mieux = -1, choix = null;
    for (var k = 0; k < 36; k++) if (!g[k]) { var c = permisCase(g, k); if (!choix || c.length < choix.length) { choix = c; mieux = k; } }
    if (!choix) return 1;
    var n = 0;
    for (var i = 0; i < choix.length && n < max; i++) { g[mieux] = choix[i]; n += solutions(g, max - n); g[mieux] = 0; }
    return n;
  }
  // Se remplit en regardant seulement ce qui est possible dans chaque case.
  function direct(g) {
    g = g.slice();
    for (var bouge = true; bouge;) { bouge = false; for (var k = 0; k < 36; k++) if (!g[k]) { var c = permisCase(g, k); if (c.length === 1) { g[k] = c[0]; bouge = true; } } }
    return g.indexOf(0) < 0;
  }
  function sudoku(r, niv) {
    var ch = r.melange([1, 2, 3, 4, 5, 6]), li = [], co = [], i;
    r.melange([0, 1, 2]).forEach(function (b) { r.melange([0, 1]).forEach(function (x) { li.push(b * 2 + x); }); });
    r.melange([0, 1]).forEach(function (b) { r.melange([0, 1, 2]).forEach(function (x) { co.push(b * 3 + x); }); });
    var pleine = [];
    for (i = 0; i < 36; i++) { var a = li[Math.floor(i / 6)], c = co[i % 6]; pleine.push(ch[((a % 2) * 3 + Math.floor(a / 2) + c) % 6]); }
    var g = pleine.slice(), trous = [12, 17, 22][niv], ordre = [], faits = 0;
    for (i = 0; i < 36; i++) ordre.push(i);
    ordre = r.melange(ordre);
    for (i = 0; i < 36 && faits < trous; i++) {
      var v = g[ordre[i]]; g[ordre[i]] = 0;
      if (niv < 2 ? direct(g) : solutions(g.slice(), 2) === 1) faits++; else g[ordre[i]] = v;
    }
    return { depart: g, solution: pleine };
  }

  // ---------- Observation ----------

  // Ce qui peut changer dans chaque dessin (defi-dessins.js) : nombre de valeurs possibles.
  var SCENES = {
    facade: { cheminee1: 2, cheminee2: 2, girouette: 2, f1: 4, f2: 4, f3: 4, f4: 4, f5: 4, f6: 4, fleurs1: 3, fleurs2: 3, store: 3, porte: 3, pains: 3, lanterne: 2, oiseau: 2 },
    port: { phare: 2, lampe: 2, voile1: 3, voile2: 3, voile3: 3, fanion: 2, mouettes: 3, nuage1: 2, nuage2: 2, bouee: 3, soleil: 2, maison: 3, volets: 2, barque: 3, casiers: 3 },
    salon: { tableau: 3, lampe: 2, livres: 3, coussin: 3, chat: 2, plante: 2, tapis: 3, rideau: 2, tasse: 2, pendule: 2, vase: 3, cadre: 2, fenetre: 3, pelote: 2 }
  };
  // Trop près l'une de l'autre : jamais les deux à la fois.
  var COLLEES = ['voile1 fanion', 'f2 fleurs1', 'f5 fleurs1', 'f6 fleurs2', 'rideau fenetre', 'livres vase', 'pendule vase'];
  function collees(l) { return COLLEES.some(function (c) { return c.split(' ').every(function (k) { return l.indexOf(k) >= 0; }); }); }
  function differences(r, niv, n) {
    var nom = Object.keys(SCENES)[n % 3], s = SCENES[nom], cles = Object.keys(s), a = {}, b = {}, combien = 3 + niv;
    cles.forEach(function (k) { a[k] = b[k] = r.entre(0, s[k] - 1); });
    var pris, discrets;
    // Au moins une chose qui change de couleur ou de forme, pas seulement des objets qui disparaissent.
    do { pris = r.pris(cles, combien); discrets = pris.filter(function (k) { return s[k] > 2 && !/fleurs/.test(k); }).length; } while (collees(pris) || !discrets || discrets === combien);
    pris.forEach(function (k) { b[k] = (a[k] + r.entre(1, s[k] - 1)) % s[k]; });
    return { nom: ['Trois', 'Quatre', 'Cinq'][niv] + ' différences', scene: nom, a: a, b: b, differences: pris };
  }

  // Carreaux de ciment : deux sont les mêmes. forme = [coins, centre, trait]
  function carreaux(r, niv) {
    var n = [10, 12, 15][niv], base = [r.entre(0, 3), r.entre(0, 4), r.entre(0, 3)], vus = {}, l = [base, base], tailles = [4, 5, 4];
    vus[base] = 1;
    for (var garde = 0; l.length < n && garde < 5000; garde++) {
      // Plus le niveau monte, plus les autres ressemblent aux deux jumeaux.
      var c = l.length < n * [0.6, 0.7, 0.8][niv] ? base.slice() : [r.entre(0, 3), r.entre(0, 4), r.entre(0, 3)], k = r.entre(0, 2);
      c[k] = r.entre(0, tailles[k] - 1);
      if (!vus[c]) { vus[c] = 1; l.push(c); }
    }
    var ordre = [], i; for (i = 0; i < n; i++) ordre.push(i);
    ordre = r.melange(ordre);
    var col = n === 12 ? 6 : 5, p = ordre.indexOf(0), q = ordre.indexOf(1);
    // Pas côte à côte : ça sauterait aux yeux.
    if (Math.abs(p % col - q % col) <= 1 && Math.abs(Math.floor(p / col) - Math.floor(q / col)) <= 1) return carreaux(r, niv);
    return { carreaux: ordre.map(function (x) { return l[x]; }), colonnes: col, teinte: r.entre(0, 4), jumeaux: [Math.min(p, q), Math.max(p, q)] };
  }

  // Un morceau de tableau en gros plan : de quel tableau vient-il ? Les autres ont des couleurs proches.
  // sauf : le tableau en train de se dévoiler, jamais montré en clair.
  function detail(r, niv, n, m, sauf) {
    var l = window.PapoteDefiTableaux, rangs = l.map(function (t, i) { return i; }), k = tour(rangs, n * 3 + m, 71);
    if (k === sauf) k = tour(rangs, n * 3 + m + 13, 71);
    var t = l[k], v = r.entre(0, t.vues.length / 2 - 1), loin = {};
    function ecart(i) { var s = 0; for (var c = 0; c < 3; c++) s += Math.abs(l[i].ton[c] - t.ton[c]); return s; }
    var autres = []; for (var i = 0; i < l.length; i++) if (i !== k && i !== sauf) { loin[i] = ecart(i); autres.push(i); }
    autres.sort(function (a, b) { return loin[a] - loin[b]; });
    var d = { k: k, x: t.vues[v * 2], y: t.vues[v * 2 + 1], zoom: [0.34, 0.27, 0.2][niv], question: 'D’où vient ce détail ?' };
    d.choix = r.melange(r.pris(autres.slice(0, [16, 9, 5][niv]), 3).concat(k));
    d.bonne = d.choix.indexOf(k);
    return d;
  }

  // ---------- Les journées ----------

  var FAMILLES = {
    table: ['Le plan de table', table], commande: ['Au café', commande], main: ['La main de cartes', main],
    addition: ['L’addition', addition], appoint: ['Le compte juste', appoint], affaire: ['La bonne affaire', affaire], horaire: ['À l’heure', horaire],
    lettres: ['Lettres mêlées', lettres], commun: ['Le mot commun', commun], phrase: ['La phrase mêlée', phrase],
    voisins: ['Les voisins', voisins], file: ['Dans l’ordre', file], sudoku: ['Le sudoku', sudoku],
    differences: ['Les différences', differences], carreaux: ['Les jumeaux', carreaux], detail: ['Le détail', detail],
    croises: ['Les mots croisés', croises],
    dates: ['Avant, après', dates], duos: ['Les duos', duos], intrus: ['L’intrus', intrus]
  };
  // L'ordre dans chaque genre compte : chaque jour a au moins un exercice où l'on pose ou cherche, pas seulement des réponses à choisir.
  var GENRES = [['table', 'main', 'commande'], ['addition', 'appoint', 'affaire', 'horaire'], ['lettres', 'commun', 'croises', 'phrase'], ['voisins', 'sudoku', 'file'], ['differences', 'detail', 'carreaux'], ['intrus', 'dates', 'duos']];
  // Là où un seul toucher suffit, plusieurs manches : l'exercice dure le temps d'y prendre goût.
  var MANCHES = { table: 3, commande: 3, main: 3, addition: 2, affaire: 3, horaire: 3, lettres: 3, commun: 3, phrase: 2, detail: 3, intrus: 3 };
  // Ceux où l'on pose, où l'on cherche : au moins un par jour.
  var POSER = ['croises', 'duos', 'dates', 'appoint', 'lettres', 'phrase', 'file', 'sudoku', 'differences', 'carreaux'];
  var MEME_SCENE = { table: 1, commande: 1 };

  // Quatre genres sur les six : chacun vient deux jours sur trois. Les exercices du jour n (nombre de jours depuis le 1er janvier 2026) : [{ id, nom, n }], n = passage de la famille.
  var PAR_JOUR = 4;
  function journee(jour) {
    var out = [], debut = jour * PAR_JOUR;
    for (var i = debut; i < debut + PAR_JOUR; i++) {
      // i-ième exercice depuis le début : le genre tourne, et dans le genre la famille aussi.
      var l = GENRES[i % 6], rang = Math.floor(i / 6), id = l[rang % l.length];
      out.push({ id: id, nom: FAMILLES[id][0], n: Math.floor(rang / l.length) });
    }
    return out;
  }
  // « Passer » (Tanguy, 29/12) : un autre exercice à la place, d'une famille ni dans le défi, ni déjà passée, ni dans les
  // défis d'à côté ; d'abord d'un genre qui se repose ce jour-là.
  function remplacer(jour, exos, passes) {
    var pris = exos.map(function (x) { return x.id; }), genres = GENRES.filter(function (g) { return g.some(function (id) { return pris.indexOf(id) >= 0; }); });
    var pres = journee(jour - 1).concat(journee(jour + 1)).map(function (x) { return x.id; }), r = Hasard(Math.imul(jour + 3, 7919) ^ passes.length * 104729);
    function libres(tri) { return Object.keys(FAMILLES).filter(function (id) { return pris.indexOf(id) < 0 && passes.indexOf(id) < 0 && tri(id); }); }
    var repos = function (id) { return !genres.some(function (g) { return g.indexOf(id) >= 0; }); }, loin = function (id) { return pres.indexOf(id) < 0; };
    var l = libres(function (id) { return repos(id) && loin(id); });
    if (!l.length) l = libres(loin);
    if (!l.length) l = libres(repos);
    if (!l.length) l = libres(function () { return true; });
    if (!l.length) return null;
    var id = r.un(l);
    return { id: id, nom: FAMILLES[id][0], n: 120 + jour % 97 };
  }
  // m : la manche, à partir de 0.
  function creer(jour, id, n, niv, m, sauf) {
    m = m || 0;
    var g = 17; for (var i = 0; i < id.length; i++) g = Math.imul(g, 31) + id.charCodeAt(i) | 0;
    var d = FAMILLES[id][1](Hasard(Math.imul(jour + 1, 2654435 + niv * 7) ^ g ^ (MEME_SCENE[id] ? 0 : m * 7368787)), niv, n, m, sauf);
    d.id = id; d.niveau = niv; d.nom = d.nom || FAMILLES[id][0];
    return d;
  }

  window.PapoteDefiExercices = {
    parJour: PAR_JOUR, poser: POSER, manches: function (id) { return MANCHES[id] || 1; }, journee: journee, remplacer: remplacer, creer: creer, scenes: SCENES, familles: Object.keys(FAMILLES),
    niveaux: ['Classique', 'Relevé', 'Expert'], euros: euros, permisCase: permisCase, solutions: solutions, majuscules: majuscules,
    jour: function (d) { return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2026, 0, 1)) / 86400000); }
  };
})();
